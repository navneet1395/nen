"""Self-consistency tests for seal/open, fields, framed, signed, webhook."""

import pytest
from withnen_seal import (
    generate_seal_keypair,
    generate_signing_keypair,
    NenCryptoError,
    seal, open_envelope,
    seal_string, open_string,
    seal_json, open_json,
    seal_signed, open_signed,
    seal_framed, open_framed,
    seal_fields, open_fields, has_sealed_fields,
    seal_webhook, open_webhook,
)


@pytest.fixture
def keypair():
    return generate_seal_keypair()


@pytest.fixture
def signing_keypair():
    return generate_signing_keypair()


# ---- basic seal/open ----

def test_seal_open_bytes(keypair):
    pk, sk = keypair
    plaintext = b"hello nen"
    env = seal(pk, plaintext)
    assert open_envelope(sk, env) == plaintext


def test_seal_open_with_context(keypair):
    pk, sk = keypair
    env = seal(pk, b"data", context=b"my-context")
    assert open_envelope(sk, env) == b"data"
    # wrong context → decryption failure (different CEK)
    env_bad = dict(env)
    from withnen_seal.primitives import to_b64
    env_bad["ctx"] = to_b64(b"wrong-context")
    with pytest.raises(NenCryptoError):
        open_envelope(sk, env_bad)


def test_seal_string(keypair):
    pk, sk = keypair
    assert open_string(sk, seal_string(pk, "hello")) == "hello"


def test_seal_json(keypair):
    pk, sk = keypair
    obj = {"user": "alice", "score": 42, "tags": [1, 2]}
    assert open_json(sk, seal_json(pk, obj)) == obj


def test_different_encryptions_produce_different_ciphertext(keypair):
    pk, sk = keypair
    e1 = seal(pk, b"same")
    e2 = seal(pk, b"same")
    # nonces are random — ciphertexts differ
    assert e1["ct"] != e2["ct"]


def test_wrong_key_fails(keypair):
    pk, sk = keypair
    pk2, sk2 = generate_seal_keypair()
    env = seal(pk, b"secret")
    # sk2 can't decapsulate the KEM ciphertext from pk — result is wrong SS → wrong CEK
    with pytest.raises((NenCryptoError, Exception)):
        open_envelope(sk2, env)


# ---- signed ----

def test_seal_signed_round_trip(keypair, signing_keypair):
    pk, sk = keypair
    spk, ssk = signing_keypair
    env = seal_signed(pk, ssk, b"payload")
    assert open_signed(sk, spk, env) == b"payload"


def test_seal_signed_wrong_signing_key(keypair, signing_keypair):
    pk, sk = keypair
    spk, ssk = signing_keypair
    spk2, _ = generate_signing_keypair()
    env = seal_signed(pk, ssk, b"payload")
    with pytest.raises(NenCryptoError):
        open_signed(sk, spk2, env)


# ---- framed ----

def test_seal_framed_small(keypair):
    pk, sk = keypair
    data = b"small payload"
    env = seal_framed(pk, data, frame_size=64 * 1024)
    assert open_framed(sk, env) == data


def test_seal_framed_multi_chunk(keypair):
    pk, sk = keypair
    data = bytes(range(256)) * 500  # 128 KB → 2 frames at 64 KB each
    env = seal_framed(pk, data, frame_size=64 * 1024)
    assert len(env["frames"]) == 2
    assert open_framed(sk, env) == data


def test_seal_framed_empty(keypair):
    pk, sk = keypair
    env = seal_framed(pk, b"", frame_size=64 * 1024)
    assert open_framed(sk, env) == b""


def test_seal_framed_tamper(keypair):
    pk, sk = keypair
    env = seal_framed(pk, b"data", frame_size=64 * 1024)
    bad = dict(env)
    bad["frames"] = [env["frames"][0][:-4] + "AAAA"]
    with pytest.raises(NenCryptoError):
        open_framed(sk, bad)


# ---- fields ----

def test_seal_fields_round_trip(keypair):
    pk, sk = keypair
    obj = {"name": "Alice", "ssn": "123-45-6789", "meta": {"score": 99}}
    sealed = seal_fields(pk, obj, ["ssn", "meta.score"])
    assert has_sealed_fields(sealed)
    assert sealed["name"] == "Alice"
    assert isinstance(sealed["ssn"], dict) and "kem" in sealed["ssn"]
    opened = open_fields(sk, sealed, ["ssn", "meta.score"])
    assert opened["ssn"] == "123-45-6789"
    assert opened["meta"]["score"] == 99
    assert "$nenSealed" not in opened


def test_has_sealed_fields_false_for_plain(keypair):
    assert not has_sealed_fields({"foo": "bar"})
    assert not has_sealed_fields("string")


# ---- webhook ----

def test_seal_webhook_round_trip(keypair, signing_keypair):
    pk, sk = keypair
    spk, ssk = signing_keypair
    payload = {"event": "order.paid", "amount": 1000}
    env, headers = seal_webhook(pk, ssk, "order.paid", payload)
    assert headers["x-nen-event"] == "order.paid"
    result = open_webhook(sk, spk, env, headers)
    assert result == payload


def test_seal_webhook_wrong_event_type(keypair, signing_keypair):
    pk, sk = keypair
    spk, ssk = signing_keypair
    env, headers = seal_webhook(pk, ssk, "order.paid", {"x": 1})
    bad_headers = {"x-nen-event": "order.refunded"}
    with pytest.raises(NenCryptoError):
        open_webhook(sk, spk, env, bad_headers)


def test_seal_webhook_missing_header(keypair, signing_keypair):
    pk, sk = keypair
    spk, ssk = signing_keypair
    env, _ = seal_webhook(pk, ssk, "order.paid", {})
    with pytest.raises(NenCryptoError):
        open_webhook(sk, spk, env, {})
