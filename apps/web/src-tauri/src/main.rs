#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::Write;
use tauri::{
    ipc::{InvokeBody, Request},
    webview::{NewWindowResponse, PermissionKind, PermissionResponse, WebviewWindowBuilder},
    AppHandle, Url,
};
use tauri_plugin_dialog::DialogExt;

// Never allow navigation or camera requests from a remote page. The WebView
// receives application assets via Tauri's own protocol, not a local HTTP server.
fn trusted(url: &Url) -> bool {
    if !url.username().is_empty() || url.password().is_some() { return false; }
    match (url.scheme(), url.host_str(), url.port()) {
        ("tauri", Some("localhost"), None) => true,
        ("https", Some("tauri.localhost"), None) => true,
        ("http", Some("tauri.localhost"), None) => true,
        ("http", Some("127.0.0.1"), Some(1420)) => cfg!(dev),
        _ => false,
    }
}

fn export_name(name: &str) -> Option<(&'static str, &'static str)> {
    if name.is_empty() || name.len() > 128 || name.starts_with('.') ||
        !name.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b)) { return None; }
    match name.rsplit_once('.')?.1 {
        "json" => Some(("JSON", "json")),
        "csv" => Some(("CSV", "csv")),
        "png" => Some(("PNG", "png")),
        _ => None,
    }
}

// The caller cannot choose a filesystem path: the native Save dialog does.
// Raw bytes are used only for explicit exports, not for camera frames.
#[tauri::command]
async fn save_export(app: AppHandle, request: Request<'_>) -> Result<bool, String> {
    let name = request.headers().get("x-vision-export-name").and_then(|v| v.to_str().ok())
        .ok_or("Missing export name")?.to_owned();
    let (label, extension) = export_name(&name).ok_or("Invalid export name")?;
    let bytes = match request.body() {
        InvokeBody::Raw(bytes) if !bytes.is_empty() => bytes.clone(),
        _ => return Err("Empty or invalid export".into()),
    };
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = app.dialog().file().set_file_name(&name).add_filter(label, &[extension]).blocking_save_file() else {
            return Ok(false);
        };
        let path = path.into_path().map_err(|e| e.to_string())?;
        let parent = path.parent().ok_or("Invalid destination")?;
        let mut tmp = tempfile::NamedTempFile::new_in(parent).map_err(|e| e.to_string())?;
        tmp.write_all(&bytes).and_then(|_| tmp.as_file().sync_all()).map_err(|e| e.to_string())?;
        tmp.persist(path).map_err(|e| e.to_string())?;
        Ok(true)
    }).await.map_err(|e| e.to_string())?
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![save_export])
        .setup(|app| {
            let config = app.config().app.windows.first().ok_or("Missing main window")?;
            WebviewWindowBuilder::from_config(app, config)?
                .on_navigation(trusted)
                .on_new_window(|_, _| NewWindowResponse::Deny)
                .on_permission_request(|webview, kind| {
                    if !webview.url().is_ok_and(|url| trusted(&url)) { return PermissionResponse::Deny; }
                    match kind {
                        // Only the explicit Start camera action invokes getUserMedia;
                        // the OS still controls application-level camera permission.
                        PermissionKind::Camera => {
                            #[cfg(target_os = "macos")]
                            { PermissionResponse::Default }
                            #[cfg(not(target_os = "macos"))]
                            { PermissionResponse::Allow }
                        },
                        _ => PermissionResponse::Deny,
                    }
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to run VisionLab");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_own_origin_is_trusted() {
        for url in ["tauri://localhost/", "https://tauri.localhost/"] {
            assert!(trusted(&Url::parse(url).unwrap()));
        }
        for url in ["https://tauri.localhost.example.com/", "https://example.org/", "https://tauri.localhost:444/", "https://user@tauri.localhost/"] {
            assert!(!trusted(&Url::parse(url).unwrap()));
        }
    }
    #[test]
    fn exports_have_no_caller_controlled_path() {
        for name in ["detection.json", "counter.csv", "annotated.png"] { assert!(export_name(name).is_some()); }
        for name in ["../a.json", "C:\\a.json", "/a.csv", "script.exe", ".json", "x.png/other"] { assert!(export_name(name).is_none()); }
    }
}
