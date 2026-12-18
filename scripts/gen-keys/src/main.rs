use minisign::{KeyPair as KP, PublicKeyBox, SecretKeyBox, SignatureBox};
use std::{env, fs, path::Path, time::{SystemTime, UNIX_EPOCH}};

/// Mot de passe de la clé : jamais en argument (il finirait dans l'historique du terminal).
/// Absent = chaîne vide, ce qui ne sert plus qu'à l'ancienne clé (2026-05), exposée dans l'historique git.
const PASSWORD_ENV: &str = "SESTERIX_UPDATER_KEY_PASSWORD";

fn key_password() -> String {
    env::var(PASSWORD_ENV).unwrap_or_default()
}

fn main() {
    let args: Vec<String> = env::args().collect();
    
    if args.len() < 2 {
        println!("Usage:");
        println!("  gen-tauri-keys generate <out_dir>               - New keypair, password from {}", PASSWORD_ENV);
        println!("  gen-tauri-keys sign <file> <sk>                 - Sign file (password from {}, empty if unset)", PASSWORD_ENV);
        println!("  gen-tauri-keys verify <file> <sig> <pubkey_box> - Check a signature against a public key file");
        return;
    }
    
    match args[1].as_str() {
        "generate" => {
            if args.len() < 3 {
                println!("Usage: gen-tauri-keys generate <out_dir>  (outside any git repository)");
                return;
            }
            generate_keys(&args[2]);
        }
        "sign" => {
            if args.len() < 4 {
                println!("Usage: gen-tauri-keys sign <file_to_sign> <secret_key_file>");
                return;
            }
            sign_file(&args[2], &args[3]);
        }
        "verify" => {
            if args.len() < 5 {
                println!("Usage: gen-tauri-keys verify <file> <sig_file> <pubkey_box_file>");
                return;
            }
            verify_file(&args[2], &args[3], &args[4]);
        }
        _ => println!("Unknown command: {}", args[1]),
    }
}

fn generate_keys(out_dir: &str) {
    let password = key_password();
    if password.chars().count() < 20 {
        eprintln!("ERROR: set {} to a password of at least 20 characters.", PASSWORD_ENV);
        std::process::exit(1);
    }
    let dir = Path::new(out_dir);
    let sk_path = dir.join("updater.key");
    if sk_path.exists() {
        eprintln!("ERROR: {} already exists, refusing to overwrite it.", sk_path.display());
        std::process::exit(1);
    }
    fs::create_dir_all(dir).unwrap();
    let kp = KP::generate_encrypted_keypair(Some(password)).unwrap();

    let sk_box_str = kp.sk.to_box(None).unwrap().to_string();
    let pk_box_str = kp.pk.to_box().unwrap().to_string();
    let encoded_pk = b64_encode(pk_box_str.as_bytes());

    fs::write(&sk_path, &sk_box_str).unwrap();
    fs::write(dir.join("updater.pub"), &pk_box_str).unwrap();
    fs::write(dir.join("updater.pub.b64"), &encoded_pk).unwrap();

    let pk_line = pk_box_str.lines().nth(1).unwrap_or("");

    println!("=== Keys generated in {} ===", dir.display());
    println!("Private key (encrypted): updater.key");
    println!("Public key:              updater.pub, updater.pub.b64");
    println!();
    println!("=== For tauri.conf.json updater.pubkey ===");
    println!("{}", encoded_pk);
    println!();
    println!("=== Raw pubkey line (NOT for tauri.conf.json) ===");
    println!("{}", pk_line);
}

fn sign_file(file_path: &str, sk_path: &str) {
    let sk_str = fs::read_to_string(sk_path).expect("Cannot read secret key file");
    let sk_box = SecretKeyBox::from_string(&sk_str).expect("Invalid secret key format");
    let sk = sk_box.into_secret_key(Some(key_password())).expect("Cannot decrypt secret key (wrong password?)");
    
    let data_reader = fs::File::open(file_path).expect("Cannot open file");
    let buf_reader = std::io::BufReader::new(data_reader);
    
    let file_name = std::path::Path::new(file_path)
        .file_name()
        .unwrap()
        .to_string_lossy();
    
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs();
    
    let trusted_comment = format!("timestamp:{}\tfile:{}", timestamp, file_name);
    
    let sig_box = minisign::sign(
        None,
        &sk,
        buf_reader,
        Some(trusted_comment.as_str()),
        Some("signature from tauri secret key"),
    ).expect("Signing failed");
    
    // Write .sig file (same as Tauri does)
    let sig_path = format!("{}.sig", file_path);
    let sig_str = sig_box.to_string();
    fs::write(&sig_path, &sig_str).unwrap();
    
    println!("Signature written to: {}", sig_path);
    println!();
    println!("=== Raw signature (for latest.json) ===");
    println!("{}", sig_str.trim());
    println!();
    // Tauri CLI base64-encodes the signature for display
    let encoded_sig = b64_encode(sig_str.as_bytes());
    println!("=== Base64 signature (as Tauri CLI displays) ===");
    println!("{}", encoded_sig);
}

fn verify_file(file_path: &str, sig_path: &str, pk_path: &str) {
    let pk_box = PublicKeyBox::from_string(&fs::read_to_string(pk_path).expect("Cannot read public key file"))
        .expect("Invalid public key format");
    let pk = pk_box.into_public_key().expect("Invalid public key");
    let sig_box = SignatureBox::from_string(&fs::read_to_string(sig_path).expect("Cannot read signature file"))
        .expect("Invalid signature format");
    let data = fs::File::open(file_path).expect("Cannot open file");
    match minisign::verify(&pk, &sig_box, std::io::BufReader::new(data), true, false, false) {
        Ok(()) => println!("=== Signature OK ==="),
        Err(e) => {
            eprintln!("ERROR: signature does not match this public key: {}", e);
            std::process::exit(1);
        }
    }
}

fn b64_encode(data: &[u8]) -> String {
    const CHARS: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut result = Vec::new();
    for chunk in data.chunks(3) {
        match chunk.len() {
            3 => {
                result.push(CHARS[(chunk[0] >> 2) as usize]);
                result.push(CHARS[((chunk[0] & 0x3) << 4 | chunk[1] >> 4) as usize]);
                result.push(CHARS[((chunk[1] & 0xf) << 2 | chunk[2] >> 6) as usize]);
                result.push(CHARS[(chunk[2] & 0x3f) as usize]);
            }
            2 => {
                result.push(CHARS[(chunk[0] >> 2) as usize]);
                result.push(CHARS[((chunk[0] & 0x3) << 4 | chunk[1] >> 4) as usize]);
                result.push(CHARS[((chunk[1] & 0xf) << 2) as usize]);
                result.push(b'=');
            }
            1 => {
                result.push(CHARS[(chunk[0] >> 2) as usize]);
                result.push(CHARS[((chunk[0] & 0x3) << 4) as usize]);
                result.push(b'=');
                result.push(b'=');
            }
            _ => {}
        }
    }
    String::from_utf8(result).unwrap()
}
