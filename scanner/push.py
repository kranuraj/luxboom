"""Push notifications for alerts, so they arrive with the site / app closed (Web Push, free).

The signing key pair (VAPID) is derived from the Supabase service key, so there is no extra secret to
keep: the private half never leaves GitHub Actions, the public half is published to settings
(key 'push_key') for the browser to subscribe with. If the service key is ever changed, the pair
changes too and members just turn notifications on again.
"""
from __future__ import annotations

import base64
import json
import os
import time
from urllib.parse import quote, urlsplit

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

# P-256 group order: the private value must be in [1, N-1].
N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
CONTACT = "https://luxboom-txfl.vercel.app"


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def keys(service_key: str) -> tuple[ec.EllipticCurvePrivateKey, str]:
    """The private key and the public key (base64url, uncompressed point) for this site."""
    seed = HKDF(algorithm=hashes.SHA256(), length=40, salt=b"luxboom-push", info=b"vapid-p256").derive(service_key.encode())
    d = int.from_bytes(seed, "big") % (N - 1) + 1
    priv = ec.derive_private_key(d, ec.SECP256R1())
    pub = priv.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return priv, _b64(pub)


def publish(get, send, public_key: str) -> None:
    """Stores the public key in settings when it differs, for the site to subscribe with."""
    rows = get("settings?key=eq.push_key&select=value")
    if rows and rows[0].get("value") == public_key:
        return
    send("POST", "settings?on_conflict=key", {"key": "push_key", "value": public_key}, upsert=True)


def _jwt(priv: ec.EllipticCurvePrivateKey, aud: str) -> str:
    """The VAPID token (ES256 JWT) for one push service."""
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature  # noqa: PLC0415

    head = _b64(json.dumps({"typ": "JWT", "alg": "ES256"}).encode())
    claims = _b64(json.dumps({"aud": aud, "exp": int(time.time()) + 12 * 3600, "sub": CONTACT}).encode())
    r, s = decode_dss_signature(priv.sign(f"{head}.{claims}".encode(), ec.ECDSA(hashes.SHA256())))
    return f"{head}.{claims}.{_b64(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))}"


def _unb64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def encrypt(p256dh: str, auth: str, payload: bytes) -> bytes:
    """Web Push message encryption (RFC 8291, aes128gcm): the body to POST."""
    ua_pub = _unb64(p256dh)
    secret = _unb64(auth)
    eph = ec.generate_private_key(ec.SECP256R1())
    as_pub = eph.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    shared = eph.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), ua_pub))
    ikm = HKDF(algorithm=hashes.SHA256(), length=32, salt=secret, info=b"WebPush: info\x00" + ua_pub + as_pub).derive(shared)
    salt = os.urandom(16)
    cek = HKDF(algorithm=hashes.SHA256(), length=16, salt=salt, info=b"Content-Encoding: aes128gcm\x00").derive(ikm)
    nonce = HKDF(algorithm=hashes.SHA256(), length=12, salt=salt, info=b"Content-Encoding: nonce\x00").derive(ikm)
    body = AESGCM(cek).encrypt(nonce, payload + b"\x02", None)
    return salt + (4096).to_bytes(4, "big") + bytes([len(as_pub)]) + as_pub + body


def deliver(get, send, priv: ec.EllipticCurvePrivateKey, logs: list[dict], log) -> None:
    """Sends each log entry to its member's devices; drops subscriptions the browser has retired."""
    if not logs:
        return
    import requests  # noqa: PLC0415

    pub = priv.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    users = sorted({e["user_id"] for e in logs})
    subs: dict[str, list[dict]] = {u: [] for u in users}
    for start in range(0, len(users), 100):
        ids = ",".join(users[start : start + 100])
        for s in get(f"push_subscriptions?user_id=in.({ids})&select=id,user_id,endpoint,p256dh,auth"):
            subs[s["user_id"]].append(s)
    tokens: dict[str, str] = {}
    sent = gone = 0
    for e in logs:
        # Tagged per alert and stock, so a repeat replaces the earlier notification instead of piling up.
        payload = json.dumps({
            "title": "LuxBoom alert",
            "body": e["message"],
            "tag": f"lb-alert-{e['alert_id']}-{e['symbol']}",
            "url": f"/chart/{e['exchange']}/{quote(e['symbol'])}",
        }).encode()
        for s in subs.get(e["user_id"], []):
            try:
                u = urlsplit(s["endpoint"])
                aud = f"{u.scheme}://{u.netloc}"
                if aud not in tokens:
                    tokens[aud] = _jwt(priv, aud)
                r = requests.post(
                    s["endpoint"],
                    data=encrypt(s["p256dh"], s["auth"], payload),
                    headers={
                        "TTL": str(12 * 3600),
                        "Urgency": "high",
                        "Content-Encoding": "aes128gcm",
                        "Content-Type": "application/octet-stream",
                        "Authorization": f"vapid t={tokens[aud]}, k={_b64(pub)}",
                    },
                    timeout=20,
                )
                if r.status_code in (404, 410):
                    send("DELETE", f"push_subscriptions?id=eq.{s['id']}")
                    gone += 1
                elif r.status_code >= 300:
                    log(f"Push: one not sent ({r.status_code})")
                else:
                    sent += 1
            except Exception as ex:  # noqa: BLE001 - one device must never stop the rest
                log(f"Push: one not sent ({type(ex).__name__})")
    log(f"Push: {sent} sent, {gone} old subscriptions removed.")
