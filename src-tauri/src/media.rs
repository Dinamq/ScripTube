//! Reglas sin efectos: enlaces admitidos, nombres de archivo, formatos y rutas.

use std::path::{Path, PathBuf};

use serde_json::Value;
use url::Url;

pub const QUALITIES: [&str; 4] = ["Mejor", "1080p", "720p", "480p"];
pub const WORKDIR_PREFIX: &str = ".scripttube-";

const MAX_FILENAME_CHARS: usize = 150;
const INVALID_FILENAME_CHARS: &[char] = &['<', '>', ':', '"', '/', '\\', '|', '?', '*'];
const WINDOWS_RESERVED: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];
const VIDEO_EXTENSIONS: &[&str] = &["mp4", "webm", "mkv", "mov", "flv", "3gp"];
const PLATFORMS: &[(&str, &str)] = &[
    ("youtube.com", "YouTube"),
    ("youtu.be", "YouTube"),
    ("tiktok.com", "TikTok"),
    ("instagram.com", "Instagram"),
];

/// Sin el extractor genérico, un enlace de redirección no puede salir de estas plataformas.
pub const ALLOWED_EXTRACTORS: &str =
    r"youtube(:.*|ytbe|livestreamembed)?$,(vm\.)?tiktok(:.*)?$,instagram(ios|:.*)?$";

#[derive(Debug, Clone)]
pub struct Job {
    pub url: String,
    pub filename: String,
    pub is_audio: bool,
    pub quality: String,
    pub out_dir: PathBuf,
}

pub fn sanitize_filename(name: &str) -> String {
    let clean: String = name
        .chars()
        .filter(|c| !INVALID_FILENAME_CHARS.contains(c) && !c.is_control())
        .collect();
    let truncated: String = clean.trim().chars().take(MAX_FILENAME_CHARS).collect();
    let mut result = truncated.trim_end_matches(['.', ' ']).to_string();
    let stem = result.split('.').next().unwrap_or("").trim().to_uppercase();
    if WINDOWS_RESERVED.contains(&stem.as_str()) {
        result.insert(0, '_');
    }
    if result.is_empty() {
        "video".to_string()
    } else {
        result
    }
}

/// Valida un enlace y devuelve (enlace, plataforma).
pub fn video_source(value: &str) -> Result<(String, &'static str), String> {
    let url = value.trim();
    if url.is_empty() {
        return Err("Pega un enlace de YouTube, TikTok o Instagram.".into());
    }
    // El analizador de URL descarta tabuladores y saltos: el host validado no sería el que recibe yt-dlp.
    if url.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("El enlace no puede contener espacios ni saltos de línea.".into());
    }
    let parsed = Url::parse(url).map_err(|_| "El enlace debe empezar por https:// o http://.".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https") || !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("El enlace debe empezar por https:// o http://.".into());
    }
    let host = parsed.host_str().unwrap_or("").to_ascii_lowercase();
    PLATFORMS
        .iter()
        .find(|(domain, _)| host == *domain || host.ends_with(&format!(".{domain}")))
        .map(|(_, platform)| (url.to_string(), *platform))
        .ok_or_else(|| "Usa un enlace de YouTube (incluidos Shorts), TikTok o Instagram.".to_string())
}

pub fn require_video(info: &Value) -> Result<(), String> {
    let kind = info.get("_type").and_then(Value::as_str).unwrap_or("video");
    if matches!(kind, "playlist" | "multi_video") || info.get("entries").is_some() {
        return Err("Pega el enlace de un video individual o Reel, no de un perfil o colección.".into());
    }
    let has_formats = info.get("formats").and_then(Value::as_array).is_some_and(|f| !f.is_empty());
    if !has_formats && info.get("url").is_none() {
        return Err("El enlace no contiene un video descargable.".into());
    }
    Ok(())
}

pub fn format_duration(seconds: f64) -> String {
    let total = seconds.max(0.0).round() as u64;
    let (hours, minutes, secs) = (total / 3600, total / 60 % 60, total % 60);
    if hours > 0 {
        format!("{hours}:{minutes:02}:{secs:02}")
    } else {
        format!("{minutes}:{secs:02}")
    }
}

fn extension_of(path: &Path) -> String {
    path.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase()
}

pub fn is_media_file(path: &Path) -> bool {
    let ext = extension_of(path);
    ext == "mp3" || VIDEO_EXTENSIONS.contains(&ext.as_str())
}

/// El archivo que esta descarga podría reemplazar, si existe.
pub fn existing_output(job: &Job) -> Option<PathBuf> {
    let expected = job.filename.to_lowercase();
    std::fs::read_dir(&job.out_dir).ok()?.flatten().map(|entry| entry.path()).find(|path| {
        let ext = extension_of(path);
        let kind_matches = if job.is_audio { ext == "mp3" } else { VIDEO_EXTENSIONS.contains(&ext.as_str()) };
        let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
        kind_matches && stem == expected && path.is_file()
    })
}

