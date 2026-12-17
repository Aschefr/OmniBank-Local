//! Icône Sesterix près de l'horloge : fermer la fenêtre garde Sesterix ouvert (synchro bancaire, Auto-Pilote),
//! seul « Quitter » l'arrête. Démarrage avec Windows (réglage, éteint par défaut) directement dans cette icône.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;

/// Argument ajouté au lancement par le démarrage avec Windows : pas de fenêtre, seulement l'icône.
pub const START_HIDDEN_ARG: &str = "--minimized";

/// Une mise à jour trouvée pendant que la fenêtre était cachée : elle se propose à la prochaine ouverture.
pub static UPDATE_WAITING: AtomicBool = AtomicBool::new(false);
static UPDATE_CHECKING: AtomicBool = AtomicBool::new(false);
const UPDATE_EVERY: Duration = Duration::from_secs(24 * 3600);

pub struct TrayTexts {
    open: MenuItem<Wry>,
    quit: MenuItem<Wry>,
    english: Mutex<bool>,
}

struct Texts {
    open: &'static str,
    quit: &'static str,
    hidden_title: &'static str,
    hidden_body: &'static str,
    update_title: &'static str,
    update_body: &'static str,
}

const FR: Texts = Texts {
    open: "Ouvrir Sesterix",
    quit: "Quitter Sesterix",
    hidden_title: "Sesterix reste ouvert",
    hidden_body: "La synchro bancaire et l'Auto-Pilote continuent. Pour arrêter Sesterix : clic droit sur son icône près de l'horloge, puis « Quitter Sesterix ».",
    update_title: "Mise à jour de Sesterix disponible",
    update_body: "Version {}. L'installation se propose à l'ouverture de la fenêtre Sesterix.",
};

const EN: Texts = Texts {
    open: "Open Sesterix",
    quit: "Quit Sesterix",
    hidden_title: "Sesterix is still running",
    hidden_body: "Bank sync and Auto-Pilot keep running. To stop Sesterix, right-click its icon near the clock, then « Quit Sesterix ».",
    update_title: "Sesterix update available",
    update_body: "Version {}. Installation is offered when the Sesterix window opens.",
};

fn texts(app: &AppHandle) -> &'static Texts {
    let english = app.try_state::<TrayTexts>()
        .and_then(|t| t.english.lock().ok().map(|e| *e))
        .unwrap_or(false);
    if english { &EN } else { &FR }
}

pub fn build(app: &tauri::App) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "open", FR.open, true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", FR.quit, true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&open_item, &separator, &quit_item])?;

    let mut tray = TrayIconBuilder::with_id("sesterix")
        .tooltip("Sesterix")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_main(app),
            "quit" => quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;

    app.manage(TrayTexts { open: open_item, quit: quit_item, english: Mutex::new(false) });
    Ok(())
}

/// Remet la fenêtre au premier plan (icône, menu, deuxième lancement de l'appli).
pub fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
    if UPDATE_WAITING.swap(false, Ordering::SeqCst) {
        spawn_update_check(app);
    }
}

/// Fermer la fenêtre la cache seulement. La première fois, une notification explique où Sesterix est passé.
pub fn hide_main(window: &tauri::Window) {
    let _ = window.hide();
    let app = window.app_handle();
    let Some(flag) = hint_flag_path(app) else { return };
    if flag.exists() {
        return;
    }
    let t = texts(app);
    let _ = app.notification().builder().title(t.hidden_title).body(t.hidden_body).show();
    if let Some(dir) = flag.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let _ = std::fs::write(&flag, b"1");
}

fn hint_flag_path(app: &AppHandle) -> Option<PathBuf> {
    // Une installation d'avant le changement d'identifiant a déjà vu l'astuce : ne pas la remontrer.
    crate::app_dirs::legacy_roaming_file("tray-hint-shown")
        .or_else(|| app.path().app_data_dir().ok().map(|dir| dir.join("tray-hint-shown")))
}

/// Seule vraie sortie : on laisse d'abord finir une synchro bancaire en cours d'écriture.
pub fn quit(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        crate::wait_for_bank_sync_commit();
        app.exit(0);
    });
}

pub fn window_visible(app: &AppHandle) -> bool {
    app.get_webview_window("main")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false)
}

/// Mise à jour trouvée fenêtre cachée : une notification, une seule fois, puis la question à la prochaine ouverture.
pub fn announce_hidden_update(app: &AppHandle, version: &str) {
    if UPDATE_WAITING.swap(true, Ordering::SeqCst) {
        return;
    }
    let t = texts(app);
    let _ = app.notification().builder()
        .title(t.update_title)
        .body(t.update_body.replace("{}", version))
        .show();
}

pub fn spawn_update_check(app: &AppHandle) {
    if UPDATE_CHECKING.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        tauri::async_runtime::block_on(crate::check_for_updates(app));
        UPDATE_CHECKING.store(false, Ordering::SeqCst);
    });
}

/// Une appli qui reste des semaines près de l'horloge doit quand même voir les mises à jour.
pub fn start_daily_update_checks(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(UPDATE_EVERY);
        spawn_update_check(&app);
    });
}

#[tauri::command]
pub fn set_ui_language(app: AppHandle, lang: String) {
    let Some(state) = app.try_state::<TrayTexts>() else { return };
    let english = lang == "en";
    if let Ok(mut current) = state.english.lock() {
        *current = english;
    }
    let t = if english { &EN } else { &FR };
    let _ = state.open.set_text(t.open);
    let _ = state.quit.set_text(t.quit);
}

/// Après la mise à jour qui renomme le programme (omnibank.exe → Sesterix.exe), l'entrée « démarrer avec
/// Windows » pointe encore vers l'ancien fichier, supprimé : on la réécrit vers le programme actuel.
pub fn refresh_autostart(app: &AppHandle) {
    let launcher = app.autolaunch();
    if launcher.is_enabled().unwrap_or(false) {
        let _ = launcher.enable();
    }
}

#[tauri::command]
pub fn autostart_status(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
pub fn autostart_set(app: AppHandle, enabled: bool) -> Result<bool, String> {
    let launcher = app.autolaunch();
    let result = if enabled { launcher.enable() } else { launcher.disable() };
    result.map_err(|e| e.to_string())?;
    launcher.is_enabled().map_err(|e| e.to_string())
}
