//! Rattil in a window of its own. The page is the same as on the web. What a browser does for a page is done here:
//! running the model, saving files, and asking for the microphone.
#[cfg(target_os = "macos")]
mod fingers;
mod listen;
#[cfg(target_os = "macos")]
mod place;
#[cfg(desktop)]
mod update;

use base64::prelude::*;
use listen::Ear;
use std::sync::{Arc, OnceLock};
#[cfg(desktop)]
use std::time::Instant;
use tauri::{
    AppHandle, Manager, Url,
    async_runtime::spawn_blocking,
    ipc::{InvokeBody, Request, Response},
    webview::{PermissionKind, PermissionResponse},
};
#[cfg(desktop)]
use tauri_plugin_window_state::StateFlags;

/// The one that hears, and the one that decides.
const MODELS: [&str; 2] = ["model/tajweed-v2-int7.onnx", "model/decide-int7.onnx"];

/// The models, once they have been asked for, or why they do not run on this device.
#[derive(Clone, Default)]
struct Ears(Arc<OnceLock<Result<Ear, String>>>);

fn ear(app: &AppHandle, ears: &Ears) -> Result<(), String> {
    ears.0
        .get_or_init(|| {
            let file = |name: &str| {
                app.asset_resolver()
                    .get(name.into())
                    .map(|x| x.bytes)
                    .ok_or("a model is missing")
            };
            Ear::new(file(MODELS[0])?, file(MODELS[1])?)
        })
        .as_ref()
        .map(|_| ())
        .map_err(Clone::clone)
}

/// What the page sent. From a page on Android only text gets here, so there the bytes come as base64.
fn bytes(request: &Request<'_>) -> Result<Vec<u8>, String> {
    match request.body() {
        InvokeBody::Raw(b) => Ok(b.clone()),
        InvokeBody::Json(v) => v["bytes"]
            .as_str()
            .and_then(|t| BASE64_STANDARD.decode(t).ok())
            .ok_or_else(|| "bytes were expected".into()),
    }
}

/// Loads the models and tries them out.
#[tauri::command]
async fn start(app: AppHandle) -> Result<(), String> {
    // To try the page's own engine while working on it: RATTIL_DEAF=1 npm run app
    #[cfg(debug_assertions)]
    if std::env::var_os("RATTIL_DEAF").is_some() {
        return Err("it was asked not to hear".into());
    }
    let ears = app.state::<Ears>().inner().clone();
    spawn_blocking(move || ear(&app, &ears))
        .await
        .map_err(|e| e.to_string())?
}

/// Hears some frames of sound. Numbers go in and out as 32-bit floats.
#[tauri::command]
async fn hear(app: AppHandle, request: Request<'_>) -> Result<Response, String> {
    ask(&app, &request, |ear, sound| {
        ear.hear(
            sound
                .as_chunks()
                .0
                .iter()
                .map(|&b| f32::from_le_bytes(b))
                .collect(),
        )
    })
    .await
}

/// Decides which sounds were said in some places.
#[tauri::command]
async fn decide(app: AppHandle, request: Request<'_>) -> Result<Response, String> {
    ask(&app, &request, |ear, asked| ear.decide(asked)).await
}