pub fn format_selector(is_audio: bool, quality: &str, ffmpeg: bool) -> String {
    if is_audio {
        return "bestaudio/best".into();
    }
    let height = match quality.strip_suffix('p') {
        Some(value) => format!("[height<={value}]"),
        None => String::new(),
    };
    let single_file = format!("best{height}[ext=mp4]/best{height}/best");
    if ffmpeg {
        format!("bestvideo{height}[ext=mp4]+bestaudio[ext=m4a]/{single_file}")
    } else {
        single_file
    }
}

/// yt-dlp expande %VAR% y $VAR en sus rutas; %% y $$ son los escapes de esa expansión.
pub fn literal_path(path: &Path) -> String {
    path.to_string_lossy().replace('%', "%%").replace('$', "$$")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn job_in(dir: &Path, filename: &str, is_audio: bool) -> Job {
        Job {
            url: "https://youtu.be/x".into(),
            filename: filename.into(),
            is_audio,
            quality: "Mejor".into(),
            out_dir: dir.to_path_buf(),
        }
    }

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("scriptube-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn removes_characters_invalid_on_windows() {
        assert_eq!(sanitize_filename("a<b>:c\"/d|e?*f\u{7}"), "abcdef");
    }

    #[test]
    fn keeps_percent_and_dollar_literally() {
        assert_eq!(sanitize_filename("100% real $USERNAME"), "100% real $USERNAME");
    }

    #[test]
    fn prefixes_reserved_windows_names() {
        for name in ["CON", "nul", "COM1", "LPT9.txt"] {
            assert!(sanitize_filename(name).starts_with('_'), "{name}");
        }
    }

    #[test]
    fn truncation_never_leaves_trailing_dot_or_space() {
        let name = format!("{}. b", "a".repeat(148));
        assert_eq!(sanitize_filename(&name), "a".repeat(148));
        assert_eq!(sanitize_filename(" ... "), "video");
    }

    #[test]
    fn truncates_by_characters_not_bytes() {
        let name = "ñ".repeat(200);
        assert_eq!(sanitize_filename(&name).chars().count(), 150);
    }

    #[test]
    fn accepts_supported_hosts() {
        for (url, platform) in [
            ("https://m.youtube.com/watch?v=a", "YouTube"),
            ("https://youtu.be/a", "YouTube"),
            ("https://vm.tiktok.com/a", "TikTok"),
            ("https://www.instagram.com/reel/a", "Instagram"),
        ] {
            assert_eq!(video_source(url).unwrap().1, platform, "{url}");
        }
    }

    #[test]
    fn rejects_lookalike_and_malformed_links() {
        for url in [
            "https://youtube.com.evil.com/a",
            "https://evilyoutube.com/a",
            "ftp://youtube.com/a",
            "https://user@youtube.com/a",
            "https://you\ttube.com/a",
            "https://evil.com\n.youtube.com/",
            "",
            "youtube.com/watch?v=a",
        ] {
            assert!(video_source(url).is_err(), "{url:?}");
        }
    }

    #[test]
    fn rejects_collections_and_empty_results() {
        assert!(require_video(&json!({"_type": "playlist", "entries": []})).is_err());
        assert!(require_video(&json!({"title": "x", "entries": [{}]})).is_err());
        assert!(require_video(&json!({"title": "x", "formats": []})).is_err());
        assert!(require_video(&json!({"title": "x", "formats": [{}]})).is_ok());
    }

    #[test]
    fn formats_durations() {
        assert_eq!(format_duration(19.0), "0:19");
        assert_eq!(format_duration(213.4), "3:33");
        assert_eq!(format_duration(6130.0), "1:42:10");
    }

    #[test]
    fn every_selector_ends_in_an_unfiltered_fallback() {
        for ffmpeg in [true, false] {
            let selector = format_selector(false, "720p", ffmpeg);
            assert!(selector.ends_with("/best"), "{selector}");
            assert!(selector.contains("[height<=720]"));
        }
        assert_eq!(format_selector(false, "Mejor", false), "best[ext=mp4]/best/best");
        assert_eq!(format_selector(true, "720p", true), "bestaudio/best");
    }

    #[test]
    fn escapes_variable_syntax_in_paths() {
        assert_eq!(literal_path(Path::new(r"C:\100%\$USER")), r"C:\100%%\$$USER");
    }

    #[test]
    fn detects_existing_container_of_the_same_kind_only() {
        let dir = temp_dir("existing");
        std::fs::write(dir.join("Clip.webm"), "x").unwrap();
        assert_eq!(existing_output(&job_in(&dir, "clip", false)).unwrap().file_name().unwrap(), "Clip.webm");
        assert!(existing_output(&job_in(&dir, "clip", true)).is_none());
        assert!(existing_output(&job_in(&dir, "otro", false)).is_none());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn recognises_media_files() {
        assert!(is_media_file(Path::new("a.MP4")));
        assert!(is_media_file(Path::new("a.mp3")));
        assert!(!is_media_file(Path::new("a.exe")));
        assert!(!is_media_file(Path::new("a.mp4.part")));
    }
}
