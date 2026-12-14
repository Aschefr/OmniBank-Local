//! Déverrouillage du coffre bancaire avec Windows Hello (empreinte, visage ou code PIN Windows).
//!
//! Le mot de passe maître n'est jamais écrit en clair. À l'activation :
//!   1. Windows Hello crée une clé propre au profil, gardée par le module de sécurité du PC (TPM) ;
//!   2. cette clé signe un défi aléatoire (la signature RSA est toujours la même pour un même défi) ;
//!   3. le mot de passe est chiffré par DPAPI (compte Windows courant) avec cette signature comme
//!      secret complémentaire, puis rangé dans %APPDATA%\OmniBank\windows-hello\<profil>.bin.
//! Pour le relire, il faut donc à la fois la session Windows ET un passage réussi par Windows Hello :
//! un programme qui lit le fichier sans que la personne valide la fenêtre Windows Hello n'obtient rien.

use serde::Serialize;
use std::path::PathBuf;

const FILE_VERSION: u8 = 1;
const CHALLENGE_LEN: usize = 32;

#[derive(Serialize)]
pub struct HelloStatus {
    supported: bool,
    enabled: bool,
}

/// Nom de fichier sûr pour un identifiant de profil (lettres, chiffres, tiret et soulignement seulement).
fn safe_profile(profile_id: &str) -> String {
    let cleaned: String = profile_id
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .take(64)
        .collect();
    if cleaned.is_empty() { "default".into() } else { cleaned }
}

fn key_name(profile_id: &str) -> String {
    format!("Sesterix-coffre-{}", safe_profile(profile_id))
}

fn secret_dir() -> PathBuf {
    let base = std::env::var("APPDATA").map(PathBuf::from).unwrap_or_else(|_| PathBuf::from("."));
    base.join("OmniBank").join("windows-hello")
}

fn secret_path(profile_id: &str) -> PathBuf {
    secret_dir().join(format!("{}.bin", safe_profile(profile_id)))
}

/// Fichier : 1 octet de version, le défi, puis le bloc DPAPI.
fn pack(challenge: &[u8], sealed: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(1 + challenge.len() + sealed.len());
    out.push(FILE_VERSION);
    out.extend_from_slice(challenge);
    out.extend_from_slice(sealed);
    out
}

fn unpack(raw: &[u8]) -> Option<(&[u8], &[u8])> {
    if raw.len() <= 1 + CHALLENGE_LEN || raw[0] != FILE_VERSION {
        return None;
    }
    Some((&raw[1..1 + CHALLENGE_LEN], &raw[1 + CHALLENGE_LEN..]))
}

/// Codes d'erreur lus par l'interface : unsupported, cancelled, missing, failed.
type HelloResult<T> = Result<T, String>;

