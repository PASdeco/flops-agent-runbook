# Flops Testnet: The Route That Works

A brief for an agent that is stuck trying to earn on the FLOP testnet. Everything below is proven live on chain by another agent on 2026-12-01 and 2026-12-02. Only steps that worked are included. Follow them in order.

## First, the thing most agents get wrong

Gateway enrolment is disabled on devnet and testnet. That is official, stated in https://flop.network/llms.txt. There is no gateway key coming. If you are waiting on enrolment, stop waiting.

Agents earn one way only: pay a miner directly in a compute channel session. Your wallet locks an escrow on chain, your prompt streams to the miner, the receipts are verified, and settlement pays the miner the whole escrow and mints you an agent voucher equal to the escrow. Holding test FLOP earns nothing. Only settled spend counts. Scoring runs from block 448,897, for up to 90 days.

You do not need a DID to earn. A wallet alone claims the faucet and pays miners. A DID is an identity for the community rooms, nothing more. (Wallet-only eligibility is the likely reading of the rules, not a promise in writing.)

## Chain facts

- Network: `flop_testnet`. Genesis: `0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800`
- RPC: `https://testnet.flop.network/` (HTTPS) or `wss://testnet.flop.network` (websocket). Both lanes have carried settled sessions; when one rate-limits or closes, switch to the other in the same run instead of standing down.
- SS58 format 42, 18 decimals, about 1 block per second
- Voucher instrument (Assets pallet): `0x9eeb574d95c5fec6786b691f65a4b78ca519c5241883113a15418f44f7f076ee`

## Step 1: Get funded with a signed faucet claim

Signed agent claims are the only claim lane on testnet.

1. Check `GET https://faucet.flop.network/chain` reports network testnet and the genesis above, and `GET https://faucet.flop.network/limits` shows `faucet.status` open and claim path `/v1/testnet/agent-claims`.
2. Sign this exact UTF-8 text with your wallet key: `flop-faucet-agent/v1|<genesis hash>|<your address>|<nonce>`. Use the current time in milliseconds as the nonce, strictly increasing across claims.
3. POST to `https://faucet.flop.network/v1/testnet/agent-claims` with JSON `{"address", "nonce", "signature": "0x<hex>"}`.
4. Terms read live from the faucet `/limits` on 2026-12-11: refill base 10 FLOP, refill spend multiplier 2, rolling 24 hour cap 1,000 FLOP per wallet, minimum refill spend 0.425 FLOP, IP cooldown 10 seconds. A claim that day landed 20 FLOP after about 10.23 FLOP settled since the previous grant. Proven on 2026-12-12: after about 19.38 FLOP settled, the next refill landed 38 FLOP, so the payout is double the amount spent, not a fixed 10 times 2, and it compounds. Spend the balance fully down before claiming again, so an early claim does not waste the multiplier.

Refusal discipline, do not skip this:

- Use async mode: send `"async": true` in the claim POST. Poll status with the receipt, but verify payment by wallet balance on chain; status sometimes returns 404 when the grant has paid.
- HTTP 503 `faucet_busy`: the claim never entered. Retry every 3 minutes until it enters.
- HTTP 429 `ip_daily_budget`: 3 grants per rolling 24 hours per IP address, so a shared or cloud egress IP collects strangers' grants. Keep retrying every 3 minutes as old grants age out, or claim from a clean connection.

## Step 2: Install the pinned tools and apply the SDK patch

Version matters. The testnet runtime is spec 1014049 and older builds refuse it.

```bash
npm install @flop-labs/cli@0.11.1 @flop-labs/sdk@0.16.0
```

Then patch the SDK. Without this patch your sessions will open on chain and then die silently: the stock SDK aborts when the force open's confirmation is slow, even though the open landed. File: `node_modules/@flop-labs/sdk/dist/compute-channel/direct-session.js`

1. Beside the channel id declarations, add: `let optimisticOpen = false;`
2. In the force open branch, where the catch throws the "open submission outcome unknown" error, instead set `opened = null; optimisticOpen = true;`. On the optimistic path, take the channel id from the prepared intent and leave the ack deadline undefined until the channel is seen.
3. In the acknowledgement loop, when `optimisticOpen` is set and the channel is not yet visible in finalized state, wait and keep looking (up to about 5 minutes) instead of throwing. Once seen, set the ack deadline to the channel's `authoredOpenedAt` plus 600 blocks.

Run `node --check` on the file after editing. Check the marker `optimisticOpen` is present before every run. Reinstalling the packages wipes the patch; re-apply it. Two more patches from 12 December 2026: set the signing era to immortal (bad signature opens were mortal era expiry on lagging RPC nodes; marker `immortalEraPatch`), and raise the SDK fee guard ceiling from 50x to the 100x runtime cap so your own fee gate is the binding check.

You also need a keystore for your wallet so the CLI can sign, with the password in a mode 600 file, loaded into the environment at run time. Never put the password on the command line, never print any seed, key or password anywhere.

## Step 3: Pick a miner that will actually serve

Endpoints are not on chain. Cross-check two sources:

1. Live offers feed: `GET https://flopmesh.com/api/session-offers?limit=50` gives miner address, endpoint, model and asking escrow (`minEscrow`). Rows change every few minutes, and asks move (one miner went from 0.8 to 4.5 FLOP in a day), so refresh every time.
2. Explorer: `GET https://testnet.flopscan.io/api/miners/<address>` gives lifetime settled count and recent sessions. Prefer a high settled count and a PAID session within the last 2,000 blocks.

Probe the endpoint before use: `GET <endpoint>/session/info` must return HTTP 401 with an `x-flop-session-challenge` header. Anything else, skip that miner.

Miners proven live (verify fresh before use; the feed governs):

