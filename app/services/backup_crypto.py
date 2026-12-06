"""
app/services/backup_crypto.py — Chiffrement des profils protégés par PIN dans les sauvegardes globales.

Chaque profil protégé possède une paire de clés X25519 :
- la clé publique (en clair) permet à n'importe qui de CHIFFRER le profil dans une sauvegarde,
  sans connaître le PIN (sauvegarde possible même profil verrouillé) ;
- la clé privée n'est stockée que chiffrée (« emballée ») :
    * slot "pin"      : par le PIN — reste uniquement sur le serveur (un PIN court serait
                        cassable hors-ligne s'il voyageait dans l'archive) ;
    * slot "recovery" : par le code de récupération — inclus dans les archives, il permet
                        de restaurer sur une autre machine.

Clés hybrides (format 2) : la paire X25519 est doublée d'une paire ML-KEM-768 (post-quantique). La clé
de chiffrement d'un profil dérive des deux secrets partagés : une archive copiée aujourd'hui reste
illisible même si X25519 tombe un jour face à un ordinateur quantique. La clé privée emballée vaut alors
X25519 (32 octets) + graine ML-KEM (64 octets). Une clé de format 1 (X25519 seule) devient hybride dès que
tous ses emballages sont refaits (nouveau PIN, nouveau code de récupération) ; les archives déjà écrites
restent lisibles, la partie X25519 ne change pas.

Format d'un profil chiffré (fichier .omnienc) :
    MAGIC | len(header) (4 octets BE) | header JSON | ciphertext AES-256-GCM
"""
import base64
import json
import os
import struct
import uuid
from datetime import datetime
from typing import Optional

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric.mlkem import MLKEM768PrivateKey, MLKEM768PublicKey
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

MAGIC = b"OMNIENC1"
_KDF_ITERATIONS = 200_000
_HKDF_INFO = b"omnibank-backup-v1"
_HKDF_INFO_HYBRID = b"omnibank-backup-v2-x25519-mlkem768"
_X25519_LEN = 32
_MLKEM_SEED_LEN = 64


class DecryptionError(Exception):
    pass


def _b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def _unb64(text: str) -> bytes:
    return base64.b64decode(text.encode("ascii"))


def normalize_secret(secret: str, kind: str) -> str:
    """Les codes de récupération sont insensibles à la casse et aux séparateurs."""
    if kind == "recovery":
        return "".join(c for c in (secret or "").upper() if c.isalnum())
    return (secret or "").strip()


def _derive_wrap_key(secret: str, salt: bytes) -> bytes:
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=_KDF_ITERATIONS)
    return kdf.derive(secret.encode("utf-8"))


def _wrap(private_raw: bytes, secret: str) -> dict:
    salt, nonce = os.urandom(16), os.urandom(12)
    ct = AESGCM(_derive_wrap_key(secret, salt)).encrypt(nonce, private_raw, None)
    return {"salt": _b64(salt), "nonce": _b64(nonce), "ct": _b64(ct)}


def _unwrap(slot: dict, secret: str) -> Optional[bytes]:
    try:
        key = _derive_wrap_key(secret, _unb64(slot["salt"]))
        return AESGCM(key).decrypt(_unb64(slot["nonce"]), _unb64(slot["ct"]), None)
    except Exception:
        return None


def _private_raw(private_key: X25519PrivateKey) -> bytes:
    return private_key.private_bytes(
        serialization.Encoding.Raw, serialization.PrivateFormat.Raw, serialization.NoEncryption()
    )


def _public_raw(public_key: X25519PublicKey) -> bytes:
    return public_key.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)


def _add_mlkem(entry: dict, private_raw: bytes) -> bytes:
    """Ajoute la paire ML-KEM-768 à une clé et retourne la clé privée complète à emballer."""
    mlkem = MLKEM768PrivateKey.generate()
    entry["mlkem_public_key"] = _b64(mlkem.public_key().public_bytes_raw())
    return private_raw[:_X25519_LEN] + mlkem.private_bytes_raw()


def is_hybrid(entry: dict) -> bool:
    return bool(entry.get("mlkem_public_key"))


# ── Gestion des clés d'un profil ─────────────────────────────────────

def new_key_entry(pin: str, recovery_code: Optional[str]) -> dict:
    private_key = X25519PrivateKey.generate()
    entry = {
        "id": uuid.uuid4().hex,
        "public_key": _b64(_public_raw(private_key.public_key())),
        "created_at": datetime.now().isoformat(),
        "pin": None,
        "recovery": None,
    }
    raw = _add_mlkem(entry, _private_raw(private_key))
    entry["pin"] = _wrap(raw, normalize_secret(pin, "pin"))
    if recovery_code:
        entry["recovery"] = _wrap(raw, normalize_secret(recovery_code, "recovery"))
    return entry


def unwrap_entry(entry: dict, secret: str) -> Optional[bytes]:
    """Retourne la clé privée brute si le secret (PIN ou code de récupération) l'ouvre."""
    for kind in ("pin", "recovery"):
        slot = entry.get(kind)
        if slot:
            raw = _unwrap(slot, normalize_secret(secret, kind))
            if raw:
                return raw
    return None