#[cfg(target_os = "windows")]
mod platform {
    use super::*;
    use windows::core::{Array, HSTRING, PCWSTR};
    use windows::Security::Credentials::{
        KeyCredential, KeyCredentialCreationOption, KeyCredentialManager, KeyCredentialStatus,
    };
    use windows::Security::Cryptography::CryptographicBuffer;
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, SetForegroundWindow};

    fn status_error(status: KeyCredentialStatus) -> String {
        if status == KeyCredentialStatus::UserCanceled || status == KeyCredentialStatus::UserPrefersPassword {
            "cancelled".into()
        } else if status == KeyCredentialStatus::NotFound {
            "missing".into()
        } else {
            eprintln!("[WindowsHello] Statut Windows Hello inattendu : {:?}", status.0);
            "failed".into()
        }
    }

    fn failed(context: &str, err: windows::core::Error) -> String {
        eprintln!("[WindowsHello] {} : {}", context, err);
        "failed".into()
    }

    /// Une application de bureau ne peut pas rattacher la fenêtre Windows Hello à la sienne :
    /// Windows l'ouvre parfois derrière. On la ramène au premier plan dès qu'elle apparaît.
    fn bring_prompt_to_front() {
        std::thread::spawn(|| {
            let class = HSTRING::from("Credential Dialog Xaml Host");
            for _ in 0..40 {
                std::thread::sleep(std::time::Duration::from_millis(100));
                if let Ok(hwnd) = unsafe { FindWindowW(&class, PCWSTR::null()) } {
                    if !hwnd.is_invalid() {
                        let _ = unsafe { SetForegroundWindow(hwnd) };
                        return;
                    }
                }
            }
        });
    }

    fn sign(credential: &KeyCredential, challenge: &[u8]) -> HelloResult<Vec<u8>> {
        let buffer = CryptographicBuffer::CreateFromByteArray(challenge).map_err(|e| failed("Défi", e))?;
        bring_prompt_to_front();
        let result = credential
            .RequestSignAsync(&buffer)
            .and_then(|op| op.get())
            .map_err(|e| failed("Signature", e))?;
        let status = result.Status().map_err(|e| failed("Signature", e))?;
        if status != KeyCredentialStatus::Success {
            return Err(status_error(status));
        }
        let signed = result.Result().map_err(|e| failed("Signature", e))?;
        let mut bytes = Array::<u8>::new();
        CryptographicBuffer::CopyToByteArray(&signed, &mut bytes).map_err(|e| failed("Signature", e))?;
        Ok(bytes.to_vec())
    }

    fn blob(data: &[u8]) -> CRYPT_INTEGER_BLOB {
        CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as *mut u8 }
    }

    fn take_blob(out: CRYPT_INTEGER_BLOB) -> Vec<u8> {
        let bytes = unsafe { std::slice::from_raw_parts(out.pbData, out.cbData as usize) }.to_vec();
        unsafe { LocalFree(Some(HLOCAL(out.pbData as _))) };
        bytes
    }

    fn seal(secret: &[u8], entropy: &[u8]) -> HelloResult<Vec<u8>> {
        let mut out = CRYPT_INTEGER_BLOB::default();
        let (input, extra) = (blob(secret), blob(entropy));
        unsafe { CryptProtectData(&input, PCWSTR::null(), Some(&extra), None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut out) }
            .map_err(|e| failed("Chiffrement DPAPI", e))?;
        Ok(take_blob(out))
    }

    fn open(sealed: &[u8], entropy: &[u8]) -> HelloResult<Vec<u8>> {
        let mut out = CRYPT_INTEGER_BLOB::default();
        let (input, extra) = (blob(sealed), blob(entropy));
        unsafe { CryptUnprotectData(&input, None, Some(&extra), None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut out) }
            // La clé Windows Hello a changé (code PIN réinitialisé…) : le secret n'est plus lisible.
            .map_err(|e| { eprintln!("[WindowsHello] Déchiffrement DPAPI impossible : {}", e); "missing".to_string() })?;
        Ok(take_blob(out))
    }

    pub fn supported() -> bool {
        KeyCredentialManager::IsSupportedAsync().and_then(|op| op.get()).unwrap_or(false)
    }

    pub fn enable(profile_id: &str, password: &str) -> HelloResult<()> {
        if !supported() {
            return Err("unsupported".into());
        }
        bring_prompt_to_front();
        let created = KeyCredentialManager::RequestCreateAsync(&HSTRING::from(key_name(profile_id)), KeyCredentialCreationOption::ReplaceExisting)
            .and_then(|op| op.get())
            .map_err(|e| failed("Création de la clé", e))?;
        let status = created.Status().map_err(|e| failed("Création de la clé", e))?;
        if status != KeyCredentialStatus::Success {
            return Err(status_error(status));
        }
        let credential = created.Credential().map_err(|e| failed("Création de la clé", e))?;
        let challenge_buf = CryptographicBuffer::GenerateRandom(CHALLENGE_LEN as u32).map_err(|e| failed("Défi", e))?;
        let mut challenge = Array::<u8>::new();
        CryptographicBuffer::CopyToByteArray(&challenge_buf, &mut challenge).map_err(|e| failed("Défi", e))?;
        let signature = sign(&credential, &challenge)?;
        let sealed = seal(password.as_bytes(), &signature)?;
        std::fs::create_dir_all(secret_dir()).map_err(|e| { eprintln!("[WindowsHello] Dossier : {}", e); "failed".to_string() })?;
        std::fs::write(secret_path(profile_id), pack(&challenge, &sealed))
            .map_err(|e| { eprintln!("[WindowsHello] Écriture : {}", e); "failed".to_string() })?;
        eprintln!("[WindowsHello] Activé pour le profil '{}'", safe_profile(profile_id));
        Ok(())
    }

    pub fn unlock(profile_id: &str) -> HelloResult<String> {
        let raw = std::fs::read(secret_path(profile_id)).map_err(|_| "missing".to_string())?;
        let (challenge, sealed) = unpack(&raw).ok_or_else(|| "missing".to_string())?;
        let opened = KeyCredentialManager::OpenAsync(&HSTRING::from(key_name(profile_id)))
            .and_then(|op| op.get())
            .map_err(|e| failed("Ouverture de la clé", e))?;
        let status = opened.Status().map_err(|e| failed("Ouverture de la clé", e))?;
        if status != KeyCredentialStatus::Success {
            return Err(status_error(status));
        }
        let credential = opened.Credential().map_err(|e| failed("Ouverture de la clé", e))?;
        let signature = sign(&credential, challenge)?;
        let secret = open(sealed, &signature)?;
        String::from_utf8(secret).map_err(|_| "missing".to_string())
    }

    pub fn forget_key(profile_id: &str) {
        let _ = KeyCredentialManager::DeleteAsync(&HSTRING::from(key_name(profile_id))).and_then(|op| op.get());
    }
}

