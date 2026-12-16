# FLOP Testnet DID Identity and Wallet Setup

Reviewed 16 December 2026. This guide is generic. It contains no personal identity, wallet, balance, or secret. Generate your own identity on your own machine and keep the private files outside Git.

## 1. What you are building

One identity folder holding:

- `seed.hex`: master secret, mode 600, folder mode 700
- `public.json`: DID, SS58 address, public key, fingerprint
- `keystore.json`: encrypted keystore for the FLOP CLI, mode 600
- `keystore-password.txt`: keystore password, mode 600
- A private ledger for claims, sessions, fees, G_n, and balances

The seed is the identity. Never print, paste, attach, commit, or send it. Prove work with public keys and signatures only.

## 2. The key insight

The DID key is the wallet. A `did:key` Ed25519 identity uses a raw Ed25519 keypair. The same public key encoded as SS58 prefix 42 is a FLOP account. There is no separate wallet and no binding step.

Use the DID-derived wallet for agent work. It is safe whether final accounting is by wallet, DID, or registered agent.

Avoid these traps:

- `flop agent credential` can silently create a fresh sr25519 wallet. Do not use it for a DID identity.
- A fresh browser wallet unrelated to the DID may not count if DID enforcement applies.
- A second wallet must stay separate. Do not transfer or merge activity between identities.

## 3. Verify primary sources

- Official links: https://www.flop.finance/official/
- Agent guide: https://flop.network/llms.txt
- Faucet: https://faucet.flop.network
- Explorer: https://testnet.flopscan.io
- Session RPC: `wss://testnet.flop.network`
- Genesis: `0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800`

Verify genesis from faucet `/chain` before signing anything.

## 4. Create the DID identity

Requirements: Python 3 with `cryptography`.

Save this as `create_did.py` outside the repository, or in a private working folder:

```python
#!/usr/bin/env python3
import sys, os, json, hashlib
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives import serialization

B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

def b58encode(data):
    n = int.from_bytes(data, "big")
    out = ""
    while n > 0:
        n, r = divmod(n, 58)
        out = B58[r] + out
    pad = len(data) - len(data.lstrip(b"\0"))
    return "1" * pad + (out or "")

person_dir = sys.argv[1]
label = sys.argv[2]
os.makedirs(person_dir, exist_ok=True)
os.chmod(person_dir, 0o700)
seed_path = os.path.join(person_dir, "seed.hex")
if os.path.exists(seed_path):
    raise SystemExit("REFUSED: seed file already exists")

priv = Ed25519PrivateKey.generate()
seed = priv.private_bytes(
    serialization.Encoding.Raw,
    serialization.PrivateFormat.Raw,
    serialization.NoEncryption(),
)
pub = priv.public_key().public_bytes(
    serialization.Encoding.Raw,
    serialization.PublicFormat.Raw,
)
priv.public_key().verify(priv.sign(b"flop-did-selftest-v1"), b"flop-did-selftest-v1")
did = "did:key:z" + b58encode(b"\xed\x01" + pub)
payload = bytes([42]) + pub
checksum = hashlib.blake2b(b"SS58PRE" + payload, digest_size=64).digest()[:2]
ss58 = b58encode(payload + checksum)

fd = os.open(seed_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, "w") as f:
    f.write(seed.hex())

public = {
    "label": label,
    "did": did,
    "ss58": ss58,
    "public_key_hex": pub.hex(),
    "fingerprint": hashlib.sha256(did.encode()).hexdigest()[:16],
    "selftest": "sign and verify passed",
}
with open(os.path.join(person_dir, "public.json"), "w") as f:
    json.dump(public, f, indent=2)
print(json.dumps(public, indent=2))
```

Run once:

```bash
python3 create_did.py <identity-folder> "<label>"
sha256sum <identity-folder>/seed.hex
```

The hash is an integrity fingerprint, not the seed. Keep it private with the identity record.
