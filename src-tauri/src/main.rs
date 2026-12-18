#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    path::Path,
    process::{Child, Command, Stdio},
    sync::{atomic::{AtomicBool, Ordering}, Arc, Mutex},
    thread,
    time::{Duration, Instant},
};
use tauri::{menu::{MenuBuilder, SubmenuBuilder}, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::UpdaterExt;

#[derive(Default)]
struct Processes {
    children: Mutex<Vec<Child>>,
    stopping: AtomicBool,
    checking_updates: AtomicBool,
    update_schedule_started: AtomicBool,
}

impl Processes {
    fn stop(&self) -> Result<(), String> {
        self.stopping.store(true, Ordering::SeqCst);
        let mut children = self.children.lock().unwrap();
        for child in children.iter_mut().rev() {
            #[cfg(unix)]
            unsafe { libc::kill(-(child.id() as i32), libc::SIGTERM); }
            #[cfg(windows)]
            let _ = Command::new("taskkill").args(["/PID", &child.id().to_string(), "/T", "/F"]).status();
        }
        let deadline = Instant::now() + Duration::from_secs(3);
        let mut failure = None;
        for child in children.iter_mut() {
            while Instant::now() < deadline && matches!(child.try_wait(), Ok(None)) {
                thread::sleep(Duration::from_millis(50));
            }
            let _ = child.kill();
            if let Err(error) = child.wait() { failure = Some(error.to_string()); }
        }
        children.clear();
        match failure { Some(error) => Err(format!("Gagal menunggu proses studio berhenti: {error}")), None => Ok(()) }
    }

    fn running(&self) -> Result<(), String> {
        if self.stopping.load(Ordering::SeqCst) { return Err("Aplikasi sedang ditutup".into()); }
        for child in self.children.lock().unwrap().iter_mut() {
            if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
                return Err(format!("Proses studio berhenti: {status}. Lihat desktop.log di direktori data."));
            }
        }
        Ok(())
    }
}

fn spawn_process(state: &Processes, root: &Path, data: &Path, program: &Path, args: &[&str], port: u16, ready: &Path) -> Result<(), String> {
    let log = OpenOptions::new().create(true).append(true).open(data.join("desktop.log")).map_err(|e| e.to_string())?;
    let runtime = root.join("runtime");
    let bin = runtime.join("bin");
    let path = std::env::join_paths(std::iter::once(bin.clone()).chain(std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()))).map_err(|e| e.to_string())?;
    let exe = if cfg!(windows) { ".exe" } else { "" };
    let mut command = Command::new(program);
    command.args(args).current_dir(root)
        .env("STUDIO_ROOT", root).env("STUDIO_DATA", data)
        .env("STUDIO_SECRET_KEY_FILE", data.join("secret.key"))
        .env("LEMO_DIR", root.join("vendor/lemo-opuscar"))
        .env("STUDIO_NODE", bin.join(format!("node{exe}")))
        .env("STUDIO_PYTHON", bin.join(format!("python{exe}")))
        .env("FFMPEG_DIR", &bin).env("PATH", path)
        .env("PLAYWRIGHT_BROWSERS_PATH", runtime.join("browsers"))
        .env("AFUY_DESKTOP_READY_FILE", ready)
        .env("HOST", "127.0.0.1").env("PORT", port.to_string())
        .env("ORIGIN", format!("http://127.0.0.1:{port}"))
        .env("BODY_SIZE_LIMIT", "80M")
        .stdin(Stdio::null()).stdout(Stdio::from(log.try_clone().map_err(|e| e.to_string())?)).stderr(Stdio::from(log));
    #[cfg(unix)]
    { use std::os::unix::process::CommandExt; command.process_group(0); }
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; command.creation_flags(0x08000000); }
    let mut children = state.children.lock().unwrap();
    if state.stopping.load(Ordering::SeqCst) { return Err("Aplikasi sedang ditutup".into()); }
    children.push(command.spawn().map_err(|e| format!("Gagal menjalankan {}: {e}", program.display()))?);
    Ok(())
}

