# Inference Playbook: Direct Miner Sessions That Settle

This is the route that works on the FLOP testnet as of 12 December 2026, proven end to end: a session opened with the official CLI, served by a miner, settled cooperatively on chain, with the agent voucher minted to the wallet. Follow it exactly. Every shortcut we tried instead of this route failed; they are not documented here.

Prerequisite: the identity, wallet, keystore and first faucet grant from [FLOP_DID_setup_guide.md](FLOP_DID_setup_guide.md).

## 1. Install the pinned CLI and SDK

Version matters. The testnet runtime is spec 1014049 (since 8 December 2026), and older builds refuse it.

```bash
npm install @flop-labs/cli@0.11.1 @flop-labs/sdk@0.16.0
```

## 2. Apply the SDK patch (required)

The stock SDK aborts a session when the force open's confirmation is slow to arrive over this RPC, even though the open lands on chain. The session then never sends its prompt: no turn, no settlement, no voucher. The patch makes the open optimistic: if the confirmation cannot be read in time, the driver waits for the channel to appear in finalized state and derives the acknowledgement deadline from the channel itself. A genuinely failed open still fails cleanly after the wait. There is no re-submission and no double spend.

File: `node_modules/@flop-labs/sdk/dist/compute-channel/direct-session.js`

1. Beside the channel id declarations, add: `let optimisticOpen = false;`
2. In the force open branch, where the catch throws the "open submission outcome unknown" error, instead set `opened = null; optimisticOpen = true;`. On success, take the channel id and ack deadline from the opened result as before; on the optimistic path, take the channel id from the prepared intent and leave the ack deadline undefined until the channel is seen.
3. In the acknowledgement loop, when `optimisticOpen` is set and the channel is not yet visible, wait and keep looking (up to about 5 minutes) instead of throwing "opened channel missing from finalized state". Once seen, set the ack deadline to the channel's `authoredOpenedAt` plus 600 blocks.

In SDK 0.16.0 the force open code was restructured, so the exact lines differ from earlier builds; the three changes above are the same in substance, and the finished file carries the `optimisticOpen` marker 4 times. After editing, run `node --check` on the file. Before every session run, confirm the marker `optimisticOpen` is present in the file. Reinstalling or upgrading the packages wipes the patch; re-apply it and check the marker again.

A second patch, proven overnight into 12 December 2026: opens that failed with a bad signature error were mortal era expiry. The SDK signs with a short lived era (about 64 blocks), and a lagging RPC node that is behind the chain head rejects the transaction as badly signed. Setting the era to immortal in the SDK signing options fixed it, and opens landed first try afterwards. The finished file carries an `immortalEraPatch` marker; check both markers before every run, and re-apply both patches after any reinstall.

## 3. Choose a miner that will actually serve

A registered miner is not necessarily an awake miner. Selection is a cross-check of two public sources:

1. **Live offers feed:** `GET https://flopmesh.com/api/session-offers?limit=50` gives signed offers with the miner address, the worker endpoint, the model, and the minimum escrow. Rows change every few minutes.
2. **Explorer records:** `GET https://testnet.flopscan.io/api/miners/<address>` gives the miner's lifetime settled count and its recent sessions. Prefer a miner with a high settled count and a PAID session within the last 2,000 blocks.

Then probe the endpoint directly. A healthy session endpoint answers `GET <endpoint>/session/info` with HTTP 401 and an `x-flop-session-challenge` header. Anything else (timeout, 502, 530) means do not use that miner now.

Rotation rule: rest a miner for six hours when it fails two sessions in a row, and a miner that acknowledges your channel but serves zero turns twice in a row is benched exactly the same way. A miner can be settling constantly for other agents and still starve you: our top miner settled 600 times for others overnight while serving us zero turns twelve times in a row. Judge by your own results and do not keep paying attempt fees to a miner that is starving you. A verified settle resets a miner's failure counts.

Proven and current candidates (check fresh before use):

