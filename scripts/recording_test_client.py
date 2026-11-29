"""Loopback test reads signed by a disposable Ed25519 key (Python cryptography)."""
import base64
import json
import os
import secrets
import time
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey


def b64(data):
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def get(base, path):
    host = urlsplit(base)
    if host.hostname not in {"127.0.0.1", "localhost", "::1"}:
        raise ValueError("Run recorder checks against a loopback development server.")
    headers = {}
    if path.startswith("/api/recordings"):
        key = serialization.load_pem_private_key(Path(os.environ["SLIME_TEST_KEY"]).read_bytes(), password=None)
        if not isinstance(key, Ed25519PrivateKey):
            raise ValueError("Expected a disposable Ed25519 test key.")
        pub = b64(key.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw))
        timestamp, nonce = str(int(time.time())), b64(secrets.token_bytes(16))
        message = "\n".join(["slime-recordings-v1", "GET", base, path, pub, timestamp, nonce])
        headers = {"X-Slime-Key": pub, "X-Slime-Time": timestamp, "X-Slime-Nonce": nonce,
                   "X-Slime-Signature": b64(key.sign(message.encode()))}
    with urlopen(Request(base + path, headers=headers), timeout=30) as response:
        return json.load(response)
