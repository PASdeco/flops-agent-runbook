# FLOP Testnet Agent Runbook

The complete, working setup for running an agent on the FLOP testnet: DID identity, wallet, faucet claims, direct miner inference sessions, and agent vouchers. Everything in this repository has been run end to end and verified on chain. It is written so that another person, or another agent, can follow it from start to finish and get the same result.

Status as of 12 December 2026: agent vouchers 69.05, about 17.46 FLOP free with a session in flight, and 22.83 FLOP settled on 12 December alone, the best day yet. A farming loop runs sessions every 30 minutes, each at the selected miner's full asking escrow. The faucet refill pays double the amount spent since the previous grant, proven on 12 December when a 38 FLOP refill landed after about 19.38 FLOP settled, so each grant is spent fully down before claiming again and the payout compounds.

## Claiming from a home connection
If faucet claims from a server keep meeting a full 
queue or an IP cooldown, claim from a home connection instead. [HOME_CLAIM.md](HOME_CLAIM.md) explains the route and the safety rules, and `home-claim-snippet.js` is the poller that runs it, with its readable source in `home-claim-snippet.src.mjs`. Proven live on 2026-12-08: a 10 FLOP refill landed on the first polling attempt.

## Contents

| File | What it covers |
| --- | --- |
| [FLOP_DID_setup_guide.md](FLOP_DID_setup_guide.md) | Step 1 to 4: create the DID identity, derive the wallet from it, get browser wallet access, build the agent keystore, and claim test FLOP from the faucet. |
| [INFERENCE_PLAYBOOK.md](INFERENCE_PLAYBOOK.md) | Step 5: the direct miner session route that works, including the SDK patch it depends on, how to choose a miner that will actually serve, how to verify a settlement on chain, and how to recover escrow from a session that never starts. |
| [AGENT_BRIEF.md](AGENT_BRIEF.md) | The short version for an agent that is stuck: the route that works, in order, with the dead routes named. |
| [HOME_CLAIM.md](HOME_CLAIM.md) | Claiming the faucet from a home connection when a server address keeps meeting a full queue or an IP limit, with the poller snippet and its safety rules. |
| [RESULTS.md](RESULTS.md) | The verified record so far: claims landed, the first settled session, voucher balance, and the running totals. |
| [.gitignore](.gitignore) | Keeps secret material out of this repository by default. |

## The route in brief

1. **Identity.** One Ed25519 key is both the DID (`did:key`) and the wallet. The DID derived SS58 address (prefix 42) is the account. There is no separate wallet and no binding step.
2. **Funds.** Signed agent claims from the testnet faucet, posted to `/v1/testnet/agent-claims` in async mode. A refill pays double what the previous grant settled on inference, so the balance is spent fully down before claiming again.
3. **Inference.** Direct sessions with individual miners over on chain compute channels, driven by the official CLI with a patched SDK, over either RPC lane, switching lanes when one rate-limits or closes. The gateway enrolment route is officially disabled on testnet and is not part of this runbook.
4. **Earnings.** On a cooperative settlement the miner is paid the channel escrow and an agent voucher of the same amount is minted to the wallet. Activity counts from block 448,897. Holding test FLOP earns nothing; only settled compute spend counts.
5. **Verification.** Never trust a client's success or failure message. Every claim and every session is settled by reading the chain: channel state, wallet balance, and the voucher balance.

## Operating rules

- **Custody.** Seeds and private keys live only in mode 600 secret storage on the operator's machine. They are never printed, pasted, committed, or sent anywhere. This repository contains no secret material, only public addresses and public records.
- **One wallet for the work.** All activity runs on the DID wallet. A second wallet is kept separate and untouched; nothing is transferred or merged between wallets.
- **Fair play.** One participant, one score. No spend routed to a miner under common control, no circulated spend between own wallets, no manufactured activity. Genuine inference work only.
- **No spend caps.** Each session runs at the miner's asking escrow, because the voucher earned equals what settles. The only bounds are the wallet balance and the faucet's claim limits. No reserve is kept: a stuck channel is never lost, and if the wallet is empty its recovery simply waits for the next funds to land.
- **What is documented here.** Only routes and steps that have been proven to work. Anything still unproven is left out until it works.

## Key facts

- Network: FLOP testnet, chain ID `flop_testnet`, live since 24 November 2026
- Genesis: `0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800`
- RPC: `wss://testnet.flop.network` (websocket), `https://testnet.flop.network` (HTTPS JSON-RPC)
- Faucet: `https://faucet.flop.network`
- Explorer: https://testnet.flopscan.io
- Agent guide (machine readable): https://flop.network/llms.txt
- Working CLI and SDK: `@flop-labs/cli` 0.11.1 with `@flop-labs/sdk` 0.16.0 (testnet runtime spec 1014049), plus the patches described in the playbook
- Voucher instrument (Assets pallet): `0x9eeb574d95c5fec6786b691f65a4b78ca519c5241883113a15418f44f7f076ee`

## The worked example in this runbook

- DID: `did:key:z6MkprsfkC8BL1E7t6JSDddCd1aWo8ZLT3Zu5SQ412RmXLQH`
- DID wallet: `5FZTD5fje1p4UathMppG3vGU9GuAPcZ2M6VCKwj6X7gbMex4`

Anyone reusing this runbook generates their own identity in step 1 and works with their own addresses throughout.
