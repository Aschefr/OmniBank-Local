//! Ordre d'une mise à jour : télécharger le paquet et vérifier sa signature d'abord,
//! n'arrêter le moteur qu'ensuite, juste avant l'installation. Si l'installation échoue,
//! le moteur est relancé : l'appli ne reste jamais sans moteur après un échec.
//! (Jusqu'à la 1.21.1, le moteur était arrêté avant la vérification de la signature
//! et restait arrêté quand elle échouait.)

use std::future::Future;

#[derive(Debug, PartialEq)]
pub enum UpdateFailure {
    /// Téléchargement ou signature refusés : le moteur n'a pas été touché.
    Download(String),
    /// Paquet vérifié mais installation impossible : le moteur a été relancé.
    Install(String),
}

impl std::fmt::Display for UpdateFailure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            UpdateFailure::Download(e) | UpdateFailure::Install(e) => f.write_str(e),
        }
    }
}

/// `download` doit rendre le paquet déjà vérifié (signature comprise).
/// `install` ne revient qu'en cas d'échec : sur Windows, une installation lancée quitte l'appli.
pub async fn run_update<D, F, S, I, R>(
    download: D,
    stop_engine: S,
    install: I,
    restart_engine: R,
) -> Result<(), UpdateFailure>
where
    D: FnOnce() -> F,
    F: Future<Output = Result<Vec<u8>, String>>,
    S: FnOnce(),
    I: FnOnce(Vec<u8>) -> Result<(), String>,
    R: FnOnce(),
{
    let bytes = download().await.map_err(UpdateFailure::Download)?;
    stop_engine();
    if let Err(e) = install(bytes) {
        restart_engine();
        return Err(UpdateFailure::Install(e));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    fn run(
        download: Result<Vec<u8>, String>,
        install: Result<(), String>,
    ) -> (Result<(), UpdateFailure>, Vec<&'static str>) {
        let steps = RefCell::new(Vec::new());
        let result = tauri::async_runtime::block_on(run_update(
            || {
                steps.borrow_mut().push("download");
                async { download }
            },
            || steps.borrow_mut().push("stop_engine"),
            |_bytes| {
                steps.borrow_mut().push("install");
                install
            },
            || steps.borrow_mut().push("restart_engine"),
        ));
        (result, steps.into_inner())
    }

    #[test]
    fn bad_signature_leaves_the_engine_running() {
        let (result, steps) = run(
            Err("The signature was created with a different key than the one provided".into()),
            Ok(()),
        );
        assert!(matches!(result, Err(UpdateFailure::Download(_))));
        assert_eq!(steps, ["download"]);
    }

    #[test]
    fn failed_install_restarts_the_engine() {
        let (result, steps) = run(Ok(vec![1, 2, 3]), Err("corrupt package".into()));
        assert_eq!(result, Err(UpdateFailure::Install("corrupt package".into())));
        assert_eq!(steps, ["download", "stop_engine", "install", "restart_engine"]);
    }

    #[test]
    fn engine_stops_only_after_the_package_is_verified() {
        let (result, steps) = run(Ok(vec![1, 2, 3]), Ok(()));
        assert_eq!(result, Ok(()));
        assert_eq!(steps, ["download", "stop_engine", "install"]);
    }
}
