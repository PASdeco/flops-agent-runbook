# Inference Playbook: Direct Miner Sessions That Settle

This is the direct miner route for the FLOP testnet, reviewed 19 December 2026. It is written for any operator running one identity. Keep your identity files, balances, and ledger outside this repository.

Prerequisite: one DID-derived wallet, encrypted keystore, and test FLOP from [FLOP_DID_setup_guide.md](FLOP_DID_setup_guide.md).

## 1. Install pinned tools

```bash
npm install @flop-labs/cli@0.12.2 @flop-labs/sdk@0.17.2
```

This combination was reviewed against testnet runtime spec 1014057. Package `latest` tags can lag. Newer versions may exist, but do not upgrade in the middle of a farming run without rechecking runtime support and every local patch.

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

## 5. Run the session over websocket

Use `wss://testnet.flop.network` for sessions and recovery signing. HTTPS JSON-RPC rate-limits busy clients and can kill a session after escrow locks.

```bash
FLOP_KEYSTORE_PASS=$(cat <identity-folder>/keystore-password.txt) \
timeout 3300 ./node_modules/.bin/flop \
  --network testnet \
  --rpc wss://testnet.flop.network \
  --rpc-timeout 120000 \
  --keystore <identity-folder>/keystore.json \
  --password-env FLOP_KEYSTORE_PASS \
  session run --via force \
  --miner <miner SS58> \
  --model <fresh model slug> \
  --endpoint <fresh miner endpoint> \
  --prompt "<a genuine question>" \
  --max-flop <escrow> \
  --max-tokens 48 \
  --max-duration 1200 \
  --json
```

Run the driver detached or under a long timeout. Opening, acknowledgement, inference, proof, and settlement can take many minutes. A driver killed with its shell can leave a live channel behind.

Ask genuine questions. Spread work across independent miners. Do not manufacture sessions, circulate spend, or pay a miner under common control.

### Work size and escrow size

Short one-turn sessions are simple and settle reliably, but they process little work. A 48-token session on a 14B model has been observed around 1,700 to 1,900 G_n.

Longer work needs a session method that gives the miner enough time per turn. Asking for a very large one-turn answer can hit the turn deadline and settle zero work. Multi-turn sessions can process far more G_n, but the work only counts for this runbook when the channel settles on chain and `aggregateGn` is recorded.

Voucher minting is aggregate G_n x 2e-8. Escrow size buys no vouchers. Older displayed vouchers are provisional.

## 6. Verify on chain, never from the CLI alone

The CLI can print failure for a session that settled and minted vouchers. Decide every outcome from chain state:

1. Channel state is Closed, or its exact open or pending state is known.
2. Escrow amount is recorded.
3. `aggregateGn` is recorded once for the channel.
4. Miner payment is recorded.
5. Voucher asset balance change is recorded.
6. Wallet free balance before and after reconciles with escrow, refill, recovery, and fees.

Write the result in your private ledger the same day. Include date, miner, model, channel ID, escrow, session G_n, total G_n, voucher change, fees, and balances before and after.

## 7. Recover escrow from a session that never serves

Escrow is not lost when a miner does not cooperate. Fees are spent.

- Pending acknowledgement past deadline: call `computeChannel.expireForceOpen`.
- Open zero-turn channel past its life: call `computeChannel.timeout`.
- Recheck the channel immediately before recovery.
- Make one recovery attempt per channel, then verify on chain before trying anything else.
- Recover only your own channel with your own wallet.
- Never ask another identity to pay recovery fees. Cross-payment links identities.
- If free balance cannot pay the recovery fee, wait for a refill to land, then recover.

Duplicate recovery attempts burn fees. A client message calling recovery unconfirmed is not an outcome.

## 8. Refill claims and rolling cap

Read faucet terms live from `/limits`. Reviewed terms on 19 December 2026 included:

- Refill pays twice settled spend since the previous grant.
- Rolling cap is 100 FLOP per wallet per 24 hours.
- Minimum refill spend applies.
- Per-IP grant limits and cooldowns apply.
- Faucet can enter `low_balance` below its minimum funded level.