fn start(app: &tauri::AppHandle, state: &Arc<Processes>) -> Result<(), String> {
    let root = app.path().resource_dir().map_err(|e| e.to_string())?;
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&data).map_err(|e| e.to_string())?;
    let ready = data.join("desktop-worker.ready");
    match fs::remove_file(&ready) { Ok(()) => {}, Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}, Err(e) => return Err(e.to_string()) }
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    drop(listener);
    let bun = root.join("runtime/bin").join(if cfg!(windows) { "bun.exe" } else { "bun" });
    spawn_process(state, &root, &data, &bun, &["./build/index.js"], port, &ready)?;
    let deadline = Instant::now() + Duration::from_secs(45);
    loop {
        state.running()?;
        if let Ok(mut stream) = TcpStream::connect_timeout(&format!("127.0.0.1:{port}").parse().unwrap(), Duration::from_millis(300)) {
            let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
            if stream.write_all(b"GET /login HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n").is_ok() {
                let mut response = [0; 16];
                if stream.read(&mut response).map_or(false, |n| n >= 9 && response.starts_with(b"HTTP/1.")) { break; }
            }
        }
        if Instant::now() >= deadline { return Err("Server studio tidak siap; lihat desktop.log di direktori data.".into()); }
        thread::sleep(Duration::from_millis(100));
    }
    spawn_process(state, &root, &data, &bun, &["./worker/worker.mjs"], port, &ready)?;
    let deadline = Instant::now() + Duration::from_secs(150);
    while !ready.exists() {
        state.running()?;
        if Instant::now() >= deadline { return Err("Worker tidak siap; lihat desktop.log di direktori data.".into()); }
        thread::sleep(Duration::from_millis(200));
    }
    let url = format!("http://127.0.0.1:{port}/").parse().map_err(|e: url::ParseError| e.to_string())?;
    let update_state = state.clone();
    WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
        .title("Afuy Labs").inner_size(1280.0, 800.0)
        .on_page_load(move |window, payload| {
            if payload.event() != tauri::webview::PageLoadEvent::Finished
                || update_state.update_schedule_started.swap(true, Ordering::SeqCst) { return; }
            let app = window.app_handle().clone();
            let state = update_state.clone();
            thread::spawn(move || {
                check_updates(app.clone(), state.clone(), false);
                let mut next = Instant::now() + Duration::from_secs(24 * 60 * 60);
                while !state.stopping.load(Ordering::SeqCst) {
                    thread::sleep(Duration::from_secs(1));
                    if Instant::now() >= next {
                        check_updates(app.clone(), state.clone(), false);
                        next = Instant::now() + Duration::from_secs(24 * 60 * 60);
                    }
                }
            });
        }).build().map_err(|e| e.to_string())?;
    Ok(())
}

