//! Una descarga a la vez: carpeta temporal, progreso, cancelación y entrega del archivo final.

use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};

use crate::media::{self, Job, WORKDIR_PREFIX};
use crate::ytdlp::{self, ProgressLine, YtDlp};

#[derive(Default)]
struct Inner {
    state: Value,
    running: bool,
    cancelled: bool,
    pid: Option<u32>,
}

#[derive(Clone, Default)]
pub struct DownloadManager {
    inner: Arc<Mutex<Inner>>,
}

impl DownloadManager {
    pub fn new() -> Self {
        let manager = Self::default();
        manager.set_state(json!({ "status": "idle" }));
        manager
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn set_state(&self, state: Value) {
        self.lock().state = state;
    }

    pub fn state(&self) -> Value {
        self.lock().state.clone()
    }

    fn cancelled(&self) -> bool {
        self.lock().cancelled
    }

    /// Inicia la descarga; devuelve un error si ya hay otra en curso.
    pub fn start(&self, job: Job, ytdlp: YtDlp, ffmpeg: bool) -> Result<(), String> {
        {
            let mut inner = self.lock();
            if inner.running {
                return Err("Ya hay una descarga en curso".into());
            }
            inner.running = true;
            inner.cancelled = false;
            inner.pid = None;
            inner.state = json!({ "status": "starting", "percent": 0 });
        }
        let manager = self.clone();
        std::thread::spawn(move || {
            let result = manager.run(&job, &ytdlp, ffmpeg);
            let mut inner = manager.lock();
            inner.state = match result {
                _ if inner.cancelled => json!({ "status": "cancelled" }),
                Ok(file) => json!({ "status": "done", "percent": 100, "file": file.to_string_lossy() }),
                Err(detail) => json!({ "status": "error", "detail": detail }),
            };
            inner.running = false;
            inner.pid = None;
        });
        Ok(())
    }

    pub fn cancel(&self) {
        let pid = {
            let mut inner = self.lock();
            inner.cancelled = true;
            inner.pid
        };
        if let Some(pid) = pid {
            ytdlp::kill_tree(pid);
        }
    }

    /// Descarga en una carpeta temporal dentro del destino y solo al final coloca el archivo:
    /// cancelar o fallar no toca ningún archivo que ya existiera.
    fn run(&self, job: &Job, ytdlp: &YtDlp, ffmpeg: bool) -> Result<PathBuf, String> {
        discard_stale_workdirs(&job.out_dir);
        let workdir = create_workdir(&job.out_dir)?;
        let result = self.download_into(job, ytdlp, ffmpeg, &workdir);
        remove_dir_with_retries(&workdir);
        result
    }

    fn download_into(&self, job: &Job, ytdlp: &YtDlp, ffmpeg: bool, workdir: &Path) -> Result<PathBuf, String> {
        if self.cancelled() {
            return Err("Cancelada".into());
        }
        let mut child = ytdlp.spawn_download(job, workdir, ffmpeg)?;
        self.lock().pid = Some(child.id());
        if self.cancelled() {
            ytdlp::kill_tree(child.id());
        }

        let mut stderr = child.stderr.take().ok_or("Sin salida de yt-dlp")?;
        let errors = std::thread::spawn(move || {
            let mut text = String::new();
            let _ = stderr.read_to_string(&mut text);
            text
        });
        if let Some(stdout) = child.stdout.take() {
            for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                if self.cancelled() {
                    continue;
                }
                match ytdlp::parse_progress(&line) {
                    Some(ProgressLine::Downloading { percent, speed, eta }) => self.set_state(json!({
                        "status": "downloading", "percent": percent, "speed": speed, "eta": eta,
                    })),
                    Some(ProgressLine::Processing) => self.set_state(json!({ "status": "processing", "percent": 100 })),
                    None => {}
                }
            }
        }
        let status = child.wait().map_err(|e| e.to_string())?;
        let stderr = errors.join().unwrap_or_default();
        if self.cancelled() {
            return Err("Cancelada".into());
        }
        if !status.success() {
            return Err(ytdlp::last_error(&stderr)
                .unwrap_or_else(|| format!("yt-dlp terminó con el código {}", status.code().unwrap_or(-1))));
        }

        let produced = largest_media_file(workdir).ok_or("No se encontró el archivo descargado.")?;
        let extension = produced.extension().and_then(|e| e.to_str()).unwrap_or("mp4").to_ascii_lowercase();
        let target = job.out_dir.join(format!("{}.{extension}", job.filename));
        // rename sustituye al archivo existente: solo se llega aquí si el usuario confirmó el reemplazo.
        std::fs::rename(&produced, &target).map_err(|e| format!("No se pudo guardar el archivo: {e}"))?;
        Ok(target)
    }