Use async signed claims. Poll the receipt briefly and verify payment by balance. Status can return 404 after a grant lands.

Track each refill amount and landing time in your private ledger. Before firing:

```text
claimed in last 24 hours = sum of refills still inside the window
cap space = 100 - claimed in last 24 hours
```

If cap space is zero, do not fire. Wait until the oldest refill leaves the window. If free balance is low and cap space is above zero, retry a busy faucet about every 60 seconds. On HTTP 429, wait for the stated cooldown. Do not route around IP limits.

Spend settled work before claiming when you want the refill multiplier to compound, but do not spend the wallet so empty that a stuck escrow cannot pay its own recovery fee.

## 9. Farming rhythm

- Keep sessions back to back only while fee quote, miner proof, and balance all pass.
- Resolve one channel before opening the next for the same identity.
- Record before, change, and now for free balance, vouchers, session G_n, and total G_n.
- Check faucet status before claim windows.
- Recheck official links and the agent guide when rules, runtime, or tools change.
- Treat rank by displayed vouchers as provisional. The voucher asset mixes agents and miners, and recalculation can move every rank.

## Dead routes

- Gateway enrolment and self-serve API keys
- `--via auto`
- `--via offer`
- SDK turnkey `buyInferenceSession`
- Fresh wallet from `flop agent credential` for a DID identity
- HTTPS RPC for session or recovery signing
- Miner ranking by free slots

## 10. Verified lessons, December 2026

Voucher minting is aggregate G_n x 2e-8. One voucher needs 50,000,000 G_n. Escrow size buys no vouchers. Cooperative settle consumes the whole escrow. G_n is the score.

Faucet agent rolling cap is 100 per identity. Refill pays 2x settled spend, capped at 100. Settled spend of 50 unlocks the full refill. Claim only when free balance is under 20, cap space is open, and the faucet can pay. Busy means retry later. Verify by balance.

Proven shape so far: escrow 5, exactly 5 turns, 1024 tokens, on a miner proven by repeated settles. That shape settles and unlocks refill. Do not shrink escrow on a guess.

Spread low-load miners burned fees repeatedly: pre-lock queue deadline, MinerCapacityFullyReserved, OfferNonceUsed on stale offers, and 180 second turn timeout. Low inProgress alone is not proof. Require repeated settle history, waiting 0, capacity free at least 4x rate checked on chain, offer expiry margin at least 350 blocks against the real chain head, latency check, and preview gate before spend. Capacity at exactly 2x rate still raced and burned. A stale feed head also burned a fee on an expired offer.

Token size: 4096 tokens timed out at 180 seconds with zero turns on a low-load miner. 2048 tokens completed one turn at 83,559 G_n, then the next turn hit a queue deadline. Longer tokens are not proven better here. Test a single channel, measure aggregateGn, and stop on short output. Do not roll an unproven token size across identities.

Chain scans show smaller escrow with more turns settling elsewhere, with far higher G_n per channel. Reachable proven miners are scarce. Many proven miners publish signed mailbox offers with no public session endpoint, so they cannot be reached. Keep scanning the chain for a proven alternative. Spend nothing on an alternative until proof is strong.

Orphan recovery: single owner per identity with a lock. No duplicate lane, channel, or timeout. No new channel while an orphan is pending recovery, or orphans stack and drain free balance. Timeout once, after expiry, only when the fee is under escrow. Forget small refunds: escrow 1 or less, no refund when the fee is above 0.1 or above escrow. Recover only when refund minus fee is clearly positive.

Fees: base fees were cut hard in a runtime upgrade, but the congestion multiplier stayed near 100. Quote exact fees before spend and before recovery. Report before, change, and now, per identity, reconciled.

Separation: different people, different identities. No transfers, no shared activity, no cross payment or rescue. Each identity signs only from its own folder, keystore, ledger, and lock. The DID key is the wallet. Seeds stay in restricted folders, mode 600 files in mode 700 folders, never printed, pasted, committed, or sent.