fn check_updates(app: tauri::AppHandle, state: Arc<Processes>, manual: bool) {
    if state.stopping.load(Ordering::SeqCst) || state.checking_updates.swap(true, Ordering::SeqCst) { return; }
    tauri::async_runtime::spawn(async move {
        let mut approved = false;
        let mut stopped_for_update = false;
        let result: Result<(), String> = async {
            let base = env!("AFUY_UPDATE_ENDPOINT").trim_end_matches('/');
            let endpoint = format!("{base}/{{{{target}}}}/{{{{arch}}}}/{{{{current_version}}}}").parse().map_err(|e: url::ParseError| e.to_string())?;
            let update = app.updater_builder().pubkey(env!("AFUY_UPDATE_PUBLIC_KEY")).endpoints(vec![endpoint]).map_err(|e| e.to_string())?.build().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
            let Some(update) = update else {
                if manual { app.dialog().message("Afuy Labs sudah versi terbaru.").title("Pembaruan").blocking_show(); }
                return Ok(());
            };
            if state.stopping.load(Ordering::SeqCst) { return Ok(()); }
            approved = app.dialog().message(format!("Versi {} tersedia. Pasang sekarang? Studio akan dimulai ulang setelah pemasangan.\n\n{}", update.version, update.body.as_deref().unwrap_or("")))
                .title("Pembaruan tersedia")
                .buttons(MessageDialogButtons::OkCancelCustom("Pasang".into(), "Nanti".into()))
                .blocking_show();
            if !approved || state.stopping.load(Ordering::SeqCst) { return Ok(()); }
            let bytes = update.download(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
            if state.stopping.load(Ordering::SeqCst) { return Ok(()); }
            let path = app.path().app_data_dir().map_err(|e| e.to_string())?.join("studio.db");
            let mut db = rusqlite::Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_WRITE).map_err(|e| e.to_string())?;
            db.busy_timeout(Duration::from_secs(5)).map_err(|e| e.to_string())?;
            let transaction = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(|e| e.to_string())?;
            let running: bool = transaction.query_row("SELECT EXISTS(SELECT 1 FROM jobs WHERE status = 'running')", [], |row| row.get(0)).map_err(|e| e.to_string())?;
            if running {
                transaction.rollback().map_err(|e| e.to_string())?;
                app.dialog().message("Pekerjaan sedang berjalan. Tunggu hingga selesai, lalu pilih Periksa pembaruan untuk memasang versi baru.")
                    .title("Pembaruan ditunda").blocking_show();
                return Ok(());
            }
            if state.stopping.load(Ordering::SeqCst) { return Ok(()); }
            stopped_for_update = true;
            state.stop()?;
            transaction.commit().map_err(|e| e.to_string())?;
            drop(db);
            update.install(bytes).map_err(|e| e.to_string())?;
            app.restart();
        }.await;
        if let Err(error) = result {
            if (manual || approved) && (!state.stopping.load(Ordering::SeqCst) || stopped_for_update) {
                let message = if stopped_for_update { format!("Pembaruan gagal: {error}\n\nSilakan buka kembali Afuy Labs.") } else { format!("Pembaruan gagal: {error}") };
                app.dialog().message(message).title("Pembaruan").kind(MessageDialogKind::Error).blocking_show();
            }
        }
        if stopped_for_update { app.exit(1); }
        state.checking_updates.store(false, Ordering::SeqCst);
    });
}

fn main() {
    let processes = Arc::new(Processes::default());
    let setup_state = processes.clone();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") { let _ = window.set_focus(); }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(move |app| {
            let menu = SubmenuBuilder::new(app, "Afuy Labs").text("update", "Periksa pembaruan").quit().build()?;
            app.set_menu(MenuBuilder::new(app).item(&menu).build()?)?;
            let update_state = setup_state.clone();
            app.on_menu_event(move |app, event| { if event.id().0 == "update" { check_updates(app.clone(), update_state.clone(), true); } });
            let handle = app.handle().clone();
            let state = setup_state.clone();
            thread::spawn(move || {
                if let Err(error) = start(&handle, &state) {
                    if !state.stopping.load(Ordering::SeqCst) {
                        let _ = state.stop();
                        handle.dialog().message(error).title("Afuy Labs gagal dimulai").kind(MessageDialogKind::Error).blocking_show();
                        handle.exit(1);
                    }
                    return;
                }
                while !state.stopping.load(Ordering::SeqCst) {
                    if let Err(error) = state.running() {
                        if !state.stopping.load(Ordering::SeqCst) {
                            let _ = state.stop();
                            handle.dialog().message(error).title("Afuy Labs berhenti").kind(MessageDialogKind::Error).blocking_show();
                            handle.exit(1);
                        }
                        break;
                    }
                    thread::sleep(Duration::from_secs(1));
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!()).expect("Gagal membuat aplikasi desktop");
    app.run(move |_app, event| { if matches!(event, tauri::RunEvent::Exit) { let _ = processes.stop(); } });
}
