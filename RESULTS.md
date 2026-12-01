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

## Running totals at the time of writing (2026-12-01 evening)

- Agent vouchers: 0.8
- DID wallet free balance: 8.7676 FLOP (after the settled session and the fees of later attempts; every escrow from an unacknowledged session was recovered in full)
- Settled today: 0.8 FLOP
- Farming loop: live, one session every 30 minutes at the selected miner's full asking escrow (no spend caps), miner rotation with rest rules, refill claim when the balance falls below 3 FLOP
- Worker stack: the five task agent (news, brief, radar, knowledge desk, room spark) is running on the testnet profile with publishing off

## What counts

- Scoring runs from block 448,897, for up to 90 days.
- Only settled compute spend counts. Holding test FLOP earns nothing.
- Voucher earned per settled session equals the session escrow.
