# withnen-seal — Python

Post-quantum envelope encryption for Python. Native parity to
[`@withnen/seal`](https://withnen.com/docs/seal) (JavaScript/TypeScript).

Envelopes sealed in Python can be opened in JavaScript and vice versa — byte-for-byte
compatible for all operations except signed envelopes (ML-DSA key encoding differs between
the Rust and Python implementations; see below).

## Install

```bash
pip install withnen-seal
```

Requires Python ≥ 3.9. Depends on [`cryptography`](https://cryptography.io) and
[`pqcrypto`](https://pypi.org/project/pqcrypto/).

## Quick start

```python
from withnen_seal import generate_seal_keypair, seal, open_envelope, seal_json, open_json

# Key generation (store secret_key securely; distribute public_key)
public_key, secret_key = generate_seal_keypair()

# Seal bytes
envelope = seal(public_key, b"sensitive payload")
plaintext = open_envelope(secret_key, envelope)

# Seal any JSON-serialisable object
envelope = seal_json(public_key, {"user": "alice", "score": 42})
obj = open_json(secret_key, envelope)
```

## API

### Core

```python
generate_seal_keypair() -> tuple[bytes, bytes]        # (public_key, secret_key)
seal(pk, plaintext, context=None) -> dict              # envelope dict
open_envelope(sk, envelope) -> bytes
seal_string(pk, text, context=None) -> dict
open_string(sk, envelope) -> str
seal_json(pk, obj, context=None) -> dict
open_json(sk, envelope) -> Any
```

### Large payloads (framed AEAD)

Each frame is independently authenticated; decompresses without loading the whole
payload into memory.

```python
seal_framed(pk, plaintext, context=None, frame_size=65536) -> dict
open_framed(sk, envelope) -> bytes
```

### Field-level encryption

```python
from withnen_seal import seal_fields, open_fields, has_sealed_fields

sealed = seal_fields(pk, {"name": "Alice", "ssn": "123-45-6789"}, fields=["ssn"])
opened = open_fields(sk, sealed, fields=["ssn"])
```

### Webhooks

```python
from withnen_seal import generate_signing_keypair, seal_webhook, open_webhook

sign_pk, sign_sk = generate_signing_keypair()

# Sender
envelope, headers = seal_webhook(recipient_pk, sign_sk, "order.paid", {"amount": 100})
# POST envelope as JSON body with headers

# Receiver
payload = open_webhook(recipient_sk, sign_pk, envelope, headers)
```

### Signed envelopes

```python
seal_signed(pk, signing_sk, plaintext, context=None) -> dict
open_signed(sk, signing_pk, envelope) -> bytes
```

> **Cross-language note:** `seal_signed` / `open_signed` / `seal_webhook` /
> `open_webhook` are **Python-side self-consistent only**. The Rust/JS core serialises
> ML-DSA-65 signing keys as PKCS8/SPKI DER; `pqcrypto` uses raw PQClean encoding.
> A JS-signed envelope cannot currently be verified from Python or vice versa.
> All other operations (seal/open, framed, fields) are fully cross-language.

## Running tests

```bash
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
pytest
```
