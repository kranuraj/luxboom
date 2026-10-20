"""Encrypts or decrypts the signal engine.

The engine source never sits in the repository in readable form; only engine.enc does.
The key lives in the LUXBOOM_ENGINE_KEY GitHub secret (and the owner's password manager).

  python engine_tool.py newkey                     print a fresh key
  python engine_tool.py encrypt signals.py         write engine.enc from a plain engine file
  python engine_tool.py decrypt engine.enc         print the plain engine (to edit it)

Both encrypt and decrypt read the key from LUXBOOM_ENGINE_KEY.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from cryptography.fernet import Fernet

HERE = Path(__file__).parent


def key() -> bytes:
    k = os.environ.get("LUXBOOM_ENGINE_KEY", "").strip()
    if not k:
        sys.exit("Set LUXBOOM_ENGINE_KEY first.")
    return k.encode()


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    cmd = sys.argv[1]
    if cmd == "newkey":
        print(Fernet.generate_key().decode())
    elif cmd == "encrypt":
        source = Path(sys.argv[2]).read_bytes()
        (HERE / "engine.enc").write_bytes(Fernet(key()).encrypt(source))
        print("Wrote engine.enc")
    elif cmd == "decrypt":
        sys.stdout.write(Fernet(key()).decrypt(Path(sys.argv[2]).read_bytes()).decode())
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