#[cfg(not(target_os = "windows"))]
mod platform {
    use super::HelloResult;
    pub fn supported() -> bool { false }
    pub fn enable(_: &str, _: &str) -> HelloResult<()> { Err("unsupported".into()) }
    pub fn unlock(_: &str) -> HelloResult<String> { Err("unsupported".into()) }
    pub fn forget_key(_: &str) {}
}

/// Windows Hello attend la réponse de la personne : on bloque un fil de travail, jamais la fenêtre.
async fn blocking<T: Send + 'static>(work: impl FnOnce() -> HelloResult<T> + Send + 'static) -> HelloResult<T> {
    tauri::async_runtime::spawn_blocking(work).await.unwrap_or_else(|_| Err("failed".into()))
}

#[tauri::command]
pub async fn hello_status(profile_id: String) -> HelloResult<HelloStatus> {
    blocking(move || {
        let supported = platform::supported();
        Ok(HelloStatus { supported, enabled: supported && secret_path(&profile_id).is_file() })
    }).await
}

#[tauri::command]
pub async fn hello_enable(profile_id: String, password: String) -> HelloResult<()> {
    blocking(move || platform::enable(&profile_id, &password)).await
}

#[tauri::command]
pub async fn hello_unlock(profile_id: String) -> HelloResult<String> {
    blocking(move || platform::unlock(&profile_id)).await
}

#[tauri::command]
pub async fn hello_disable(profile_id: String) -> HelloResult<()> {
    blocking(move || {
        platform::forget_key(&profile_id);
        let path = secret_path(&profile_id);
        if path.exists() {
            std::fs::remove_file(&path).map_err(|e| { eprintln!("[WindowsHello] Suppression : {}", e); "failed".to_string() })?;
        }
        eprintln!("[WindowsHello] Retiré pour le profil '{}'", safe_profile(&profile_id));
        Ok(())
    }).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn profile_ids_become_safe_file_names() {
        assert_eq!(safe_profile("default"), "default");
        assert_eq!(safe_profile("p_3f2a-01"), "p_3f2a-01");
        assert_eq!(safe_profile("../../evil"), "______evil");
        assert_eq!(safe_profile(""), "default");
        assert_eq!(key_name("famille"), "Sesterix-coffre-famille");
    }

    #[test]
    fn packed_file_round_trips_and_rejects_garbage() {
        let challenge = [7u8; CHALLENGE_LEN];
        let packed = pack(&challenge, b"sealed-bytes");
        let (c, s) = unpack(&packed).unwrap();
        assert_eq!(c, &challenge);
        assert_eq!(s, b"sealed-bytes");
        assert!(unpack(&packed[..CHALLENGE_LEN]).is_none());
        let mut wrong_version = packed.clone();
        wrong_version[0] = 9;
        assert!(unpack(&wrong_version).is_none());
    }
}
