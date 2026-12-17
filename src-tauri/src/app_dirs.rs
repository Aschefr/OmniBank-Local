//! Noms sur le disque : Sesterix pour toute nouvelle installation, anciens noms gardés pour celles venues d'OmniBank.
//!
//! Même règle que le moteur (app/app_paths.py) : si le dossier `OmniBank` existe déjà, on continue avec lui,
//! sinon on utilise `Sesterix`. Les deux doivent rester d'accord, sinon les journaux et Windows Hello
//! partiraient dans un autre dossier que les données.

use std::path::{Path, PathBuf};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

/// Moteur actuel, et son ancien nom (une mise à jour peut laisser l'ancien tourner).
pub const ENGINE_DIR: &str = "sesterix-moteur";
pub const ENGINE_EXE: &str = "sesterix-moteur.exe";
const LEGACY_ENGINE_EXE: &str = "omnibank-api.exe";

/// Identifiant de l'appli avant le changement de nom : Windows y range la mémoire de l'écran.
const LEGACY_IDENTIFIER: &str = "com.amifystudio.omnibank";

fn env_dir(name: &str) -> PathBuf {
    std::env::var(name).map(PathBuf::from).unwrap_or_else(|_| PathBuf::from("."))
}

pub fn app_dir(parent: &Path) -> PathBuf {
    let legacy = parent.join("OmniBank");
    if legacy.is_dir() {
        legacy
    } else {
        parent.join("Sesterix")
    }
}

/// `%APPDATA%\Sesterix` (ou `%APPDATA%\OmniBank` pour une installation d'avant) : journaux, Windows Hello.
pub fn roaming_app_dir() -> PathBuf {
    app_dir(&env_dir("APPDATA"))
}

/// Mémoire de l'écran d'une installation d'avant (`%LOCALAPPDATA%\com.amifystudio.omnibank`) : session du coffre,
/// réglages d'affichage, synchronisations en attente de revue. Gardée là pour ne rien perdre ; une installation
/// neuve n'en a pas et prend le dossier du nouvel identifiant.
pub fn legacy_webview_dir() -> Option<PathBuf> {
    let dir = env_dir("LOCALAPPDATA").join(LEGACY_IDENTIFIER);
    dir.is_dir().then_some(dir)
}

/// Fichier de l'appli rangé sous l'ancien identifiant dans `%APPDATA%`, s'il existe.
pub fn legacy_roaming_file(name: &str) -> Option<PathBuf> {
    let path = env_dir("APPDATA").join(LEGACY_IDENTIFIER).join(name);
    path.exists().then_some(path)
}

/// Arrête tout moteur resté ouvert, sous son nom actuel comme sous l'ancien.
pub fn kill_engines() {
    for exe in [ENGINE_EXE, LEGACY_ENGINE_EXE] {
        let _ = std::process::Command::new("taskkill")
            .args(["/F", "/IM", exe])
            .creation_flags(0x08000000) // CREATE_NO_WINDOW
            .output();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn new_install_gets_sesterix_and_old_one_keeps_omnibank() {
        let base = std::env::temp_dir().join(format!("sesterix-app-dirs-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).unwrap();
        assert_eq!(app_dir(&base), base.join("Sesterix"));
        std::fs::create_dir_all(base.join("Sesterix")).unwrap();
        std::fs::create_dir_all(base.join("OmniBank")).unwrap();
        assert_eq!(app_dir(&base), base.join("OmniBank"));
        let _ = std::fs::remove_dir_all(&base);
    }
}
