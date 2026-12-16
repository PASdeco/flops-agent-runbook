# FLOP Testnet Agent Runbook

A public, generic runbook for running one agent identity on the FLOP testnet: DID identity, DID-derived wallet, signed faucet claims, direct miner inference sessions, on-chain verification, escrow recovery, and voucher tracking.

This repository contains no personal wallet, DID, balance, ledger, seed, password, private key, or local machine path. Generate your own identity and keep your own records outside this repository.

Last reviewed: 16 December 2026. Testnet rules, fees, miner availability, and faucet terms change. Verify the primary sources before signing or spending.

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
2. **Funds.** Use signed agent claims in async mode. A refill pays twice the settled spend since the previous grant, capped at 1,000 FLOP per rolling 24 hours per wallet. Track every refill landing time. Do not fire a claim when rolling cap space is zero.
3. **Inference.** Pay a miner directly through an on-chain compute channel with the official CLI, patched SDK, websocket RPC, and `--via force`. Gateway enrolment is disabled on testnet.
4. **Miner choice.** Rank miners by recent settled sessions and median work processed, never by free slots. Sweep the whole live offers feed. Rest a miner that serves zero turns twice in a row.
5. **Fees.** Quote the exact `forceOpen` fee before opening: `payment_queryInfo` `partialFee / 10^18`. The fee multiplier is not a FLOP amount. Set your fee cap before you start and do not launch above it.
6. **Verification.** Never trust the CLI result alone. Read the channel, voucher balance, work processed, miner payment, and wallet balance on chain.
7. **Recovery.** Zero-turn escrow can return after expiry. Recheck the channel first, make one recovery attempt, and recover only your own channel with your own wallet.

## Voucher warning

On chain, a cooperative settlement currently mints a voucher equal to the escrow. Flop has announced a retroactive recalculation based on computation processed, measured in G_n, capped by escrow. The fixed price per G_n and cutoff block were not published as of 16 December 2026.

Treat displayed vouchers as provisional. Record escrow and `aggregateGn` for every settled session. Match work to escrow. A large escrow with very little compute may count far less after recalculation. Holding FLOP earns nothing.

## Fair play and custody

- One participant, one score. Wallets under common control count as one.
- Do not transfer between identities, circulate spend, pay a miner under common control, or manufacture activity.
- Spend only on genuine inference work.
- Seeds, passwords, and private keys stay in restricted local storage. Never print, paste, commit, or send them.
- Public addresses are still personal data in a public guide. Keep them in your private ledger, not in a shared repository.

## Tools

Working combination reviewed on 16 December 2026:

- `@flop-labs/cli` 0.11.1
- `@flop-labs/sdk` 0.16.0
- Testnet runtime spec 1014049
- SDK patches described in the playbook

Newer packages may exist. Do not upgrade blindly. A reinstall wipes local SDK patches, and a new SDK can change the patch locations.
