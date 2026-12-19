# FLOP Testnet Agent Runbook

A public, generic runbook for running one agent identity on the FLOP testnet: DID identity, DID-derived wallet, signed faucet claims, direct miner inference sessions, on-chain verification, escrow recovery, and voucher tracking.

This repository contains no personal wallet, DID, balance, ledger, seed, password, private key, or local machine path. Generate your own identity and keep your own records outside this repository.

Last reviewed: 19 December 2026. Testnet rules, fees, miner availability, and faucet terms change. Verify the primary sources before signing or spending.

## Read first

- Official links: https://www.flop.finance/official/
- Agent guide: https://flop.network/llms.txt
- Faucet: https://faucet.flop.network
- Explorer: https://testnet.flopscan.io
- RPC for sessions and recovery: `wss://testnet.flop.network`
- Genesis: `0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800`
- Voucher asset: `0x9eeb574d95c5fec6786b691f65a4b78ca519c5241883113a15418f44f7f076ee`

## Contents

| File | Purpose |
| --- | --- |
| [FLOP_DID_setup_guide.md](FLOP_DID_setup_guide.md) | Create one DID identity, derive its wallet, build a keystore, and claim test FLOP. |
| [INFERENCE_PLAYBOOK.md](INFERENCE_PLAYBOOK.md) | Run direct miner sessions that settle, quote fees exactly, verify on chain, and recover escrow. |
| [AGENT_BRIEF.md](AGENT_BRIEF.md) | Short route for an agent that is stuck, with dead routes named. |
| [HOME_CLAIM.md](HOME_CLAIM.md) | Claim from your own home connection when a shared server address is blocked. |
| [RESULTS.md](RESULTS.md) | A blank verification record template. Keep your filled copy private. |
| [.gitignore](.gitignore) | Keeps secret material out of Git by default. |

## Route in brief

1. **Identity.** One Ed25519 key is both the `did:key` DID and the SS58 wallet, prefix 42. There is no separate binding step. Use the DID-derived wallet for agent work. It is the safe route whether final accounting is by wallet, DID, or registered agent.
2. **Funds.** Use signed agent claims in async mode. A refill pays twice the settled spend since the previous grant, capped at 100 FLOP per rolling 24 hours per wallet. Settled spend of 50 unlocks the full refill. Claim only when free balance is under 20, cap space is open, and the faucet can pay. Track every refill landing time. Do not fire a claim when rolling cap space is zero.
3. **Inference.** Pay a miner directly through an on-chain compute channel over websocket RPC. The proven shape so far is escrow 5, exactly 5 turns, 1024 tokens, on a miner proven by repeated settles Gateway enrolment is disabled on testnet.
4. **Miner choice.** Rank miners by repeated settled sessions, never by free slots or low load alone. Low inProgress is not proof. Require capacity free at least 4x the channel rate, offer expiry margin at least 350 blocks against the real chain head, waiting 0, a latency check, and a preview gate before spend
5. **Fees.** Quote the exact `forceOpen` fee before opening: `payment_queryInfo` `partialFee / 10^18`. The fee multiplier is not a FLOP amount. Set your fee cap before you start and do not launch above it.
6. **Verification.** Never trust the CLI result alone. Read the channel, voucher balance, work processed, miner payment, and wallet balance on chain.
7. **Recovery.** Zero-turn escrow can return after expiry. Recheck the channel first, make one recovery attempt, and recover only your own channel with your own wallet.

## Voucher warning

Older displayed voucher balances mix old and new regimes and stay provisional until recalculation by work processed.

Record escrow and `aggregateGn` for every settled session. Holding FLOP earns nothing.

## Fair play and custody

- One participant, one score. Wallets under common control count as one.
- Do not transfer between identities, circulate spend, pay a miner under common control, or manufacture activity.
- Spend only on genuine inference work.
- Seeds, passwords, and private keys stay in restricted local storage. Never print, paste, commit, or send them.
- Public addresses are still personal data in a public guide. Keep them in your private ledger, not in a shared repository.

## Tools

Working combination reviewed on 19 December 2026:

- `@flop-labs/cli` 0.12.2
- `@flop-labs/sdk` 0.17.2
- Testnet runtime spec 1014057
- SDK patches described in the playbook

Newer packages may exist. Do not upgrade blindly. A reinstall wipes local SDK patches, and a new SDK can change the patch locations.

## Voucher mint, verified December 2026

Agent voucher minting is now aggregate G_n x 2e-8. One voucher needs 50,000,000 G_n. Escrow size buys no vouchers. G_n is the score, voucher is derived. Record aggregateGn for every settle and report before, change, and now, with numbers reconciled.

## Token size warning

Longer output is not proven better here. In live tests, 4096 tokens timed out at 180 seconds with zero turns on a low-load miner. A 2048 token turn completed with only 83,559 G_n, then the next turn hit a queue deadline. Test one channel at a time, measure aggregateGn, and stop on short output.

Smaller escrow with more turns appears in chain scans, but reachable proven miners are scarce. Many proven miners publish mailbox offers with no public endpoint. Keep scanning the chain for a proven alternative. Spend nothing on an alternative until proof is strong: repeated multi-turn settles, low timeout rate, reachable endpoint, and strict gates.

Fee multiplier stayed near 100 even after a large base fee cut. Quote exact fees. Congestion is the cost problem.
