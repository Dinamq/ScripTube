//! Actualización de yt-dlp: la versión en carpeta arranca rápido pero no se actualiza sola.
//!
//! Cada versión se descomprime en su propia carpeta (`<datos>/yt-dlp/<versión>/`) y un archivo
//! `current` dice cuál usar. Se cambia de versión solo cuando la nueva está completa y verificada.

use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde_json::Value;
use sha2::{Digest, Sha256};

const LATEST_RELEASE: &str = "https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest";
const DOWNLOADS: &str = "https://github.com/yt-dlp/yt-dlp/releases/download";
const ASSET: &str = "yt-dlp_win.zip";
const CURRENT_FILE: &str = "current";
const MAX_ARCHIVE_BYTES: u64 = 200 * 1024 * 1024;

/// La versión descargada que está en uso, si hay alguna y sigue completa.
pub fn installed(data_dir: &Path) -> Option<PathBuf> {
    let version = std::fs::read_to_string(data_dir.join(CURRENT_FILE)).ok()?;
    let exe = data_dir.join(version.trim()).join("yt-dlp.exe");
    exe.is_file().then_some(exe)
}

/// Versiones de yt-dlp con formato AAAA.MM.DD o AAAA.MM.DD.N.
pub fn is_newer(candidate: &str, than: &str) -> bool {
    let parse = |v: &str| v.split('.').map(|part| part.parse::<u64>().unwrap_or(0)).collect::<Vec<_>>();
    parse(candidate) > parse(than)
}

fn valid_tag(tag: &str) -> bool {
    !tag.is_empty() && tag.chars().all(|c| c.is_ascii_digit() || c == '.')
}

/// Devuelve `Some(Some(ruta))` si instaló una versión nueva, `Some(None)` si la del instalador
/// ya es la última y hay que volver a ella, y `None` si no hay nada que cambiar.
pub fn update(data_dir: &Path, installed: Option<&str>, bundled: Option<&str>) -> Result<Option<Option<PathBuf>>, String> {
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(120))
        .user_agent("ScripTube (https://github.com/Dinamq/ScripTube)")
        .build();
    let release: Value = agent
        .get(LATEST_RELEASE)
        .call()
        .map_err(|e| e.to_string())?
        .into_json()
        .map_err(|e| e.to_string())?;
    let latest = release.get("tag_name").and_then(Value::as_str).filter(|t| valid_tag(t)).ok_or("versión no válida")?;

    if installed.is_some_and(|v| !is_newer(latest, v)) {
        return Ok(None);
    }
    if bundled.is_some_and(|v| !is_newer(latest, v)) {
        let _ = std::fs::remove_file(data_dir.join(CURRENT_FILE));
        return Ok(Some(None));
    }

    let sums = agent
        .get(&format!("{DOWNLOADS}/{latest}/SHA2-256SUMS"))
        .call()
        .map_err(|e| e.to_string())?
        .into_string()
        .map_err(|e| e.to_string())?;
    let expected = sums
        .lines()
        .filter_map(|line| line.split_once(char::is_whitespace))
        .find(|(_, name)| name.trim() == ASSET)
        .map(|(hash, _)| hash.trim().to_ascii_lowercase())
        .ok_or("la lista SHA2-256SUMS no incluye el archivo")?;

    let mut archive = Vec::new();
    agent
        .get(&format!("{DOWNLOADS}/{latest}/{ASSET}"))
        .call()
        .map_err(|e| e.to_string())?
        .into_reader()
        .take(MAX_ARCHIVE_BYTES)
        .read_to_end(&mut archive)
        .map_err(|e| e.to_string())?;
    if format!("{:x}", Sha256::digest(&archive)) != expected {
        return Err("el SHA-256 no coincide".into());
    }

    let staging = data_dir.join(format!(".{latest}.partial"));
    let target = data_dir.join(latest);
    let _ = std::fs::remove_dir_all(&staging);
    std::fs::create_dir_all(&staging).map_err(|e| e.to_string())?;
    zip::ZipArchive::new(Cursor::new(archive))
        .and_then(|mut zip| zip.extract(&staging))
        .map_err(|e| e.to_string())?;
    if !staging.join("yt-dlp.exe").is_file() {
        return Err("el archivo no contiene yt-dlp.exe".into());
    }
    let _ = std::fs::remove_dir_all(&target);
    std::fs::rename(&staging, &target).map_err(|e| e.to_string())?;

    let pointer = data_dir.join(format!("{CURRENT_FILE}.tmp"));
    std::fs::write(&pointer, latest).map_err(|e| e.to_string())?;
    std::fs::rename(&pointer, data_dir.join(CURRENT_FILE)).map_err(|e| e.to_string())?;
    remove_other_versions(data_dir, latest);
    Ok(Some(Some(target.join("yt-dlp.exe"))))
}

/// Las versiones antiguas solo se borran si nada las está usando; si Windows las tiene abiertas, quedan para otra vez.
fn remove_other_versions(data_dir: &Path, keep: &str) {
    let Ok(entries) = std::fs::read_dir(data_dir) else { return };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if entry.path().is_dir() && name != keep {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_versions_by_number() {
        assert!(is_newer("2026.12.06", "2026.11.30"));
        assert!(is_newer("2026.12.06.1", "2026.12.06"));
        assert!(is_newer("2027.01.02", "2026.12.31"));
        assert!(!is_newer("2026.12.06", "2026.12.06"));
        assert!(!is_newer("2026.11.30", "2026.12.06"));
    }

    #[test]
    fn rejects_tags_that_could_escape_the_folder() {
        assert!(valid_tag("2026.12.06"));
        assert!(!valid_tag("../evil"));
        assert!(!valid_tag(""));
    }

    /// Necesita red: `npm test -- -- --ignored`.
    #[test]
    #[ignore]
    fn installs_the_latest_release_from_github() {
        let dir = std::env::temp_dir().join(format!("scriptube-update-net-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("2020.01.01")).unwrap();
        let exe = update(&dir, Some("2020.01.01"), Some("2020.01.01")).unwrap().unwrap().unwrap();
        assert!(exe.is_file());
        assert_eq!(installed(&dir).unwrap(), exe);
        assert!(!dir.join("2020.01.01").exists(), "la versión antigua debe borrarse");
        assert_eq!(update(&dir, crate::ytdlp::version_of(&exe).as_deref(), None).unwrap(), None);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn uses_only_complete_installed_versions() {
        let dir = std::env::temp_dir().join(format!("scriptube-update-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("2026.12.06")).unwrap();
        std::fs::write(dir.join(CURRENT_FILE), "2026.12.06\n").unwrap();
        assert!(installed(&dir).is_none());
        std::fs::write(dir.join("2026.12.06").join("yt-dlp.exe"), "x").unwrap();
        assert_eq!(installed(&dir).unwrap(), dir.join("2026.12.06").join("yt-dlp.exe"));
        std::fs::remove_dir_all(dir).unwrap();
    }
}