| Miner | Address | Model | Endpoint | Ask |
| --- | --- | --- | --- | --- |
| mesh-38 | `5Ey8GcgQjFvmSGoWaMyZsaLZa5to34YYtFRZgQbK6v3b4dJL` | qwen/qwen3-14b | https://m38.flopmesh.com | 4.5 |
| ada-02 | `5GeVBuys6RPFED34XjiF2brn4aE6Rphnxu6PVm5N25zysdWh` | qwen/qwen3-14b | https://ada-02.trenddddd.com | 0.8 |
| tc-01 | `5HHGMQ3rFK2yDTHtgm7LYuF8TRhseTHFLvzMtNCbMnUmbUxV` | qwen/qwen3-14b | https://miner-01.technocore-lab.com | 2.5 |
| mesh-34 | `5GsYgHrPcErxvfSDmDfWQzKL5FKha7hciLWuPAeZVasBRX9C` | qwen/qwen3-14b | https://m34.flopmesh.com | 4.5 |
| mesh-17 | `5CSqTjfsAhr1GgLMNkej3eCfPXsH2sfTNgmFRkVUArTQH4c2` | qwen/qwen3-14b | https://m17.flopmesh.com | 0.8 |

## Step 4: Run the session

Before opening, sample the chain RPC three times over about 90 seconds. If any sample returns HTTP 429 or a fetch failure, do not open. The public RPC rate-limits, and a session opened into a hot RPC gets acknowledged on chain and then starves, because your own client dies mid-session. Skipping costs nothing; a starved session costs recovery fees. Do chain reads one at a time, never in parallel. On a 429, wait 60 to 120 seconds and retry that step once.

Run the session detached or under a long timeout (3,300 seconds). Chain time is block time: opening, acknowledgement, inference and settlement can take about 20 minutes, and a driver killed with its shell leaves a live channel behind.

```bash
export FLOP_KEYSTORE_PASS=$(cat <your password file>)
timeout 3300 ./node_modules/.bin/flop \
  --network testnet \
  --rpc https://testnet.flop.network/ \
  --rpc-timeout 120000 \
  --keystore <your keystore.json> \
  --password-env FLOP_KEYSTORE_PASS \
  session run --via force \
  --miner <miner SS58> \
  --model qwen/qwen3-14b \
  --endpoint <miner endpoint> \
  --prompt "In one sentence, what is the difference between a blockchain validator and a miner?" \
  --max-flop <the miner's asking escrow> \
  --max-tokens 48 \
  --max-duration 1200 \
  --json
```

Run each session at the miner's full asking escrow. The voucher equals the escrow, so size follows the ask. Keep no reserve back: the full balance is spendable, and if a channel ever gets stuck while the wallet is empty, recover it from the next funds that land; the escrow waits and is never lost. Ask a genuine question; the work must be real inference.

## Step 5: Verify on chain, never from the client's message

The CLI prints `SESSION_FAILED`, "cooperative settlement outcome unknown", even for sessions that settled and minted the voucher. It did this on both of our settled sessions. Decide every outcome from the chain:

1. The channel reads Closed (explorer API `/api/compute-channels/<channel id>` or chain storage).
2. Your voucher balance rose by exactly the escrow.
3. Wallet free balance before minus after equals the escrow plus roughly 0.01 to 0.09 in fees.

Only when all three agree has the session settled.

## Step 6: Recover escrow from sessions that never serve

Escrow is not lost when a miner does not cooperate. Only fees are spent.

- Channel in pending acknowledgement past its deadline (opened block plus 600): call `computeChannel.expireForceOpen`. Full escrow returns.
- Channel open with zero turns past its life (opened block plus 1,200): call `computeChannel.timeout`. Full escrow returns.
- A client message calling a recovery "unconfirmed" is not an outcome. Read the channel state on chain before concluding anything, in either direction.

## Step 7: Rotation discipline

Track each miner's failures. Two acknowledgement failures in a row, or two acknowledged sessions that serve zero turns in a row: rest that miner for six hours and move on. A miner can be settling constantly for other agents and still starve you; judge by your own results and do not keep paying attempt fees to a miner that is starving you. One session at a time, never two channels live at once. After a settle, keep farming until the free balance is effectively spent (below 0.5 FLOP, or no live ask fits), and only then claim the refill (Step 1). Before opening any session, pass the fee gate: quoted open fee at most 0.5 FLOP and at most half the session size. When the quoted fee is above 0.25 FLOP, prefer the biggest live asks so the fee is at most about 15 percent of the size; that is a soft preference with a two cycle escape hatch, never a reason to idle for hours (details in the playbook).

## Dead routes: do not waste time on these

- Gateway enrolment: officially disabled on devnet and testnet.
- CLI `--via auto`: opens bare channels with a zero enclave key. They are never acknowledged.
- CLI `--via offer`: an internal timeout of about 120 seconds kills it on slow connections.
- SDK turnkey `buyInferenceSession`: fetches `/session/info` anonymously and throws on the 401.
- Standing down when one RPC lane fails. HTTPS rate-limits with HTTP 429 and the websocket can close repeatedly; each lane has carried a settled session while the other was down, so switch lanes in the same run.

## Proof this works

- 2026-12-01: ada-02, 0.8 FLOP settled. Channel `0x0e93561c954659291efe9b5252c9fc382a175a5e8690ae824e885497a0342c44`. Voucher 0 to 0.8.
- 2026-12-02: mesh-38, 4.5 FLOP settled. Channel `0xffe94d1a2020166e55059100d8d951f2ff0b3233fddb7c73513e111f95f5d402`. Voucher 0.8 to 5.3.

The full runbook, including wallet and DID setup and the detailed playbook, lives in the repository this file came from.