def rewrap_entry(entry: dict, private_raw: bytes, pin: Optional[str] = None, recovery_code: Optional[str] = None):
    """Ré-emballe la clé privée avec un nouveau PIN et/ou un nouveau code de récupération.

    Une clé de format 1 devient hybride quand tous ses emballages sont refaits : un emballage resté
    ancien ne rendrait que la partie X25519, et les sauvegardes hybrides seraient illisibles par lui."""
    all_rewrapped = pin is not None and (recovery_code is not None or not entry.get("recovery"))
    if not is_hybrid(entry) and all_rewrapped:
        private_raw = _add_mlkem(entry, private_raw)
    if pin is not None:
        entry["pin"] = _wrap(private_raw, normalize_secret(pin, "pin"))
    if recovery_code is not None:
        entry["recovery"] = _wrap(private_raw, normalize_secret(recovery_code, "recovery"))


def entry_for_archive(entry: dict) -> dict:
    """Copie sans le slot PIN (cassable hors-ligne) pour inclusion dans une archive."""
    clean = dict(entry)
    clean["pin"] = None
    return clean


# ── Chiffrement / déchiffrement d'un profil ──────────────────────────

def _hybrid_key(mlkem_shared: bytes, x25519_shared: bytes, ephemeral_public: bytes, recipient_public: bytes) -> bytes:
    """Clé AES issue des deux secrets partagés ; les clés publiques X25519 lient le résultat à cet échange."""
    material = mlkem_shared + x25519_shared + ephemeral_public + recipient_public
    return HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=_HKDF_INFO_HYBRID).derive(material)


def encrypt_for(entry: dict, plaintext: bytes, profile_id: str) -> bytes:
    recipient_raw = _unb64(entry["public_key"])
    ephemeral = X25519PrivateKey.generate()
    ephemeral_raw = _public_raw(ephemeral.public_key())
    shared = ephemeral.exchange(X25519PublicKey.from_public_bytes(recipient_raw))
    nonce = os.urandom(12)
    header = {
        "version": 1,
        "profile_id": profile_id,
        "key_id": entry["id"],
        "ephemeral_public_key": _b64(ephemeral_raw),
        "nonce": _b64(nonce),
    }
    if is_hybrid(entry):
        mlkem_shared, mlkem_ct = MLKEM768PublicKey.from_public_bytes(_unb64(entry["mlkem_public_key"])).encapsulate()
        key = _hybrid_key(mlkem_shared, shared, ephemeral_raw, recipient_raw)
        header["version"] = 2
        header["mlkem_ciphertext"] = _b64(mlkem_ct)
    else:
        key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=_HKDF_INFO).derive(shared)
    header_bytes = json.dumps(header).encode("utf-8")
    ct = AESGCM(key).encrypt(nonce, plaintext, header_bytes)
    return MAGIC + struct.pack(">I", len(header_bytes)) + header_bytes + ct


def read_header(blob: bytes) -> dict:
    if not blob.startswith(MAGIC):
        raise DecryptionError("Fichier chiffré invalide.")
    (length,) = struct.unpack(">I", blob[len(MAGIC):len(MAGIC) + 4])
    start = len(MAGIC) + 4
    return json.loads(blob[start:start + length].decode("utf-8"))


def can_decrypt(header: dict, private_raw: bytes) -> bool:
    """Une clé de format 1 (X25519 seule) ne peut pas ouvrir un profil chiffré en hybride."""
    if header.get("version") == 2:
        return len(private_raw) == _X25519_LEN + _MLKEM_SEED_LEN
    return len(private_raw) >= _X25519_LEN


def decrypt_with(blob: bytes, private_raw: bytes) -> bytes:
    header = read_header(blob)
    (length,) = struct.unpack(">I", blob[len(MAGIC):len(MAGIC) + 4])
    start = len(MAGIC) + 4
    header_bytes = blob[start:start + length]
    if header.get("version") not in (1, 2):
        raise DecryptionError("Format de sauvegarde chiffrée inconnu : une version plus récente de Sesterix est nécessaire.")
    if not can_decrypt(header, private_raw):
        raise DecryptionError("Déchiffrement impossible.")
    private_key = X25519PrivateKey.from_private_bytes(private_raw[:_X25519_LEN])
    ephemeral_raw = _unb64(header["ephemeral_public_key"])
    shared = private_key.exchange(X25519PublicKey.from_public_bytes(ephemeral_raw))
    if header["version"] == 2:
        try:
            mlkem = MLKEM768PrivateKey.from_seed_bytes(private_raw[_X25519_LEN:])
            mlkem_shared = mlkem.decapsulate(_unb64(header["mlkem_ciphertext"]))
        except Exception as e:
            raise DecryptionError("Déchiffrement impossible.") from e
        key = _hybrid_key(mlkem_shared, shared, ephemeral_raw, _public_raw(private_key.public_key()))
    else:
        key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=_HKDF_INFO).derive(shared)
    try:
        return AESGCM(key).decrypt(_unb64(header["nonce"]), blob[start + length:], header_bytes)
    except Exception as e:
        raise DecryptionError("Déchiffrement impossible.") from e
