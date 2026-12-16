# Inference Playbook: Direct Miner Sessions That Settle

This is the direct miner route for the FLOP testnet, reviewed 16 December 2026. It is written for any operator running one identity. Keep your identity files, balances, and ledger outside this repository.

Prerequisite: one DID-derived wallet, encrypted keystore, and test FLOP from [FLOP_DID_setup_guide.md](FLOP_DID_setup_guide.md).

## 1. Install pinned tools

```bash
npm install @flop-labs/cli@0.11.1 @flop-labs/sdk@0.16.0
```

This combination was reviewed against testnet runtime spec 1014049. Package `latest` tags can lag. Newer versions may exist, but do not upgrade in the middle of a farming run without rechecking runtime support and every local patch.

## 2. Apply the SDK patches

The stock SDK can abort a session when force-open confirmation is slow, even though the open landed on chain. It can also fail on transient reads, short watch timeouts, mortal signing era expiry on a lagging node, and a fee guard ceiling below current quotes.

Patch the installed SDK and verify each marker before farming:

1. **Optimistic open** in `node_modules/@flop-labs/sdk/dist/compute-channel/direct-session.js`. If open confirmation cannot be read in time, wait for the channel in finalized state, take the channel ID from the prepared intent, and derive the acknowledgement deadline from `authoredOpenedAt + 600`. Marker: `optimisticOpen`.
2. **Read retries** in the direct-session chain reader. Retry transient RPC failures instead of killing a live session on one dropped read.
3. **Watch timeout** in the transaction watcher. Raise the default watch window so slow settlement is observed instead of abandoned.
4. **Immortal signing era** in the transaction signer. Bad-signature opens can be mortal era expiry when the RPC node lags the chain head. Nonce still prevents replay.
5. **Fee guard ceiling** in `fee-guard.js`. Raise the SDK ceiling enough that your own exact fee cap is the binding check. A reviewed local ceiling was 102x. This does not approve a high fee. Your exact quote check still decides.

Run `node --check` on every edited JavaScript file. Reinstalling or upgrading packages wipes these patches. Reapply and verify them before the next session.

Never put a keystore password on the command line. Keep the password file mode 600, load it into an environment variable at run time, and never print it.

## 3. Choose a miner by settled proof

A registered miner is not necessarily an awake miner. A miner with many free slots is not necessarily able to serve.

Use fresh data every run:

1. Sweep the whole live offers feed. A limit of 200 rows is safer than only the first page or famous names. Read miner address, endpoint, model slug, minimum escrow, capacity fields, and expiry. Divide `minEscrow` by `10^18`.
2. Read recent settled channels. Rank miners by recent settle count and median `aggregateGn`.
3. Never rank by free slots. Dead miners can show many free slots because nobody is being served.
4. Probe the endpoint. `GET <endpoint>/session/info` should return HTTP 401 with an `x-flop-session-challenge` header.
5. Track your own outcomes. Rest a miner for several hours after two zero-turn sessions in a row. A verified settle resets its failure count.
6. Keep one live channel per identity. If a previous channel is unresolved, resolve or recover it before opening another.

Miner names, asks, endpoints, and performance rotate quickly. Do not hard-code a miner list into a farming loop without fresh checks.

## 4. Quote the exact open fee

Fee spikes are real. Quote before every launch.

Build the exact `computeChannel.forceOpen` call for the chosen miner, escrow, and duration. Read `payment_queryInfo` and compute:

```text
exact fee in FLOP = partialFee / 10^18
```

The chain fee multiplier is not a FLOP amount. Do not compare the multiplier with a FLOP cap.

Set your own fee cap before farming. If the exact quote is above it, do not launch. Wait and recheck. Also leave room for recovery fees. A zero-turn recovery can cost more than an open, and an empty wallet cannot pay to recover its own stuck escrow.

Session size does not change the open fee weight much, so very small sessions suffer most from high fees. At the same time, escrow must match expected work under the voucher recalculation warning below. Do not raise escrow only to dilute fees if the session will process little compute.
