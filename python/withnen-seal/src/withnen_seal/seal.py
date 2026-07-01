"""
Core envelope encryption — Python parity for @withnen/seal.

Wire format (base64-encoded JSON fields):
  {
    "v":   1,
    "kem": "<base64 ML-KEM-768 ciphertext>",
    "n":   "<base64 12-byte nonce>",
    "ct":  "<base64 ChaCha20-Poly1305 ciphertext + 16-byte tag>",
    "ctx": "<base64 context> (optional)"
  }

Cross-language interoperable with @withnen/seal for all functions EXCEPT
seal_signed/open_signed (ML-DSA key encoding mismatch — see primitives.py).
"""

from __future__ import annotations

import json
from typing import Any

from .primitives import (
    NenCryptoError,
    encapsulate,
    decapsulate,
    encrypt,
    decrypt,
    hkdf,
    generate_nonce,
    generate_signing_keypair,
    sign,
    verify_signature,
    to_b64,
    from_b64,
    generate_seal_keypair,
    KEY_LEN,
)

ZERO_NONCE = b"\x00" * 12
_CEK_INFO = "nen/seal v1 cek"
_FRAME_INFO_PREFIX = "nen/seal v1 frame:"
_SIGNED_INFO = "nen/seal v1 signed"


# Re-export so callers can do `from withnen_seal import generate_seal_keypair`
__all__ = [
    "generate_seal_keypair",
    "seal",
    "open_envelope",
    "seal_string",
    "open_string",
    "seal_json",
    "open_json",
    "seal_signed",
    "open_signed",
    "seal_framed",
    "open_framed",
]


def _derive_cek(shared_secret: bytes, context: bytes | None) -> bytes:
    info = _CEK_INFO if context is None else f"{_CEK_INFO}|{context.decode('utf-8', errors='replace')}"
    return hkdf(shared_secret, info, KEY_LEN)


def _build_envelope(kem_ct: bytes, nonce: bytes, ct: bytes, context: bytes | None) -> dict:
    env: dict[str, Any] = {
        "v": 1,
        "kem": to_b64(kem_ct),
        "n": to_b64(nonce),
        "ct": to_b64(ct),
    }
    if context is not None:
        env["ctx"] = to_b64(context)
    return env


def _parse_envelope(envelope: dict) -> tuple[bytes, bytes, bytes, bytes | None]:
    try:
        kem_ct = from_b64(envelope["kem"])
        nonce = from_b64(envelope["n"])
        ct = from_b64(envelope["ct"])
        context = from_b64(envelope["ctx"]) if "ctx" in envelope else None
        return kem_ct, nonce, ct, context
    except (KeyError, Exception) as exc:
        raise NenCryptoError("malformed envelope") from exc


def seal(public_key: bytes, plaintext: bytes, context: bytes | None = None) -> dict:
    """Seal ``plaintext`` for ``public_key``. Returns an envelope dict."""
    kem_ct, shared_secret = encapsulate(public_key)
    cek = _derive_cek(shared_secret, context)
    nonce = generate_nonce()
    ct = encrypt(cek, nonce, plaintext)
    return _build_envelope(kem_ct, nonce, ct, context)


def open_envelope(secret_key: bytes, envelope: dict) -> bytes:
    """Open an envelope, returning plaintext bytes."""
    kem_ct, nonce, ct, context = _parse_envelope(envelope)
    shared_secret = decapsulate(kem_ct, secret_key)
    cek = _derive_cek(shared_secret, context)
    return decrypt(cek, nonce, ct)


def seal_string(public_key: bytes, text: str, context: bytes | None = None) -> dict:
    return seal(public_key, text.encode("utf-8"), context)


def open_string(secret_key: bytes, envelope: dict) -> str:
    return open_envelope(secret_key, envelope).decode("utf-8")


def seal_json(public_key: bytes, obj: Any, context: bytes | None = None) -> dict:
    return seal(public_key, json.dumps(obj, separators=(",", ":")).encode("utf-8"), context)


def open_json(secret_key: bytes, envelope: dict) -> Any:
    return json.loads(open_envelope(secret_key, envelope))


# --------------------------------------------------------------------------
# Signed envelopes (Python-side self-consistent only — not cross-language)
# --------------------------------------------------------------------------


def seal_signed(
    public_key: bytes,
    signing_secret_key: bytes,
    plaintext: bytes,
    context: bytes | None = None,
) -> dict:
    """Seal and sign. The signature commits to the KEM ciphertext + context."""
    kem_ct, shared_secret = encapsulate(public_key)
    cek = _derive_cek(shared_secret, context)
    nonce = generate_nonce()
    ct = encrypt(cek, nonce, plaintext)
    env = _build_envelope(kem_ct, nonce, ct, context)
    # sign over kem_ct || context (commits envelope identity, not payload)
    sig_msg = kem_ct + (context or b"")
    env["sig"] = to_b64(sign(signing_secret_key, sig_msg))
    return env


def open_signed(
    secret_key: bytes,
    signing_public_key: bytes,
    envelope: dict,
) -> bytes:
    kem_ct, nonce, ct, context = _parse_envelope(envelope)
    sig = from_b64(envelope.get("sig", ""))
    sig_msg = kem_ct + (context or b"")
    if not verify_signature(signing_public_key, sig_msg, sig):
        raise NenCryptoError("signature verification failed")
    shared_secret = decapsulate(kem_ct, secret_key)
    cek = _derive_cek(shared_secret, context)
    return decrypt(cek, nonce, ct)


# --------------------------------------------------------------------------
# Framed envelopes (large payloads split into independently-AEAD'd chunks)
# --------------------------------------------------------------------------

FRAME_SIZE = 64 * 1024  # 64 KB default; same as JS default


def _frame_key(cek: bytes, index: int) -> bytes:
    return hkdf(cek, f"{_FRAME_INFO_PREFIX}{index}", KEY_LEN)


def seal_framed(
    public_key: bytes,
    plaintext: bytes,
    context: bytes | None = None,
    frame_size: int = FRAME_SIZE,
) -> dict:
    """Encrypt large ``plaintext`` as multiple authenticated frames."""
    kem_ct, shared_secret = encapsulate(public_key)
    cek = _derive_cek(shared_secret, context)

    frames: list[str] = []
    total = len(plaintext)
    i = 0
    offset = 0
    while offset < total or total == 0:
        chunk = plaintext[offset : offset + frame_size]
        fk = _frame_key(cek, i)
        frames.append(to_b64(encrypt(fk, ZERO_NONCE, chunk)))
        offset += frame_size
        i += 1
        if offset >= total:
            break

    env: dict[str, Any] = {
        "v": 1,
        "kem": to_b64(kem_ct),
        "frames": frames,
    }
    if context is not None:
        env["ctx"] = to_b64(context)
    return env


def open_framed(secret_key: bytes, envelope: dict) -> bytes:
    try:
        kem_ct = from_b64(envelope["kem"])
        frames: list[str] = envelope["frames"]
        context = from_b64(envelope["ctx"]) if "ctx" in envelope else None
    except (KeyError, Exception) as exc:
        raise NenCryptoError("malformed framed envelope") from exc

    shared_secret = decapsulate(kem_ct, secret_key)
    cek = _derive_cek(shared_secret, context)

    parts: list[bytes] = []
    for i, frame_b64 in enumerate(frames):
        fk = _frame_key(cek, i)
        parts.append(decrypt(fk, ZERO_NONCE, from_b64(frame_b64)))
    return b"".join(parts)
