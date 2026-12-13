//! Ejecución de yt-dlp.exe: localización, actualización, análisis y lectura del progreso.

use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, RwLock};

use crate::update;
use std::time::{Duration, Instant};

use serde_json::Value;

use crate::media::{self, Job, ALLOWED_EXTRACTORS};

const PROBE_TIMEOUT: Duration = Duration::from_secs(120);
const PROGRESS_DOWNLOAD: &str = "download:SCRIPTUBE_DL %(progress.status)s %(progress.downloaded_bytes)s \
     %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.speed)s %(progress.eta)s";
const PROGRESS_POSTPROCESS: &str = "postprocess:SCRIPTUBE_PP %(progress.status)s";

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Una orden sin ventana de consola, para programas que se lanzan en segundo plano.
pub fn hidden_command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut command = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

/// Termina un proceso y todos sus hijos: yt-dlp lanza FFmpeg y matar solo al padre lo dejaría trabajando.
pub fn kill_tree(pid: u32) {
    let _ = hidden_command("taskkill").args(["/PID", &pid.to_string(), "/T", "/F"]).status();
}

#[derive(Clone)]
pub struct YtDlp {
    bundled: PathBuf,
    data_dir: PathBuf,
    // La ruta solo cambia cuando una versión nueva ya está completa en su propia carpeta,
    // así que lo que ya se está ejecutando sigue con la anterior.
    current: Arc<RwLock<PathBuf>>,
}

impl YtDlp {
    /// Usa la versión que trae el instalador o, si ya se descargó una más nueva, esa.
    pub fn locate(resource_dir: &Path, data_dir: &Path) -> Self {
        let bundled = resource_dir.join("yt-dlp").join("yt-dlp.exe");
        let data_dir = data_dir.join("yt-dlp");
        let current = update::installed(&data_dir).unwrap_or_else(|| bundled.clone());
        Self { bundled, data_dir, current: Arc::new(RwLock::new(current)) }
    }

    fn exe(&self) -> Result<PathBuf, String> {
        let exe = self.current.read().map(|path| path.clone()).unwrap_or_else(|poisoned| poisoned.into_inner().clone());
        if exe.is_file() {
            Ok(exe)
        } else {
            Err("Falta yt-dlp. Vuelve a instalar ScripTube.".into())
        }
    }

    fn command(&self, javascript: bool) -> Result<Command, String> {
        let mut command = hidden_command(self.exe()?);
        // yt-dlp es Python: sin esto, al escribir por tubería usa cp1252 y rompe títulos con emojis.
        command.env("PYTHONIOENCODING", "utf-8").env("PYTHONUTF8", "1");
        command.args(["--ignore-config", "--no-warnings", "--color", "never"]);
        // YouTube pide un intérprete de JavaScript para algunos formatos; yt-dlp solo busca Deno por su cuenta.
        // El análisis no lo necesita y con él tarda tres segundos más.
        if javascript && which::which("deno").is_err() && which::which("node").is_ok() {
            command.args(["--js-runtimes", "node"]);
        }
        Ok(command)
    }

    /// Comprueba en GitHub si hay una versión más nueva y, si la hay, la instala; sin conexión no hace nada.
    pub fn update_in_background(&self) {
        let ytdlp = self.clone();
        std::thread::spawn(move || {
            let installed = ytdlp.exe().ok().and_then(|exe| version_of(&exe));
            let bundled = version_of(&ytdlp.bundled);
            if let Ok(Some(exe)) = update::update(&ytdlp.data_dir, installed.as_deref(), bundled.as_deref()) {
                let target = exe.unwrap_or_else(|| ytdlp.bundled.clone());
                if let Ok(mut current) = ytdlp.current.write() {
                    *current = target;
                }
            }
        });
    }

    /// Metadatos de un video individual, sin descargarlo.
    pub fn probe(&self, url: &str) -> Result<Value, String> {
        let mut command = self.command(false)?;
        command
            .args(["-J", "--no-playlist", "--flat-playlist", "--playlist-items", "1"])
            .args(["--use-extractors", ALLOWED_EXTRACTORS, "--", url])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        let child = self.spawn(&mut command)?;
        let (success, stdout, stderr) = wait_with_timeout(child, PROBE_TIMEOUT)?;
        if !success {
            return Err(last_error(&stderr).unwrap_or_else(|| "yt-dlp no pudo leer el enlace.".into()));
        }
        let info: Value = serde_json::from_str(&stdout).map_err(|_| "yt-dlp devolvió una respuesta ilegible.".to_string())?;
        media::require_video(&info)?;
        Ok(info)
    }