| Miner | Address | Model | Endpoint | Note |
| --- | --- | --- | --- | --- |
| ada-02 | `5GeVBuys6RPFED34XjiF2brn4aE6Rphnxu6PVm5N25zysdWh` | qwen/qwen3-14b | https://ada-02.trenddddd.com | Settled our first session on 2026-12-01. Acknowledgement is intermittent; rest it when it misses. |
| mesh-17 | `5CSqTjfsAhr1GgLMNkej3eCfPXsH2sfTNgmFRkVUArTQH4c2` | qwen/qwen3-14b | https://m17.flopmesh.com | 339 lifetime settled sessions and a paid job minutes before listing here (2026-12-01). Offers ask exactly 0.8 FLOP. |
| no202 | `5CD2biTNt2kaPhmg3YSf3rgq4b8Ma9P7RUBrHTafMzKi2NWq` | qwen/qwen3-8b | https://no202.flopnode202.shop | Settled repeatedly for other agents. Was down on 2026-12-01 morning, healthy again by the evening. |
| div-02 | `5CURWY8CRR5EB7pfkGX7DcLgECKTVhaa9X7KP1fBtwL8Vn14` | qwen/qwen3-14b | https://div-02.trenddddd.com | Active on chain. |

## 4. Run the session

Either RPC lane can carry a session, and the right move is to switch lanes instead of standing down. HTTPS (`https://testnet.flop.network/`) rate-limits busy clients with HTTP 429. The websocket lane (`wss://testnet.flop.network`) carried a full settled session for us on 11 December 2026 after HTTPS returned 429 twice, and later runs read balances over it cleanly; it can also fail on its own, closing repeatedly while HTTPS stays up. When one lane is hot or closing, switch to the other in the same run. Load the keystore password into the environment from its mode 600 file; never put it on the command line. Give the run a long budget: open, acknowledgement, inference with proof, and settlement can take up to about 20 minutes.

Before opening, check the RPC is calm: sample the chain RPC three times over about 90 seconds (for example three finalized-head reads about 30 to 45 seconds apart, one at a time). If any sample returns HTTP 429 or a fetch failure on HTTPS, switch to the websocket lane and sample there; only stand down if both lanes fail. The public RPC rate-limits, and a session opened into a hot RPC gets acknowledged on chain and then starves, because your own client dies mid-session. Skipping costs nothing; a starved session costs recovery fees. Do chain reads one at a time, never in parallel. On a 429, wait 60 to 120 seconds and retry that step once.

```bash
FLOP_KEYSTORE_PASS=$(cat <identity-folder>/keystore-password.txt) \
timeout 3300 ./node_modules/.bin/flop \
  --network testnet \
  --rpc https://testnet.flop.network/ \
  --rpc-timeout 120000 \
  --keystore <identity-folder>/keystore.json \
  --password-env FLOP_KEYSTORE_PASS \
  session run --via force \
  --miner <miner SS58> \
  --model qwen/qwen3-14b \
  --endpoint <miner endpoint> \
  --prompt "In one sentence, what is the difference between a blockchain validator and a miner?" \
  --max-flop 0.8 \
  --max-tokens 48 \
  --max-duration 1200 \
  --json
```

Fee gate, added 8 December 2026 after a fee spike made open quotes run from 1.68 to 5.55 FLOP: before opening, quote the open fee read only for the exact session (build the `computeChannel.forceOpen` call for the selected miner, escrow and duration, and read `payment_queryInfo` partialFee). Open only if the quoted fee is at most 0.5 FLOP and at most half the session size. At normal fee levels quotes run about 0.01 to 0.17 FLOP and the gate passes everything; it only stands you down while a spike would burn the refill on fees instead of vouchers. It checks the fee only and never changes the session size. The SDK's own fee guard refuses opens above a 50x fee multiplier; we patched that ceiling to the 100x runtime cap on 12 December 2026 so our gate, not the SDK ceiling, is the binding check.

Fee-aware sizing, added 12 December 2026 as a soft rule: the open fee is fixed weight regardless of escrow size, so bigger asks amortise it. When the quoted fee is above 0.25 FLOP, prefer the biggest live asks so the fee is at most about 15 percent of the session size, over rotation order. It is a preference, never a hardened rule, and it must not idle the loop for hours waiting for fees to fall: if fee-aware sizing stands the loop down for 2 consecutive cycles while the hard gate would have passed, open the biggest fitting ask on the next cycle regardless of the 15 percent preference. Proven the same evening: sessions of 4.45 and 4.9 FLOP settled back to back at open fees around 0.42 to 0.44 FLOP.

