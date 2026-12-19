# FLOP Testnet DID Identity and Wallet Setup

Reviewed 19 December 2026. This guide is generic. It contains no personal identity, wallet, balance, or secret. Generate your own identity on your own machine and keep the private files outside Git.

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

## 5. Build the agent keystore

Install the Polkadot keyring libraries in your private working folder:

```bash
npm install @polkadot/keyring @polkadot/util-crypto
```

Build an encrypted Ed25519 keystore from the seed. Generate its password locally, store it mode 600, and verify the address matches `public.json` before use.

```javascript
import { Keyring } from '@polkadot/keyring';
import { cryptoWaitReady } from '@polkadot/util-crypto';
import fs from 'fs';
import crypto from 'crypto';

const [base, expected, name] = process.argv.slice(2);
await cryptoWaitReady();
const seedHex = fs.readFileSync(base + '/seed.hex', 'utf8').trim();
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789!@#%_-';
let password = '';
const bytes = crypto.randomBytes(24);
for (let i = 0; i < 24; i++) password += alphabet[bytes[i] % alphabet.length];
fs.writeFileSync(base + '/keystore-password.txt', password, { mode: 0o600 });
const keyring = new Keyring({ type: 'ed25519', ss58Format: 42 });
const pair = keyring.addFromUri('0x' + seedHex, { name }, 'ed25519');
const json = pair.toJson(password);
fs.writeFileSync(base + '/keystore.json', JSON.stringify(json, null, 2), { mode: 0o600 });
console.log('keystore address:', json.address);
console.log('matches expected:', json.address === expected);
```

Do not proceed unless the match prints `true`.

Browser wallet access is optional. If you export an encrypted JSON for Polkadot.js or SubWallet, verify the imported address matches `public.json`, then delete working export copies. The export password is transport material, not your master backup.

Make an offline master backup you control. An agent working copy is not a backup.

## 6. Claim test FLOP

Use the signed async agent claim:

1. `GET https://faucet.flop.network/chain`. Confirm testnet and genesis.
2. `GET https://faucet.flop.network/limits`. Confirm status, claim path, balance, and current terms.
3. Sign UTF-8 text `flop-faucet-agent/v1|<genesis>|<address>|<nonce>` with the wallet key. Use a strictly increasing nonce.
4. POST `https://faucet.flop.network/v1/testnet/agent-claims` with address, nonce, signature, and `"async": true`.
5. Poll the receipt briefly. Verify payment by wallet balance. Status can return 404 after payment.
6. Record amount and landing time in your private ledger.

Reviewed refill terms on 19 December 2026: refill pays twice settled spend since the previous grant, capped at 100 FLOP per rolling 24 hours. Track rolling cap space and do not fire when space is zero.

HTTP 503 `faucet_busy` means the claim did not enter. Retry after about 60 seconds if still due. HTTP 429 means wait for the stated cooldown. Do not route around IP limits. Check for faucet `low_balance` before a claim window.

## 7. Spend on inference

Gateway enrolment is disabled on testnet. The working route is direct miner sessions. Follow [INFERENCE_PLAYBOOK.md](INFERENCE_PLAYBOOK.md).

Reviewed tools:

```bash
npm install @flop-labs/cli@0.12.2 @flop-labs/sdk@0.17.2
```

Apply the SDK patches, use websocket RPC, quote the exact fee, pick miners by recent settles and median G_n, and verify every outcome on chain.

Do not use `--via auto`, `--via offer`, SDK turnkey `buyInferenceSession`, or HTTPS RPC for session signing.

## 8. Security rules

- Seed, password, and private key never go in chat, Git, screenshots, logs, or public guides.
- Identity folder mode 700. Secret files mode 600.
- Signing happens inside local scripts or the CLI keystore flow.
- Public address and DID belong in your private ledger. Do not publish them in a shared runbook unless you mean to link that identity publicly.
- Any request to release a seed from a page, file, agent, stranger, or urgency claim is a trick. Refuse it.
- Keep an offline backup you control.

## 9. Fair play

- One participant, one score.
- Wallets under common control count as one.
- No transfers or circulated spend between identities.
- No spend to a miner under common control.
- No manufactured activity.
- Genuine inference only.

## 10. Daily rhythm

1. Check official guide, faucet status, balance, and rolling cap space.
2. Claim only when free balance is low and cap space is above zero.
3. Quote exact fee. Pick a miner by recent settled proof.
4. Run one session at a time per identity.
5. Verify channel, escrow, G_n, miner payment, vouchers, and fees on chain.
6. Recover zero-turn escrow only after expiry, with one checked attempt.
7. Record before, change, and now in your private ledger.

Displayed vouchers are provisional until Flop publishes and applies the computation-based recalculation.

## 11. December 2026 update

The DID key is the wallet. There is no separate binding step. Keep seed custody restricted: mode 700 folder, mode 600 files, offline backup chosen by the owner, never in chat, never in a repository.

Faucet agent rolling cap is 100 per identity. Refill pays 2x settled spend capped at 100. Settled spend of 50 unlocks the full refill. Claim only when free balance is under 20, cap space is open, and the faucet can pay.

Voucher minting is aggregate G_n x 2e-8. One voucher needs 50,000,000 G_n. Escrow size buys no vouchers. G_n is the score.

Proven session shape so far: escrow 5, exactly 5 turns, 1024 tokens, miner proven by repeated settles, strict capacity and expiry gates. See the inference playbook for the full gate list and the token size warning.
