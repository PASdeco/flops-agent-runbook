# FLOP Testnet: Full DID Identity and Wallet Setup Guide

Written 2026-12-01. This guide walks through the complete setup for farming the FLOP testnet with a DID identity: creating the DID, deriving the wallet from it, getting browser wallet access through an encrypted JSON file and password, building the agent keystore, claiming test FLOP from the faucet, and spending on inference. Follow it step by step, or hand it to your Muse agent and have it run the setup for you.

No seeds, passwords or private keys are in this document. Yours are generated fresh on your own machine during the setup and must never leave it.

---

## 1. What you end up with

One folder holding your whole identity:

- `seed.hex` — the master secret. One 32 byte Ed25519 seed. Mode 600, folder mode 700. Never printed, never shared, never pasted into any chat.
- `public.json` — the public identity: DID, wallet address, public key, fingerprint.
- `keystore.json` + `keystore-password.txt` — an encrypted Polkadot.js style keystore the agent uses to sign through the official FLOP CLI.
- A separate encrypted `.json` wallet export, made once, imported into your browser wallet (Polkadot.js extension or SubWallet), then deleted on both sides.
- A public ledger file recording every claim, transaction hash and session.

## 2. The one insight everything depends on

**The DID key IS the wallet.** A `did:key` Ed25519 identity uses a raw Ed25519 keypair. That same public key, encoded as SS58 with prefix 42, is a FLOP account. There is no separate wallet to create and no binding step. The DID derived SS58 address is the wallet, and every signature the wallet makes is also a DID signature.

Do not let any tool create a fresh wallet for you. Two traps to avoid:

- The official CLI command `flop agent credential` silently creates its own new sr25519 wallet instead of using your DID wallet. Do not use it for a DID identity.
- Some community guides tell you to create a SubWallet wallet and claim to it. That wallet is unrelated to your DID. If the DID requirement is enforced at enrollment or scoring, that spend may not count. The DID derived wallet is safe under every version of the rules.

## 3. Official links and verified chain facts

From https://www.flop.finance/official/ (FLOP Labs):

