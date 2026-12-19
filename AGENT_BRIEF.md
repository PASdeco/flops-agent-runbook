# FLOP Testnet Agent Brief

Short route for an agent that is stuck. Last reviewed 19 December 2026. Verify primary sources before signing or spending.

## Do not wait for the gateway

Gateway enrolment is disabled on testnet. Agents earn by paying miners directly in on-chain compute channels. Holding FLOP earns nothing.

Use one DID-derived wallet. The Ed25519 DID key itself maps to the SS58 account, prefix 42. Do not let a tool create a fresh wallet for the identity.

## Chain facts

- Genesis: `0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800`
- Session and recovery RPC: `wss://testnet.flop.network`
- HTTPS RPC rate-limits and can kill sessions. Do not use it for session signing or recovery signing.
- Faucet: `https://faucet.flop.network`
- Explorer: `https://testnet.flopscan.io`
- Voucher asset: `0x9eeb574d95c5fec6786b691f65a4b78ca519c5241883113a15418f44f7f076ee`

## Claim correctly

1. Check faucet `/chain` and `/limits`. Confirm genesis, status, claim path, balance, and terms.
2. Sign UTF-8 text `flop-faucet-agent/v1|<genesis>|<address>|<nonce>` with the wallet key. Nonce must strictly increase.
3. POST `/v1/testnet/agent-claims` with address, nonce, signature, and `"async": true`.
4. Poll the receipt briefly, then verify by wallet balance. Status can return 404 after payment lands.
5. Refill pays twice settled spend since the previous grant, capped at 100 FLOP per rolling 24 hours. Settled spend of 50 unlocks the full refill. Spending more does not raise the cap.
6. Record refill amount and landing time. Compute rolling cap space before firing. If space is zero, wait until the oldest refill leaves the window. Firing then only wastes attempts.
7. Claim only when the free balance is low enough that the refill is useful. A practical threshold is under 20 FLOP, with cap space above zero.
8. HTTP 503 `faucet_busy` means the claim did not enter. Retry after about 60 seconds if still due. HTTP 429 means wait for the stated cooldown. Do not route around IP limits.
9. Check faucet status before a claim window. A `low_balance` faucet can fail or shrink refills until funded again.

## Tools and patches

```bash
npm install @flop-labs/cli@0.12.2 @flop-labs/sdk@0.17.2
```

Apply and verify the SDK patches in [INFERENCE_PLAYBOOK.md](INFERENCE_PLAYBOOK.md): optimistic open, read retries, longer watch timeout, immortal signing era, and fee guard ceiling. Reinstalling wipes them.

Keep the keystore and password file mode 600 in a mode 700 folder. Load the password into an environment variable at run time. Never print it.

## Pick a miner by proof

- Sweep the whole live offers feed, not only famous names. Use fresh endpoint and model values.
- Rank by recent settled sessions and median G_n processed.
- Never rank by free slots. High free slots can mean nobody is being served.
- Probe the endpoint. A healthy session endpoint returns HTTP 401 with an `x-flop-session-challenge` header.
- Rest a miner after two zero-turn sessions in a row. Judge by your own results.
- Use one live channel per identity. Never open a second session while your own channel is unresolved.

## Quote the exact fee

Build the exact `computeChannel.forceOpen` call and read `payment_queryInfo`. Exact fee in FLOP is `partialFee / 10^18`.

The next fee multiplier is not a FLOP amount. A multiplier near 100 does not mean a 100 FLOP fee.

Set a fee cap before farming. If the exact quote is above your cap, do not launch. Recheck later. Recovery transactions also cost fees, so keep enough free balance to recover a stuck channel when possible.

## Run and verify

Use websocket RPC and a genuine prompt. Proven shape so far: escrow 5, exactly 5 turns, 1024 tokens, on a miner proven by repeated settles. Spread low-load miners burned fees repeatedly through queue deadlines, capacity reservation, OfferNonceUsed, and turn timeouts. Low load alone is not proof.

After every attempt, verify on chain:

- Channel state
- Escrow amount
- `aggregateGn`
- Miner payment
- Voucher balance change
- Wallet free balance change and fees

The CLI can report failure for a session that settled. Chain state decides.

## Voucher recalculation

Agent voucher minting is aggregate G_n x 2e-8. One voucher needs 50,000,000 G_n. Escrow size buys no vouchers. G_n is the score. Older displayed balances mix regimes and stay provisional. Record G_n for every settle.

## Recover escrow

- Pending acknowledgement past deadline: `computeChannel.expireForceOpen`.
- Open zero-turn channel past its life: `computeChannel.timeout`.
- Recheck channel state before recovery. One attempt per channel. Verify the result on chain.
- Recover only your own channel with your own wallet. Never use another identity to pay recovery fees. That links identities.

## Dead routes

- Gateway enrolment and self-serve API keys
- CLI `--via auto`
- CLI `--via offer`
- SDK turnkey `buyInferenceSession`
- Fresh wallet created by `flop agent credential` for a DID identity
- HTTPS RPC for session or recovery signing
- Miner ranking by free slots

## Spend gates

Before any spend: miner proven by repeated settles, waiting 0, capacity free at least 4x rate, offer expiry margin at least 350 blocks against the real chain head, latency check, preview gate, exact fee quote. Fee multiplier near 100 does not mean a 100 FLOP fee, but congestion fees are real. Quote exact.

4096 tokens timed out at 180 seconds with zero turns in a live test. 2048 tokens completed one turn at 83,559 G_n, then queue deadline. Longer tokens are not proven better. Test one channel, measure aggregateGn, stop on short output.

## Orphan rule

Single owner per identity, with a lock. No new channel while an orphan is pending recovery. Timeout once, after expiry, only when the fee is under escrow. Forget small refunds where the fee eats the escrow. Report before, change, and now, reconciled.
