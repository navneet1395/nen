"""
Low-level primitives mirroring `packages/core-crypto` byte-for-byte:

- ML-KEM-768 (FIPS 203) via ``pqcrypto`` — raw key/ciphertext encoding,
  the same as the Rust ``ml-kem`` crate's ``as_bytes()``. Sizes match
  exactly (pk=1184, sk=2400, ct=1088, ss=32), so envelopes are
  cross-language interoperable with ``@withnen/seal``.
- ChaCha20-Poly1305 (12-byte nonce, 32-byte key, 16-byte tag appended to
  ciphertext) via ``cryptography`` — identical wire format to Rust's
  ``chacha20poly1305`` crate.
- HKDF-SHA256 (RFC 5869, empty salt) via ``cryptography`` — identical to
  Rust's ``hkdf`` crate used the same way (``Hkdf::new(None, ikm)``).

ML-DSA-65 (signing) is intentionally NOT cross-language interoperable yet:
the Rust core serializes signing keys as PKCS8/SPKI DER (via the ``ml-dsa``
crate), while ``pqcrypto`` uses the raw PQClean encoding. Signed envelopes
(``seal_signed``/``open_signed``, and ``seal_webhook``/``open_webhook`` which
build on them) work correctly within Python alone, but a JS-signed envelope
cannot currently be verified from Python or vice versa. See README.md.
"""

from __future__ import annotations

import base64
import os

from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.exceptions import InvalidTag

import pqcrypto.kem.ml_kem_768 as _kem
import pqcrypto.sign.ml_dsa_65 as _sig

NONCE_LEN = 12
KEY_LEN = 32


class NenCryptoError(Exception):
    """Raised on any primitive failure (bad lengths, tampered ciphertext, bad signature)."""


# --------------------------------------------------------------------------
# base64 (matches `nen_to_base64`/`nen_from_base64`: standard, padded)
# --------------------------------------------------------------------------


def to_b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def from_b64(s: str) -> bytes:
    return base64.b64decode(s)


# --------------------------------------------------------------------------
# ML-KEM-768
# --------------------------------------------------------------------------


def generate_seal_keypair() -> tuple[bytes, bytes]:
    """Returns ``(public_key, secret_key)``, raw FIPS 203 encoding."""
    public_key, secret_key = _kem.generate_keypair()
    return bytes(public_key), bytes(secret_key)


def encapsulate(public_key: bytes) -> tuple[bytes, bytes]:
    """Returns ``(ciphertext, shared_secret)``."""
    if len(public_key) != 1184:
        raise NenCryptoError("invalid ML-KEM-768 public key length")
    ciphertext, shared_secret = _kem.encrypt(public_key)
    return bytes(ciphertext), bytes(shared_secret)


def decapsulate(ciphertext: bytes, secret_key: bytes) -> bytes:
    if len(secret_key) != 2400:
        raise NenCryptoError("invalid ML-KEM-768 secret key length")
    if len(ciphertext) != 1088:
        raise NenCryptoError("invalid ML-KEM-768 ciphertext length")
    return bytes(_kem.decrypt(secret_key, ciphertext))


# --------------------------------------------------------------------------
# ChaCha20-Poly1305
# --------------------------------------------------------------------------


def generate_nonce() -> bytes:
    return os.urandom(NONCE_LEN)


def encrypt(key: bytes, nonce: bytes, plaintext: bytes) -> bytes:
    if len(key) != KEY_LEN:
        raise NenCryptoError("invalid key length: must be 32 bytes")
    if len(nonce) != NONCE_LEN:
        raise NenCryptoError("invalid nonce length: must be 12 bytes")
    return ChaCha20Poly1305(key).encrypt(nonce, plaintext, None)


def decrypt(key: bytes, nonce: bytes, ciphertext: bytes) -> bytes:
    if len(key) != KEY_LEN:
        raise NenCryptoError("invalid key length: must be 32 bytes")
    if len(nonce) != NONCE_LEN:
        raise NenCryptoError("invalid nonce length: must be 12 bytes")
    try:
        return ChaCha20Poly1305(key).decrypt(nonce, ciphertext, None)
    except InvalidTag as exc:
        raise NenCryptoError("decryption failed or data tampered") from exc


# --------------------------------------------------------------------------
# HKDF-SHA256 (RFC 5869, empty/None salt — matches `Hkdf::new(None, ikm)`)
# --------------------------------------------------------------------------


def hkdf(ikm: bytes, info: str, length: int) -> bytes:
    return HKDF(algorithm=SHA256(), length=length, salt=None, info=info.encode("utf-8")).derive(ikm)


# --------------------------------------------------------------------------
# ML-DSA-65 (Python-side self-consistent only — see module docstring)
# --------------------------------------------------------------------------


def generate_signing_keypair() -> tuple[bytes, bytes]:
    """Returns ``(public_key, secret_key)``, raw PQClean encoding (not DER)."""
    public_key, secret_key = _sig.generate_keypair()
    return bytes(public_key), bytes(secret_key)


def sign(secret_key: bytes, message: bytes) -> bytes:
    return bytes(_sig.sign(secret_key, message))


def verify_signature(public_key: bytes, message: bytes, signature: bytes) -> bool:
    try:
        return bool(_sig.verify(public_key, message, signature))
    except Exception:
        return False