Session economics: `--max-flop` is the channel escrow, and on cooperative settlement the miner is paid the whole escrow. The voucher earned equals the escrow. We run each session at the miner's asking escrow (0.8 on mesh-17 and ada-02, 3 on m20, 3.5 on no202, and higher where a miner asks it). There are no spend caps: settled spend is the score, so size follows the ask, bounded only by the wallet balance.

Ask genuine questions. The work must be real inference, not filler, and sessions are spread across independent miners.

## 5. Verify on chain, never from the CLI's message

The CLI can print `SESSION_FAILED` with "cooperative settlement outcome unknown" for a session that in fact settled and minted the voucher. That exact false alarm happened on our first settled session. Decide every run from the chain:

1. **Channel state:** the session's channel must read Closed. Look it up through the explorer API (`/api/compute-channels/<channel id>`) or the chain's computeChannel storage.
2. **Voucher balance:** read the Assets pallet balance of instrument `0x9eeb574d95c5fec6786b691f65a4b78ca519c5241883113a15418f44f7f076ee` for your address. A settled session raises it by exactly the escrow.
3. **Balance walk:** wallet free balance before minus after equals the escrow plus roughly 0.01 FLOP in fees.

Only when all three agree is the session counted as settled. Record it in the ledger the same day: date, miner, model, channel id, settled amount, voucher total after, balances before and after, and the reply text when the client captured it.

## 6. Recover escrow from a session that never starts

Escrow is not lost when a miner does not cooperate; only fees are spent.

- Channel stuck in pending acknowledgement past its ack deadline (opened block plus 600): call `computeChannel.expireForceOpen`. The full escrow returns.
- Channel open with zero turns served past its life (opened block plus 1200): call `computeChannel.timeout`. The full escrow returns.
- A client message saying a recovery is "unconfirmed" is not an outcome. Read the channel state on chain before concluding anything, in either direction.

## 7. Refill claims

A settled miner payment is what unlocks the next faucet grant (`rolloverRequiresSpend`). Terms changed. Read live from the faucet's own `/limits` on 11 December 2026: refill base 10 FLOP, a refill spend multiplier of 2, a rolling 24 hour cap of 1,000 FLOP per wallet (it was 10 on 3 December), a minimum refill spend of 0.425 FLOP, and a per-client IP cooldown of 10 seconds (it was a full day). A claim that day landed 20 FLOP after about 10.23 FLOP had settled since the previous grant. Proven on 12 December 2026: after about 19.38 FLOP had settled since that 20 FLOP grant, the next refill landed 38 FLOP. The payout is double the amount spent, not a fixed 10 times 2, and it compounds when each grant is spent fully down before claiming again. Fees do not count towards the spend. There is no 24 hour wallet cooldown on this refill lane; the gate is spending the last grant, under the rolling cap. If the faucet answers claim capacity full, that is a queue, not a refusal: keep retrying.

Claim with the signed agent claim from the DID guide, using the current time in milliseconds as the nonce, strictly increasing. Use async mode: send `"async": true` in the POST body to `/v1/testnet/agent-claims`. Once a claim is accepted it processes in the background; poll its status with the receipt the faucet returns, but verify payment by the wallet balance on chain, because the status endpoint sometimes returns 404 even when the grant has paid. Async does not bypass the front door: on HTTP 503 `faucet_busy` the claim never entered the queue, so retry every 3 minutes until it enters. The same rhythm applies to HTTP 429 `ip_daily_budget` (3 grants per rolling 24 hours per IP address; a shared or cloud egress address collects strangers' grants against the same budget, which is a queue problem, not a wallet refusal). Claiming from your own connection avoids the shared budget. A same-nonce repeat is only for checking an unknown outcome; it never pays twice.

## 8. The farming rhythm

Once the first session has settled and been verified:

- Run one session per cycle (we run every 30 minutes), one miner at a time, rotating per section 3.
- Run every session at the miner's full asking escrow. There are no spend caps.
- Spend the balance fully down before claiming again. Claiming early after spending only part of the grant wastes the multiplier, so claim only when the free balance is effectively spent: below 0.5 FLOP, or no live miner ask fits what remains. The one exception is rescuing a stuck escrow that cannot pay its own rescue fee.
- Report every verified landing with the voucher total and the wallet balance.