    /// Lanza la descarga en `workdir` con un nombre fijo; el nombre final se pone al moverlo.
    pub fn spawn_download(&self, job: &Job, workdir: &Path, ffmpeg: bool) -> Result<Child, String> {
        let mut command = self.command(true)?;
        command
            .args(["--no-playlist", "--use-extractors", ALLOWED_EXTRACTORS])
            .args(["--quiet", "--progress", "--newline", "--retries", "3"])
            .args(["--progress-template", PROGRESS_DOWNLOAD, "--progress-template", PROGRESS_POSTPROCESS])
            .args(["-f", &media::format_selector(job.is_audio, &job.quality, ffmpeg)])
            .args(["-P", &format!("home:{}", media::literal_path(workdir))])
            .args(["-o", "descarga.%(ext)s"]);
        if job.is_audio {
            command.args(["-x", "--audio-format", "mp3", "--audio-quality", "192K"]);
        } else if ffmpeg {
            command.args(["--merge-output-format", "mp4"]);
        }
        command.args(["--", &job.url]).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        self.spawn(&mut command)
    }

    fn spawn(&self, command: &mut Command) -> Result<Child, String> {
        command.spawn().map_err(|e| format!("No se pudo ejecutar yt-dlp: {e}"))
    }
}

pub fn version_of(exe: &Path) -> Option<String> {
    let output = hidden_command(exe).arg("--version").stdin(Stdio::null()).output().ok()?;
    let version = String::from_utf8_lossy(&output.stdout).trim().to_string();
    (output.status.success() && !version.is_empty()).then_some(version)
}

fn wait_with_timeout(mut child: Child, timeout: Duration) -> Result<(bool, String, String), String> {
    let mut stdout = child.stdout.take().ok_or("Sin salida de yt-dlp")?;
    let mut stderr = child.stderr.take().ok_or("Sin salida de yt-dlp")?;
    let out = std::thread::spawn(move || {
        let mut text = String::new();
        let _ = stdout.read_to_string(&mut text);
        text
    });
    let err = std::thread::spawn(move || {
        let mut text = String::new();
        let _ = stderr.read_to_string(&mut text);
        text
    });
    let started = Instant::now();
    let status = loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            break status;
        }
        if started.elapsed() > timeout {
            kill_tree(child.id());
            let _ = child.wait();
            return Err("La plataforma tardó demasiado en responder. Inténtalo de nuevo.".into());
        }
        std::thread::sleep(Duration::from_millis(100));
    };
    Ok((status.success(), out.join().unwrap_or_default(), err.join().unwrap_or_default()))
}

/// La última línea «ERROR:» de yt-dlp, que es la que explica el fallo.
pub fn last_error(stderr: &str) -> Option<String> {
    stderr
        .lines()
        .rev()
        .find(|line| line.trim_start().starts_with("ERROR:"))
        .map(|line| line.trim().to_string())
}

#[derive(Debug, PartialEq)]
pub enum ProgressLine {
    Downloading { percent: f64, speed: Option<f64>, eta: Option<f64> },
    Processing,
}

pub fn parse_progress(line: &str) -> Option<ProgressLine> {
    let mut parts = line.split_whitespace();
    match parts.next()? {
        "SCRIPTUBE_DL" => {
            let fields: Vec<Option<f64>> = parts.map(|value| value.parse::<f64>().ok()).collect();
            let status_is_downloading = line.split_whitespace().nth(1) == Some("downloading");
            if !status_is_downloading {
                return Some(ProgressLine::Processing);
            }
            let field = |i: usize| fields.get(i).copied().flatten();
            let downloaded = field(1).unwrap_or(0.0);
            let total = field(2).or(field(3)).filter(|t| *t > 0.0);
            let percent = total.map(|t| (downloaded / t * 1000.0).round() / 10.0).unwrap_or(0.0);
            Some(ProgressLine::Downloading { percent: percent.min(100.0), speed: field(4), eta: field(5) })
        }
        "SCRIPTUBE_PP" => Some(ProgressLine::Processing),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_download_progress() {
        assert_eq!(
            parse_progress("SCRIPTUBE_DL downloading 3072 223779 NA 2881239.24 0"),
            Some(ProgressLine::Downloading { percent: 1.4, speed: Some(2881239.24), eta: Some(0.0) })
        );
    }

    #[test]
    fn uses_the_estimate_when_the_total_is_unknown() {
        assert_eq!(
            parse_progress("SCRIPTUBE_DL downloading 500 NA 1000 NA NA"),
            Some(ProgressLine::Downloading { percent: 50.0, speed: None, eta: None })
        );
    }

    #[test]
    fn unknown_size_reads_as_zero_percent() {
        assert_eq!(
            parse_progress("SCRIPTUBE_DL downloading 500 NA NA NA NA"),
            Some(ProgressLine::Downloading { percent: 0.0, speed: None, eta: None })
        );
    }

    #[test]
    fn finished_streams_and_postprocessing_read_as_processing() {
        assert_eq!(parse_progress("SCRIPTUBE_DL finished 309288 309288 NA 8102431.4 NA"), Some(ProgressLine::Processing));
        assert_eq!(parse_progress("SCRIPTUBE_PP started Merger"), Some(ProgressLine::Processing));
        assert_eq!(parse_progress("[download] algo"), None);
    }

    #[test]
    fn finds_the_last_error_line() {
        let stderr = "WARNING: x\nERROR: [youtube] a: Video unavailable\nalgo\n";
        assert_eq!(last_error(stderr).as_deref(), Some("ERROR: [youtube] a: Video unavailable"));
        assert_eq!(last_error("WARNING: x"), None);
    }
}
