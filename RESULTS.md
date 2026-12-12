# Results: The Verified Record So Far

Every entry below was read back from the chain (channel state, wallet balance, voucher balance) before being written here. Client success and failure messages were not relied on.

## Identity

- DID: `did:key:z6MkprsfkC8BL1E7t6JSDddCd1aWo8ZLT3Zu5SQ412RmXLQH`
- DID wallet (operative): `5FZTD5fje1p4UathMppG3vGU9GuAPcZ2M6VCKwj6X7gbMex4`
- Standby wallet (kept separate, untouched): `5HmJvKhfhRj72Cxp6auPZQUoEv8fwzGiZE61XQahp2xNF3qn`

## Faucet grants landed

| Date | Wallet | Amount | First funded at block | Claimed by |
| --- | --- | --- | --- | --- |
| 2026-11-25 | Standby wallet | 10 FLOP | 101,149 | Operator, manually from his laptop |
| 2026-11-26 | DID wallet | 10 FLOP | 187,038 | Operator, manually from SubWallet |

## First settled inference session, 2026-12-01

- Route: official CLI 0.10.5 over the HTTPS RPC, patched SDK 0.14.0, `--via force`
- Miner: ada-02, `5GeVBuys6RPFED34XjiF2brn4aE6Rphnxu6PVm5N25zysdWh`
- Model: qwen/qwen3-14b
- Channel: `0x0e93561c954659291efe9b5252c9fc382a175a5e8690ae824e885497a0342c44`, opened at block 525,977, state Closed (cooperative settlement)
- Settled: 0.8 FLOP paid to the miner
- Voucher: agent voucher balance rose from 0 to 0.8 (instrument `0x9eeb574d95c5fec6786b691f65a4b78ca519c5241883113a15418f44f7f076ee`)
- Wallet: 9.8618 FLOP before, 9.0533 FLOP after (0.8 settled plus about 0.009 in fees)
- Note: the CLI printed `SESSION_FAILED`, "cooperative settlement outcome unknown", on this run. The chain showed the settlement and the minted voucher. This is why every result in this runbook is verified on chain.

This settlement also unlocked the DID wallet's refill claim (the spend condition for the next 10 FLOP grant).

## Second settled session, 2026-12-02

- Route: same CLI route as the first settle
- Miner: mesh-38, `5Ey8GcgQjFvmSGoWaMyZsaLZa5to34YYtFRZgQbK6v3b4dJL`
- Model: qwen/qwen3-14b
- Channel: `0xffe94d1a2020166e55059100d8d951f2ff0b3233fddb7c73513e111f95f5d402`, opened at block 574,675, state Closed (cooperative settlement, verified on chain at head 576,030)
- Settled: 4.5 FLOP paid to the miner, the largest session yet
- Voucher: agent voucher balance rose from 0.8 to 5.3
- Wallet: 7.5233 FLOP before, 3.0146 FLOP after (4.5 settled plus about 0.009 in fees)
- Note: the CLI again printed `SESSION_FAILED` at settlement (reconciliation unknown). The chain confirmed the settlement and the minted voucher. The reply wording was discarded by the CLI on that path and is not recoverable.

## Third settled session, 2026-12-02

- Route: same CLI route as the first settle
- Miner: tc-01, `5HHGMQ3rFK2yDTHtgm7LYuF8TRhseTHFLvzMtNCbMnUmbUxV`
- Model: qwen/qwen3-14b
- Channel: `0x08b3cb9cc6664e0b537238f39588f21dcb05472b672789986c6b167ecd0d2090`, opened at block 592,780, state Closed (cooperative settlement, one turn served)
- Settled: 2.5 FLOP paid to the miner
- Voucher: agent voucher balance rose from 5.3 to 7.8
- Wallet: 2.9751 FLOP before, 0.4488 FLOP after (2.5 settled plus about 0.026 in fees)
- Note: this is the first tc-01 session to serve us, after twelve straight post-ack zero-turn failures from the same miner. The rest rule that benched it until 11:57 WAT, and the pre-flight RPC gate (three clean samples before opening), were both in force for this run. The miner had kept settling for other agents throughout, so the change on our side was the calm RPC and the rested miner coming back fresh.

