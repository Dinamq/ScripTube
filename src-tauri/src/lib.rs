//! ScripTube: la interfaz pide trabajo por `request`, con las mismas rutas y respuestas que tenía la API local.

mod downloads;
mod media;
mod update;
mod ytdlp;

use std::path::{Path, PathBuf};

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, RunEvent, State};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

use downloads::DownloadManager;
use media::{Job, QUALITIES};
use ytdlp::YtDlp;

struct Engine {
    ytdlp: YtDlp,
    downloads: DownloadManager,
    default_dir: PathBuf,
}

fn ffmpeg_available() -> bool {
    which::which("ffmpeg").is_ok()
}

fn text<'a>(body: &'a Value, key: &str) -> Option<&'a str> {
    body.get(key).and_then(Value::as_str)
}

fn requested_directory(body: &Value, default: &Path) -> Result<PathBuf, String> {
    let directory = match body.get("directory") {
        None | Some(Value::Null) => default.to_path_buf(),
        Some(Value::String(s)) if s.trim().is_empty() => default.to_path_buf(),
        Some(Value::String(s)) => PathBuf::from(s.trim()),
        Some(_) => return Err("Carpeta no válida".into()),
    };
    if directory.is_absolute() && directory.is_dir() {
        Ok(directory)
    } else {
        Err(format!("La carpeta no existe: {}", directory.display()))
    }
}

async fn analyze(engine: &Engine, body: &Value) -> Result<Value, String> {
    let (url, platform) = media::video_source(text(body, "url").unwrap_or(""))?;
    let ytdlp = engine.ytdlp.clone();
    let info = tauri::async_runtime::spawn_blocking(move || ytdlp.probe(&url))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|error| {
            if error.starts_with("ERROR:") || error.starts_with("yt-dlp") {
                "No se pudo obtener el video. Revisa la URL y tu conexión. El contenido debe ser público; \
                 la plataforma puede exigir iniciar sesión o restringir el acceso."
                    .to_string()
            } else {
                error
            }
        })?;
    let title = info.get("title").and_then(Value::as_str).filter(|t| !t.is_empty()).unwrap_or("Sin título");
    let channel = ["channel", "uploader"].iter().find_map(|key| info.get(*key).and_then(Value::as_str)).unwrap_or("");
    Ok(json!({
        "title": title,
        "filename": media::sanitize_filename(title),
        "duration": media::format_duration(info.get("duration").and_then(Value::as_f64).unwrap_or(0.0)),
        "thumbnail": info.get("thumbnail"),
        "channel": channel,
        "platform": platform,
    }))
}

fn download(engine: &Engine, body: &Value) -> Result<Value, String> {
    let filename = text(body, "filename").filter(|f| !f.trim().is_empty()).ok_or("Escribe un nombre de archivo")?;
    let quality = text(body, "quality").unwrap_or("Mejor");
    if !QUALITIES.contains(&quality) {
        return Err("Calidad no válida".into());
    }
    let is_audio = text(body, "format") == Some("audio");
    let ffmpeg = ffmpeg_available();
    if is_audio && !ffmpeg {
        return Err("Convertir a MP3 requiere FFmpeg en el PATH. Descárgalo de ffmpeg.org".into());
    }
    let (url, _platform) = media::video_source(text(body, "url").unwrap_or(""))?;
    let out_dir = requested_directory(body, &engine.default_dir)?;
    let job = Job { url, filename: media::sanitize_filename(filename), is_audio, quality: quality.into(), out_dir };

    let overwrite = body.get("overwrite").and_then(Value::as_bool).unwrap_or(false);
    if let Some(existing) = media::existing_output(&job).filter(|_| !overwrite) {
        return Ok(json!({ "exists": existing.file_name().map(|n| n.to_string_lossy()) }));
    }
    engine.downloads.start(job, engine.ytdlp.clone(), ffmpeg)?;
    Ok(json!({ "started": true }))
}

fn open(app: &AppHandle, engine: &Engine, body: &Value) -> Result<Value, String> {
    let target = if text(body, "kind") == Some("file") {
        let state = engine.downloads.state();
        let raw = text(body, "file").or_else(|| state.get("file").and_then(Value::as_str)).map(PathBuf::from);
        // Abrir con el programa asociado ejecutaría cualquier archivo: solo se abren videos y audios.
        raw.filter(|p| p.is_absolute() && media::is_media_file(p) && p.is_file())
            .ok_or("El archivo ya no está en esa carpeta")?
    } else {
        requested_directory(body, &engine.default_dir)?
    };
    app.opener()
        .open_path(target.to_string_lossy(), None::<&str>)
        .map_err(|e| format!("No se pudo abrir: {e}"))?;
    Ok(json!({ "ok": true }))
}

#[tauri::command]
async fn request(app: AppHandle, engine: State<'_, Engine>, route: String, body: Option<Value>) -> Result<Value, String> {
    let body = body.unwrap_or(Value::Null);
    match route.as_str() {
        "config" => Ok(json!({ "download_dir": engine.default_dir, "ffmpeg": ffmpeg_available() })),
        "analyze" => analyze(&engine, &body).await,
        "download" => download(&engine, &body),
        "progress" => Ok(engine.downloads.state()),
        "cancel" => {
            engine.downloads.cancel();
            Ok(json!({ "ok": true }))
        }
        "open" => open(&app, &engine, &body),
        _ => Err("Solicitud no permitida.".into()),
    }
}

#[tauri::command]
async fn choose_folder(app: AppHandle) -> Result<Option<String>, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
        .await
        .map_err(|e| e.to_string())?;
    Ok(picked.and_then(|path| path.into_path().ok()).map(|path| path.to_string_lossy().into_owned()))
}

#[tauri::command]
fn read_clipboard(app: AppHandle) -> String {
    app.clipboard().read_text().unwrap_or_default()
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let paths = app.path();
            let data_dir = paths.app_local_data_dir()?;
            let default_dir = paths.download_dir().or_else(|_| paths.home_dir())?;
            // Copia de yt-dlp de una versión anterior de ScripTube, ya sin uso.
            let _ = std::fs::remove_dir_all(data_dir.join("bin"));
            let ytdlp = YtDlp::locate(&paths.resource_dir()?, &data_dir);
            ytdlp.update_in_background();
            app.manage(Engine { ytdlp, downloads: DownloadManager::new(), default_dir });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![request, choose_folder, read_clipboard])
        .build(tauri::generate_context!())
        .expect("no se pudo iniciar ScripTube");

    app.run(|app, event| {
        if let RunEvent::Exit = event {
            if let Some(engine) = app.try_state::<Engine>() {
                engine.downloads.shutdown();
            }
        }
    });
}
