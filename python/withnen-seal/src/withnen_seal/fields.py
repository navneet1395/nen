"""
Field-level encryption — Python parity for sealFields/openFields in @withnen/seal.

Wire format: the returned dict has a ``$nenSealed: true`` marker, and every
path listed in ``fields`` is replaced by an envelope dict (same as ``seal()``
but bound to context ``field:<dotpath>``). Nested paths use dot notation.
"""

from __future__ import annotations

from typing import Any

from .seal import seal, open_envelope


_MARKER = "$nenSealed"


def _get_nested(obj: dict, path: str) -> Any:
    parts = path.split(".")
    cur: Any = obj
    for part in parts:
        if not isinstance(cur, dict) or part not in cur:
            raise KeyError(f"field path not found: {path!r}")
        cur = cur[part]
    return cur


def _set_nested(obj: dict, path: str, value: Any) -> None:
    parts = path.split(".")
    cur: Any = obj
    for part in parts[:-1]:
        cur = cur.setdefault(part, {})
    cur[parts[-1]] = value


def seal_fields(public_key: bytes, obj: dict, fields: list[str]) -> dict:
    """
    Encrypt ``fields`` in ``obj`` in place (returns a new dict).
    Each field is sealed with context ``b"field:<dotpath>"``.
    """
    import copy
    result = copy.deepcopy(obj)
    result[_MARKER] = True
    for path in fields:
        value = _get_nested(result, path)
        import json
        plaintext = json.dumps(value, separators=(",", ":")).encode("utf-8")
        context = f"field:{path}".encode("utf-8")
        _set_nested(result, path, seal(public_key, plaintext, context))
    return result


def open_fields(secret_key: bytes, obj: dict, fields: list[str]) -> dict:
    """Decrypt ``fields`` in a sealed object. Returns a new dict."""
    import copy, json
    result = copy.deepcopy(obj)
    for path in fields:
        envelope = _get_nested(result, path)
        context = f"field:{path}".encode("utf-8")
        plaintext = open_envelope(secret_key, envelope).decode("utf-8")
        # Re-parse so the caller gets back the original Python type
        _set_nested(result, path, json.loads(plaintext))
    if _MARKER in result:
        del result[_MARKER]
    return result


def has_sealed_fields(obj: Any) -> bool:
    """True if ``obj`` was produced by ``seal_fields``."""
    return isinstance(obj, dict) and obj.get(_MARKER) is True