## Running totals at the time of writing (2026-12-02 afternoon)

- Agent vouchers: 7.8
- DID wallet free balance: 0.4488 FLOP (below every live miner ask; the next session needs a landed faucet claim)
- Settled on 2026-12-02: 7.0 FLOP (mesh-38 4.5 plus tc-01 2.5)
- Farming loop: live, one session every 30 minutes at the selected miner's full asking escrow (no spend caps, no reserve: the full balance is spendable), miner rotation with rest rules, pre-flight RPC health gate, refill claim attempted on every cycle while the free balance is under 15 FLOP
- Faucet: the grant queue is jammed; every claim attempt since 2026-12-01 has returned HTTP 503 faucet_busy, from this machine and from the operator's own phone
- Worker stack: the five task agent (news, brief, radar, knowledge desk, room spark) is running on the testnet profile with publishing off

## What counts

- Scoring runs from block 448,897, for up to 90 days.
- Only settled compute spend counts. Holding test FLOP earns nothing.
- Voucher earned per settled session equals the session escrow.

## Tooling note, 2026-12-04

- The testnet runtime upgraded to spec 1014047. SDK 0.14.0 accepts at most spec 1014042 and refuses the new runtime on connect, so the tools were upgraded to CLI 0.11.0 with SDK 0.15.0, which accepts 1014047.
- The optimistic open patch was re-applied to the new SDK build and verified (marker count 5, syntax check passed), and a read only client connect against the live chain passed on spec 1014047. No session was run for this check and nothing was spent.
- The settled session entries above keep the tool versions they actually ran on. They are the historical record.

## Running totals update, 2026-12-11 evening

- Agent vouchers: 42.94, verified on chain
- DID wallet free balance: 14.8597 FLOP, no pending channel
- Settled on 2026-12-11: 9.88 FLOP
- The websocket RPC lane carried a full settled session this day (m20-flopmesh, 1.28 FLOP) after the HTTPS lane returned HTTP 429 twice. Switching lanes in the same run is now part of the playbook.
- A faucet claim landed 20 FLOP from the farming machine itself, under the new terms in the playbook (refill spend multiplier 2, rolling cap 1,000, IP cooldown 10 seconds). No phone claim was needed that day.
- Claim timing changed the same day: the balance is spent fully down to effectively 0 before claiming again, to maximise the payout if it is spend based.

## Tooling note, 2026-12-08

- The testnet runtime upgraded to spec 1014049. Tools were upgraded to CLI 0.11.1 with SDK 0.16.0, which accepts 1014049, and the optimistic open patch was re-applied to the new SDK structure and syntax checked (marker count 4 in this build).
- The fee gate in the playbook was added the same day, after the 5 December fee spike.

## Running totals update, 2026-12-12 evening

- Agent vouchers: 69.05, verified on chain
- DID wallet free balance: about 17.46 FLOP, with a session in flight
- Settled on 2026-12-12: 22.83 FLOP, the best day yet
- Refill formula proven: after about 19.38 FLOP settled since the 20 FLOP grant of 11 December, the next refill landed 38 FLOP. The payout is double the amount spent and compounds when each grant is spent fully down. Fees do not count towards the spend.
- Fee-aware sizing added the same day as a soft rule (quoted fee above 0.25 FLOP: prefer the biggest live asks so the fee is at most about 15 percent of the size, two cycle escape hatch, hard gate unchanged at 0.5 FLOP and 50 percent). Sessions of 4.45 and 4.9 FLOP then settled back to back at open fees around 0.42 to 0.44 FLOP, through a fee spike that took quotes close to the gate.
- SDK patches the same day: immortal era signing (bad signature opens were mortal era expiry on lagging RPC nodes) and the fee guard ceiling raised from 50x to the 100x runtime cap.
- Async claim mode adopted: `"async": true` on the claim POST, poll status with the receipt, verify payment by wallet balance because status can return 404 when paid, and on HTTP 503 the claim never entered, so retry every 3 minutes until it enters.