async fn ask(
    app: &AppHandle,
    request: &Request<'_>,
    what: fn(&Ear, &[u8]) -> Result<Vec<f32>, String>,
) -> Result<Response, String> {
    let (ears, asked) = (app.state::<Ears>().inner().clone(), bytes(request)?);
    spawn_blocking(move || {
        let Some(Ok(ear)) = ears.0.get() else {
            return Err("the models have not been started".into());
        };
        Ok(Response::new(
            what(ear, &asked)?
                .iter()
                .flat_map(|v| v.to_le_bytes())
                .collect::<Vec<_>>(),
        ))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Puts a file where downloads go, under a name that is still free, and says which name that was.
#[tauri::command]
async fn save(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let name = request
        .headers()
        .get("name")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("rattil")
        .replace(['/', '\\', ':'], "-");
    // Some Linux systems have not decided on a folder for downloads.
    let folder = app
        .path()
        .download_dir()
        .or_else(|_| app.path().home_dir().map(|h| h.join("Downloads")))
        .map_err(|e| e.to_string())?;
    let file = bytes(&request)?;
    spawn_blocking(move || {
        std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
        let (stem, end) = name.rsplit_once('.').unwrap_or((&name, "bin"));
        let free = (1..)
            .map(|n| {
                if n == 1 {
                    format!("{stem}.{end}")
                } else {
                    format!("{stem} ({n}).{end}")
                }
            })
            .find(|x| !folder.join(x).exists())
            .unwrap_or(name.clone());
        std::fs::write(folder.join(&free), file).map_err(|e| e.to_string())?;
        Ok(free)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Latitude and longitude of this computer, or "blocked", or "unknown". Everywhere but on a Mac the web view tells the page itself.
#[tauri::command]
async fn place(app: AppHandle) -> Result<(f64, f64), String> {
    #[cfg(target_os = "macos")]
    {
        let (tell, told) = std::sync::mpsc::channel();
        app.run_on_main_thread(move || place::ask(tell))
            .map_err(|e| e.to_string())?;
        // The first time, the user reads the question of the system before anything comes back.
        spawn_blocking(move || {
            told.recv_timeout(std::time::Duration::from_secs(90))
                .unwrap_or(Err("unknown"))
        })
        .await
        .map_err(|e| e.to_string())?
        .map_err(Into::into)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
        Err("unknown".into())
    }
}

/// Only our own page is ever shown here, because it alone may use the microphone and the place. A link to another one opens in the browser.
fn ours(url: &Url) -> bool {
    // While somebody works on the app, the page comes from their own server.
    cfg!(debug_assertions)
        || url.scheme() == "tauri"
        || url.scheme() == "about"
        || url.host_str() == Some("tauri.localhost")
}

/// It records when somebody presses the microphone, and asks for the place when somebody
/// wants the prayer times there, so it is not asked a second time. Where the system asks for every program, it still does.
fn allowed(kind: PermissionKind) -> PermissionResponse {
    match kind {
        PermissionKind::Microphone | PermissionKind::Geolocation => PermissionResponse::Allow,
        // On Linux: the names of the microphones, to choose from.
        PermissionKind::Other if cfg!(target_os = "linux") => PermissionResponse::Allow,
        _ => PermissionResponse::Default,
    }
}

/// `rattil --check` tries the model on this computer, without a window, and says how fast it is.
#[cfg(desktop)]
fn check(context: &tauri::Context) -> Result<String, String> {
    let file = |name: &str| {
        context
            .assets()
            .get(&name.into())
            .map(|f| f.into_owned())
            .ok_or("a model is missing")
    };
    let (hears, decides) = (file(MODELS[0])?, file(MODELS[1])?);
    let t = Instant::now();
    let ear = Ear::new(hears, decides)?;
    let loaded = t.elapsed().as_millis();
    let mut times: Vec<_> = (0..5)
        .map(|_| {
            let t = Instant::now();
            ear.hear(vec![0.0; 80 * 680])
                .map(|_| t.elapsed().as_millis())
        })
        .collect::<Result<_, _>>()?;
    times.sort_unstable();
    Ok(format!(
        "The model works on this computer. It starts in {loaded} ms and hears 6.8 seconds of sound in {} ms.",
        times[2]
    ))
}

/// Prepares the window of a computer. A phone has only the one screen, and `MainActivity.kt` looks after that.
#[cfg(desktop)]
fn window(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let window = app.get_webview_window("main").ok_or("there is no window")?;
    // Older versions of WebKit on Linux offer no microphone unless they are told to.
    #[cfg(target_os = "linux")]
    window.with_webview(|w| {
        use webkit2gtk::{SettingsExt, WebViewExt};
        if let Some(s) = WebViewExt::settings(&w.inner()) {
            s.set_enable_media_stream(true);
        }
    })?;
    #[cfg(target_os = "macos")]
    fingers::watch(window.clone());
    // The page shows the window as soon as it has something to show. Should it fail to, the window appears anyway.
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(4));
        let _ = window.show();
    });
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    #[cfg(desktop)]
    if std::env::args().nth(1).as_deref() == Some("--check") {
        let said = check(&context);
        println!("{}", said.as_ref().unwrap_or_else(|e| e));
        std::process::exit(i32::from(said.is_err()));
    }
    // With NVIDIA's own driver, WebKit's faster way of drawing often leaves the window empty.
    #[cfg(target_os = "linux")]
    if std::path::Path::new("/proc/driver/nvidia/version").exists()
        && std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none()
    {
        // SAFETY: nothing else runs yet that could read the environment.
        unsafe { std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1") };
    }
    let guard = tauri::plugin::Builder::<tauri::Wry>::new("guard")
        .on_navigation(|_, url| ours(url))
        .build();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(guard);
    // The window comes back where it was, and as large.
    #[cfg(desktop)]
    let app = app
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .setup(|app| {
            update::prepare(app)?;
            window(app)
        });
    app.on_permission_request(|_, kind| allowed(kind))
        .manage(Ears::default())
        .invoke_handler(tauri::generate_handler![
            start,
            hear,
            decide,
            save,
            place,
            #[cfg(target_os = "macos")]
            fingers::fingers,
            #[cfg(desktop)]
            update::look,
            #[cfg(desktop)]
            update::update,
            #[cfg(desktop)]
            update::again
        ])
        .run(context)
        .expect("Rattil could not start");
}
