"""
Webhook envelope encryption — Python parity for sealWebhook/openWebhook in @withnen/seal.

Context is ``b"webhook:<eventType>"``.
The signed envelope is delivered with an ``x-nen-event`` header.
"""

from __future__ import annotations

import json
from typing import Any

from .primitives import generate_signing_keypair, NenCryptoError
from .seal import seal_signed, open_signed


__all__ = ["generate_signing_keypair", "seal_webhook", "open_webhook"]


def seal_webhook(
    recipient_public_key: bytes,
    signing_secret_key: bytes,
    event_type: str,
    payload: Any,
) -> tuple[dict, dict[str, str]]:
    """
    Encrypt and sign a webhook payload.

    Returns ``(envelope, headers)`` where ``headers`` contains
    ``{"x-nen-event": event_type}``.  The envelope should be JSON-serialised
    as the request body.
    """
    context = f"webhook:{event_type}".encode("utf-8")
    plaintext = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    envelope = seal_signed(recipient_public_key, signing_secret_key, plaintext, context)
    headers = {"x-nen-event": event_type}
    return envelope, headers


def open_webhook(
    secret_key: bytes,
    signing_public_key: bytes,
    envelope: dict,
    headers: dict[str, str],
) -> Any:
    """
    Verify and decrypt a webhook envelope.

    ``headers`` must contain ``x-nen-event`` (case-insensitive lookup done
    here — normalise to lowercase before passing if your HTTP library doesn't).
    """
    event_type = (
        headers.get("x-nen-event")
        or headers.get("X-Nen-Event")
        or headers.get("X-NEN-EVENT")
    )
    if not event_type:
        raise NenCryptoError("missing x-nen-event header")

    context = f"webhook:{event_type}".encode("utf-8")
    plaintext = open_signed(secret_key, signing_public_key, envelope)
    # validate the bound context matches what was in the header
    env_context_raw = envelope.get("ctx")
    if env_context_raw is None:
        raise NenCryptoError("webhook envelope missing context binding")
    from .primitives import from_b64
    if from_b64(env_context_raw) != context:
        raise NenCryptoError("webhook event-type mismatch")
    return json.loads(plaintext)
