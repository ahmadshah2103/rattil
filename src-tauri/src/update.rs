//! Looks for a newer version, and puts it in the place of this one. The page says when. Where it comes from is settled here:
//! an app that was built with `npm run app:build` is built anew from the same source, and one that was downloaded loads the next release.
use serde::Serialize;
use serde_json::{Value, json};
use std::{
    io::{BufRead, BufReader},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
};
use tauri::{
    AppHandle, Manager, State, async_runtime::spawn_blocking, ipc::Channel, process::current_binary,
};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Why it did not work, in a few words, and what the tools said.
#[derive(Serialize)]
pub struct Failure {
    what: String,
    more: String,
}
impl From<&str> for Failure {
    fn from(what: &str) -> Self {
        Failure {
            what: what.into(),
            more: String::new(),
        }
    }
}
fn failed(what: &str, more: impl ToString) -> Failure {
    Failure {
        what: what.into(),
        more: more.to_string(),
    }
}

/// The source that this app was built from, when it was built on this computer to be used here (`scripts/native.mjs`).
struct Source {
    folder: PathBuf,
    commit: &'static str,
    /// Where the tools are. An app that is opened with a click does not know the paths of the terminal.
    path: &'static str,
}
fn source(app: &AppHandle) -> Option<Source> {
    let (folder, commit, path) = (
        option_env!("RATTIL_SOURCE")?,
        option_env!("RATTIL_COMMIT")?,
        option_env!("RATTIL_PATH")?,
    );
    let folder = PathBuf::from(folder);
    if commit.is_empty()
        || !folder.join(".git").exists()
        || !folder.join("scripts/update.mjs").exists()
    {
        return None;
    }
    // A package of a Linux system belongs to that system. It is not ours to replace.
    let built = |here: PathBuf| {
        folder
            .join("src-tauri/target")
            .canonicalize()
            .is_ok_and(|target| here.starts_with(target))
    };
    let ours = cfg!(target_os = "macos")
        || is_appimage(app)
        || current_binary(&app.env()).is_ok_and(built);
    ours.then_some(Source {
        folder,
        commit,
        path,
    })
}
#[cfg(target_os = "linux")]
fn is_appimage(app: &AppHandle) -> bool {
    app.env().appimage.is_some()
}
#[cfg(not(target_os = "linux"))]
fn is_appimage(_: &AppHandle) -> bool {
    false
}

impl Source {
    /// Starts the script that does the work, with Node from where it was, or from where a terminal finds it now.
    fn start(&self, args: &[&str]) -> std::io::Result<Child> {
        let run = |path: &str| {
            Command::new("node")
                .arg(self.folder.join("scripts/update.mjs"))
                .args(args)
                .current_dir(&self.folder)
                .env("PATH", path)
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .stderr(Stdio::null())
                .spawn()
        };
        run(self.path).or_else(|e| {
            let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/sh".into());
            let said = Command::new(shell)
                .args(["-lic", "printf '\\n%s' \"$PATH\""])
                .stdin(Stdio::null())
                .stderr(Stdio::null())
                .output()?;
            run(String::from_utf8_lossy(&said.stdout)
                .lines()
                .last()
                .ok_or(e)?)
        })
    }
    /// Runs it to the end. Each line it says is an object, and the last one is the result.
    fn run(&self, args: &[&str], mut heard: impl FnMut(&Value)) -> Result<Value, Failure> {
        // As long as this app is there, so is the pipe into the script. When it is gone, the script stops as well.
        let mut child = self
            .start(args)
            .map_err(|e| failed("Node was not found", e))?;
        let pipe = child.stdin.take();
        let mut last = Value::Null;
        for line in child
            .stdout
            .take()
            .into_iter()
            .flat_map(|o| BufReader::new(o).lines())
            .map_while(Result::ok)
        {
            if let Ok(x) = serde_json::from_str(&line) {
                heard(&x);
                last = x;
            }
        }
        drop(pipe);
        let ended = child.wait().map_err(|e| failed("It stopped", e))?;
        if let Some(what) = last["error"].as_str() {
            return Err(failed(what, last["more"].as_str().unwrap_or_default()));
        }
        if ended.success() {
            Ok(last)
        } else {
            Err(failed("It stopped", ended))
        }
    }
}

/// Whether releases of this app are signed. Before the first one, there is no key, and nothing to load.
pub fn signed(app: &AppHandle) -> bool {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|x| x["pubkey"].as_str())
        .is_some_and(|key| !key.is_empty())
}

/// The release that was found last.
#[derive(Default)]
pub struct Found(Mutex<Option<Update>>);

/// What is new: `way` says where it would come from, and `news` is null when there is nothing. With the way `page`, the app cannot do it itself.
#[tauri::command]
pub async fn look(app: AppHandle, found: State<'_, Found>) -> Result<Value, Failure> {
    if let Some(source) = source(&app) {
        let said = spawn_blocking(move || source.run(&["look", source.commit], |_| {}))
            .await
            .map_err(|e| failed("It stopped", e))??;
        return Ok(json!({ "way": "source", "news": said["news"] }));
    }
    if !signed(&app) {
        return Ok(json!({ "way": "page", "news": null }));
    }
    let update = app
        .updater()
        .map_err(|e| failed("It could not be looked for", e))?
        .check()
        .await
        .map_err(|e| failed("GitHub could not be reached", e))?;
    let news = update.as_ref().map(|u| {
        let notes: Vec<_> = u
            .body
            .iter()
            .flat_map(|b| b.lines())
            .filter_map(|l| {
                l.trim()
                    .strip_prefix("- ")
                    .or_else(|| l.trim().strip_prefix("* "))
            })
            .collect();
        json!({ "version": u.version, "notes": notes, "more": 0 })
    });
    *found.0.lock().map_err(|_| "It stopped")? = update;
    Ok(json!({ "way": "release", "news": news }))
}

/// Gets the new version and puts it in place. `share` hears how far it is, from 0 to 1. This one runs on until `again`.
#[tauri::command]
pub async fn update(
    app: AppHandle,
    found: State<'_, Found>,
    share: Channel<f64>,
) -> Result<(), Failure> {
    if let Some(source) = source(&app) {
        let here = current_binary(&app.env())
            .map_err(|e| failed("It is not known where this app is", e))?;
        return spawn_blocking(move || {
            let here = Path::new(&here).to_string_lossy();
            let said = source.run(&["run", source.commit, &here], |x| {
                if let Some(part) = x["share"].as_f64() {
                    let _ = share.send(part);
                }
            })?;
            if said["done"] == true {
                Ok(())
            } else {
                Err("It stopped before the end".into())
            }
        })
        .await
        .map_err(|e| failed("It stopped", e))?;
    }
    let update = found
        .0
        .lock()
        .map_err(|_| "It stopped")?
        .clone()
        .ok_or("There is nothing new")?;
    let mut have = 0;
    // The signature is checked before anything is replaced.
    update
        .download_and_install(
            |more, all| {
                have += more;
                let _ = share.send(all.map_or(0.5, |all| have as f64 / all as f64).min(0.97));
            },
            || {},
        )
        .await
        .map_err(|e| failed("The new version could not be put in place", e))
}

/// Closes the app and opens the new one.
#[tauri::command]
pub fn again(app: AppHandle) {
    app.request_restart();
}

/// What the updates need, once the app is there.
pub fn prepare(app: &tauri::App) -> tauri::Result<()> {
    app.manage(Found::default());
    if signed(app.handle()) {
        app.handle()
            .plugin(tauri_plugin_updater::Builder::new().build())?;
    }
    Ok(())
}