    /// Al cerrar la aplicación no debe quedar yt-dlp ni FFmpeg trabajando.
    pub fn shutdown(&self) {
        self.cancel();
    }
}

fn create_workdir(out_dir: &Path) -> Result<PathBuf, String> {
    let seed = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    for attempt in 0..16u128 {
        let dir = out_dir.join(format!("{WORKDIR_PREFIX}{:x}", seed ^ (attempt << 64) ^ u128::from(std::process::id())));
        match std::fs::create_dir(&dir) {
            Ok(()) => return Ok(dir),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(format!("No se puede escribir en la carpeta de destino: {e}")),
        }
    }
    Err("No se pudo crear la carpeta temporal de la descarga.".into())
}

/// Restos de descargas interrumpidas al cerrar la aplicación a mitad.
fn discard_stale_workdirs(out_dir: &Path) {
    let Ok(entries) = std::fs::read_dir(out_dir) else { return };
    for entry in entries.flatten() {
        let is_workdir = entry.file_name().to_string_lossy().starts_with(WORKDIR_PREFIX);
        if is_workdir && entry.path().is_dir() {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

/// FFmpeg puede tardar un instante en soltar los archivos después de terminar.
fn remove_dir_with_retries(dir: &Path) {
    for _ in 0..20 {
        if std::fs::remove_dir_all(dir).is_ok() || !dir.exists() {
            return;
        }
        std::thread::sleep(Duration::from_millis(250));
    }
}

fn largest_media_file(dir: &Path) -> Option<PathBuf> {
    std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.is_file() && media::is_media_file(path))
        .max_by_key(|path| path.metadata().map(|m| m.len()).unwrap_or(0))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("scriptube-dl-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn workdirs_are_unique_and_stale_ones_are_removed() {
        let dir = temp_dir("workdirs");
        let first = create_workdir(&dir).unwrap();
        let second = create_workdir(&dir).unwrap();
        assert_ne!(first, second);
        std::fs::write(dir.join("clip.mp4"), "original").unwrap();
        discard_stale_workdirs(&dir);
        let left: Vec<_> = std::fs::read_dir(&dir).unwrap().flatten().map(|e| e.file_name()).collect();
        assert_eq!(left, vec![std::ffi::OsString::from("clip.mp4")]);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn picks_the_largest_finished_media_file() {
        let dir = temp_dir("largest");
        std::fs::write(dir.join("descarga.f399.mp4.part"), "x".repeat(50)).unwrap();
        std::fs::write(dir.join("descarga.m4a"), "x".repeat(5)).unwrap();
        std::fs::write(dir.join("descarga.mp4"), "x".repeat(20)).unwrap();
        assert_eq!(largest_media_file(&dir).unwrap().file_name().unwrap(), "descarga.mp4");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_second_start_is_refused_while_one_runs() {
        let manager = DownloadManager::new();
        manager.lock().running = true;
        let job = Job { url: String::new(), filename: "a".into(), is_audio: false, quality: "Mejor".into(), out_dir: PathBuf::new() };
        assert!(manager.start(job, YtDlp::locate(Path::new("."), Path::new(".")), false).is_err());
    }
}