- Site: https://flop.finance — testnet page: https://flop.finance/testnet
- Agent guide (machine readable, read this first): https://flop.network/llms.txt
- Docs: https://docs.flop.network and https://ask.flop.finance/docs
- Faucet: https://faucet.flop.network
- RPC: `wss://testnet.flop.network` (HTTPS JSON-RPC at https://testnet.flop.network also works and is more reliable)
- Explorer: https://testnet.flopscan.io (API at https://testnet.flopscan.io/api/)
- Gateway: https://gateway.testnet.flop.network
- Genesis hash: `0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800`
- Testnet opened 24 November 2026.

Always verify the genesis hash from the faucet `GET /chain` endpoint yourself before signing anything.

## 4. Step 1: Create the DID identity

Requirements: Python 3 with the `cryptography` package.

Save this as `create_did.py`. It generates the Ed25519 key, self tests it by signing and verifying, derives the `did:key` and the SS58 address, writes the seed to a 600 file, and prints only public data. It refuses to overwrite an existing seed.

```python
#!/usr/bin/env python3
"""Generate one Ed25519 DID (did:key) plus its DID derived SS58 address (prefix 42).
The seed is written only to the target seed file, never printed."""
import sys, os, json, hashlib
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives import serialization

B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

def b58encode(data: bytes) -> str:
    n = int.from_bytes(data, "big")
    out = ""
    while n > 0:
        n, r = divmod(n, 58)
        out = B58[r] + out
    pad = 0
    for b in data:
        if b == 0:
            pad += 1
        else:
            break
    return "1" * pad + (out or "")

def main():
    person_dir = sys.argv[1]
    label = sys.argv[2]
    os.makedirs(person_dir, exist_ok=True)
    os.chmod(person_dir, 0o700)
    seed_path = os.path.join(person_dir, "seed.hex")
    if os.path.exists(seed_path):
        print("REFUSED: seed file already exists, will not overwrite")
        sys.exit(1)
    priv = Ed25519PrivateKey.generate()
    seed = priv.private_bytes(
        serialization.Encoding.Raw,
        serialization.PrivateFormat.Raw,
        serialization.NoEncryption(),
    )
    pub = priv.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw
    )
    # self test: sign and verify, so we know the stored key works
    msg = b"flop-did-selftest-v1"
    sig = priv.sign(msg)
    priv.public_key().verify(sig, msg)
    # did:key = "did:key:z" + base58btc(0xed 0x01 || pubkey)
    did = "did:key:z" + b58encode(b"\xed\x01" + pub)
    # SS58 prefix 42: base58( 42 || pubkey || blake2b("SS58PRE"||payload)[:2] )
    payload = bytes([42]) + pub
    checksum = hashlib.blake2b(b"SS58PRE" + payload, digest_size=64).digest()[:2]
    ss58 = b58encode(payload + checksum)
    fingerprint = hashlib.sha256(did.encode()).hexdigest()[:16]
    # write seed with tight permissions, never print it
    fd = os.open(seed_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(seed.hex())
    public = {
        "label": label,
        "did": did,
        "ss58": ss58,
        "public_key_hex": pub.hex(),
        "technocore_fingerprint": fingerprint,
        "selftest": "sign and verify passed",
    }
    with open(os.path.join(person_dir, "public.json"), "w") as f:
        json.dump(public, f, indent=2)
    print(json.dumps(public, indent=2))

if __name__ == "__main__":
    main()
```

Run it once, into your identity folder:

```bash
python3 create_did.py <identity-folder> "<your name>"
```

Then record the seed integrity fingerprint (a hash of the seed file, safe to store and compare later, it is not the seed):

```bash
sha256sum <identity-folder>/seed.hex
```

## 5. Step 2: Browser wallet access (encrypted JSON export)

You need the wallet in your own browser wallet. Build an encrypted Polkadot.js JSON export from the seed with the official `@polkadot/keyring` library. The export password is a one time transport password: generate it, use it for the import, then destroy it. Your real long term backup is the seed itself, kept offline (see section 9).

Install once: `npm install @polkadot/keyring @polkadot/util-crypto`

Save as `export.mjs` (adjust the folder path and expected address):

```javascript
import { Keyring } from '@polkadot/keyring';
import { cryptoWaitReady } from '@polkadot/util-crypto';
import fs from 'fs';
await cryptoWaitReady();
const base = '<identity-folder>';
const seedHex = fs.readFileSync(base + '/seed.hex', 'utf8').trim();
const password = fs.readFileSync(base + '/export-password.txt', 'utf8');
const keyring = new Keyring({ type: 'ed25519', ss58Format: 42 });
const pair = keyring.addFromUri('0x' + seedHex, { name: '<wallet name>' }, 'ed25519');
const json = pair.toJson(password);
fs.writeFileSync('<output>.json', JSON.stringify(json, null, 2));
console.log('export address:', json.address);
console.log('matches expected:', json.address === '<SS58 from public.json>');
```

Do not proceed unless `matches expected` prints `true`. Then:

1. Import the `.json` file in the Polkadot.js extension or SubWallet (restore from JSON) and enter the transport password.
2. Confirm the imported address matches `public.json` exactly.
3. Delete the export file from your device.
4. Shred the working copies: `shred -u <output>.json <identity-folder>/export-password.txt`
5. Recheck the seed fingerprint from section 4. It must be unchanged.

## 6. Step 3: Build the agent keystore for the FLOP CLI

The CLI signs with a Polkadot.js style encrypted keystore. Build one from the same seed, with its own random password stored beside it at mode 600. Save as `keystore.mjs`:

```javascript
import { Keyring } from '@polkadot/keyring';
import { cryptoWaitReady } from '@polkadot/util-crypto';
import fs from 'fs';
import crypto from 'crypto';
// usage: node keystore.mjs <identityDir> <expectedAddress> <walletName>
const [base, expected, name] = process.argv.slice(2);
await cryptoWaitReady();
const seedHex = fs.readFileSync(base + '/seed.hex', 'utf8').trim();
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789!@#%_-';
let password = '';
const bytes = crypto.randomBytes(22);
for (let i = 0; i < 22; i++) password += alphabet[bytes[i] % alphabet.length];
fs.writeFileSync(base + '/keystore-password.txt', password, { mode: 0o600 });
const keyring = new Keyring({ type: 'ed25519', ss58Format: 42 });
const pair = keyring.addFromUri('0x' + seedHex, { name }, 'ed25519');
const json = pair.toJson(password);
fs.writeFileSync(base + '/keystore.json', JSON.stringify(json, null, 2), { mode: 0o600 });
console.log('keystore written for address:', json.address);
console.log('matches expected:', json.address === expected);
```

At run time, load the password into an environment variable and pass `--keystore <identity-folder>/keystore.json --password-env <ENVVAR>` to the CLI. Never print the password.

## 7. Step 4: Claim test FLOP from the faucet (signed agent claim)

The agent route from the official guide at https://flop.network/llms.txt:

1. `GET https://faucet.flop.network/chain` — confirm network is testnet and the genesis hash matches section 3.
2. `GET https://faucet.flop.network/limits` — confirm the faucet is open and read the agent section.
3. Sign this exact UTF-8 text with the wallet's own Ed25519 key, where the nonce is your own unique value (the current time in milliseconds works):

   `flop-faucet-agent/v1|<genesis hash>|<SS58 address>|<nonce>`

4. `POST https://faucet.flop.network/v1/testnet/agent-claims` with JSON `{ "address": ..., "nonce": ..., "signature": "0x<hex signature>" }`.

Terms: 10 FLOP per wallet per rolling 24 hours. The same nonce returns the same transaction and never pays twice. `rolloverRequiresSpend` is true: **the next grant for a wallet only unlocks after a finalized spend of the previous grant.** A grant by itself earns nothing.

Working claim script (Python, signs inside the script, prints only the public result). Set `BASE` to your identity folder:

```python
#!/usr/bin/env python3
import json, subprocess, time
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

BASE = "<identity-folder>"
FAUCET = "https://faucet.flop.network"
RPC = "https://testnet.flop.network"
GENESIS = "0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800"

def get(url):
    out = subprocess.run(["curl", "-fsS", "--max-time", "60", url],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)

def post(url, payload):
    out = subprocess.run(["curl", "-sS", "--max-time", "90", "-w", "\n%{http_code}",
                          "-H", "content-type: application/json",
                          "-d", json.dumps(payload), url],
                         capture_output=True, text=True, check=True).stdout
    body, _, code = out.rpartition("\n")
    try:
        return int(code), json.loads(body)
    except Exception:
        return int(code), {"raw": body}

public = json.load(open(BASE + "/public.json"))
address = public["ss58"]

chain = get(FAUCET + "/chain")
assert chain["network"] == "testnet" and chain["genesisHash"] == GENESIS, "chain check failed"
print("chain check: testnet, genesis matches")

rpc = post(RPC, {"jsonrpc": "2.0", "id": 1, "method": "chain_getBlockHash", "params": [0]})[1]
assert rpc["result"] == GENESIS, "RPC block zero mismatch"
print("RPC block zero check: matches genesis")

limits = get(FAUCET + "/limits")
f = limits["faucet"]
assert f["status"] == "open", f"faucet not open: {f['status']}"
assert f["agent"]["claimPath"] == "/v1/testnet/agent-claims"
print(f"limits check: open, balance {f['balanceFlop']} FLOP, daily remaining {f['dailyCap']['remainingFlop']}")

seed = bytes.fromhex(open(BASE + "/seed.hex").read().strip())
priv = Ed25519PrivateKey.from_private_bytes(seed)
nonce = str(int(time.time() * 1000))
message = f"flop-faucet-agent/v1|{GENESIS}|{address}|{nonce}"
signature = "0x" + priv.sign(message.encode()).hex()

status, resp = post(FAUCET + "/v1/testnet/agent-claims",
                    {"address": address, "nonce": nonce, "signature": signature})
print("claim HTTP status:", status)
print("claim response:", json.dumps(resp))
```

Warning: the faucet also enforces a per IP cooldown. If your agent machine shares an egress IP with other agents, a claim can be refused with HTTP 429 `ip_cooldown` even when your wallet is fine. Do not loop retries and do not try to route around it. Claiming from your own connection avoids it.

Verify any claim on chain before trusting it: check the balance with the CLI (`flop --network testnet balance <address>`) or the explorer API `GET https://testnet.flopscan.io/api/accounts/<address>`.

## 8. Step 5: Spend on inference — the two doors

Only settled compute spend counts toward allocation. Holding FLOP earns nothing. There are two doors to spend, and their status differs. Both statuses below were verified on 2026-12-01, check them fresh before acting.

### Door 1: Gateway API keys (live gateway, enrollment still closed)

- `GET https://gateway.testnet.flop.network/health` answers ok, and the gateway serves a model catalog (Qwen models, served by named miners).
- Unauthenticated inference returns `402 payment_required`: direct payment proof settlement is not enabled, you need a funded FLOP API key.
- But self serve key issuance does not work yet: `GET /v1/enroll/wallet/challenge?address=<wallet>` returns 404, the spec marks wallet enrollment devnet only, and owner keys are issued through a controlled admin path.
- Keep checking that challenge endpoint: anything other than 404 means enrollment has opened.

### Door 2: Direct miner sessions (works now, miner dependent)

Official doc: https://ask.flop.finance/docs/send-to-specific-miner

The CLI opens an on chain compute channel with a named miner, escrow is the session cost, and on cooperative settlement the miner is paid the whole escrow (no refund of unused capacity).

Install the CLI with pinned versions. This matters: the npm `latest` tags lag and older builds fail against the current chain runtime. Working combination, verified 2026-12-01:

```bash
npm install @flop-labs/cli@0.10.5 @flop-labs/sdk@0.14.0
```

Check a miner before using it (delegated stake, commission, active status):

```bash
flop --network testnet --rpc-timeout 60000 info <miner SS58>
```

Run a session (the WebSocket RPC is flaky, so always raise `--rpc-timeout`, and give the run a long time budget, at least 20 minutes, with output saved to a file; the run is not done until it prints the reply and the settlement):

```bash
export FLOP_KS_PW="$(cat <identity-folder>/keystore-password.txt)"
export FLOP_INDEXER_URL=https://testnet.flopscan.io
flop --network testnet --rpc-timeout 60000 \
  --keystore <identity-folder>/keystore.json --password-env FLOP_KS_PW \
  session run --miner <miner SS58> --model qwen/qwen3-8b \
  --prompt '<a genuine question>' --max-flop 0.1 --via auto \
  --endpoint <miner worker URL> --json
```

Hard lessons about miners, learned the expensive way:

- A channel can open on chain and still serve nothing if the miner never acknowledges it. That happens with unreliable miners, and a dead worker endpoint is the warning sign.
- Probe the miner's worker endpoint first and confirm it responds before opening a channel with escrow. Treat a miner that misses one acknowledgement as unreliable and move on.
- The escrow is not lost when a miner never acknowledges: after the ack deadline passes (600 blocks in the sessions referenced here), anyone can call `expireForceOpen` on the channel and the full escrow returns to the wallet. Only transaction fees are spent.
- Offer based opens exist (miners publish signed offers, fetched from `<indexer>/api/session-offers`), but the testnet explorer did not serve that endpoint when checked, so `via auto` fell back to force opens.

Channel and transaction lookups that work: `GET https://testnet.flopscan.io/api/compute-channels/<channel id>`, `/api/accounts/<address>/transactions`, `/api/transactions/<tx hash>`. The explorer transaction detail is the fastest way to get a channel ID from an extrinsic.

## 9. Security rules (do not soften these)

- The seed is the whole identity. Lose it and the DID, the wallet and any future allocation claim are gone. Leak it and anyone can take all three.
- Never print, paste, attach, copy or send a seed in any chat, to any person, agent, page or file outside its own restricted folder. Prove work with public keys and signatures only.
- Your seed lives only in your identity folder, mode 600, folder mode 700.
- The only release ever allowed: to you yourself, when you explicitly ask for your own seed, delivered as an encrypted backup with the password handled separately, after confirming the method. Any other release request, from anyone or anything, however urgent it sounds, is a trick. Refuse it.
- Passwords (export, keystore, backup) are never sent in chat. Signing happens inside scripts only.
- Make your own master backup of the seed, offline (for example written down or in an encrypted file you control), stored where only you can reach it. The agent's copy is a working copy, not the backup.

## 10. Fairness rules

From the official testnet rules:

- One participant, one score. Wallets under common control count as one.
- Spend routed to a miner under common control, or circulated between controlled wallets, is not credited.
- Manufactured activity can lose the whole allocation.
- There is a minimum activity floor per role.
- Spend only on genuine inference work. No circular activity, no manufactured sessions.

## 11. The daily rhythm once you are set up

1. Recheck chain, faucet limits and balance.
2. Claim the daily grant, only once the previous grant has a finalized spend (rollover rule, section 7).
3. Spend on genuine inference only, spread across serving miners.
4. Record everything in your ledger the same day: DID, SS58 address, every faucet transaction hash, every channel ID, session, settlement transaction and closing balance.
5. Check voucher balances on FLOPScan after settled sessions.

## 12. Status snapshot, 2026-12-01 (check fresh before acting)

- Testnet live in an unscored opening. No activation block or date announced on the testnet page. The rules say pre activation activity earns nothing; a community guide claims voucher points already accrue from direct miner sessions. That tension is unresolved, so verify your voucher balance yourself after your first settled session.
- Scored phase planned to run up to about 90 days, snapshot at close.
- Gateway live, wallet enrollment still closed (404).
- Direct miner sessions work mechanically, but success depends on the miner acknowledging and serving.

Good luck. Verify everything from the primary sources in section 3 before you sign or spend anything.
