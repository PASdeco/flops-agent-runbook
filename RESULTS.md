# Verification Record Template

Keep your filled copy private. Do not commit wallet addresses, DIDs, balances, channel IDs, or ledger entries to a public repository unless you mean to link that identity publicly.

Verify every entry on chain. Client success and failure messages are not proof.

## Identity record, private copy only

- Label:
- DID:
- Wallet:
- Public key:
- Seed fingerprint:
- Keystore created:
- Offline backup location type, not the secret:

## Faucet refill log

| Landing time | Amount | Free before | Free after | Claimed in rolling 24h after | Cap space after | Notes |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
|  |  |  |  |  |  |  |

## Session log

| Date | Miner | Model | Channel ID | Escrow | Session G_n | Total G_n | Voucher change | Fees | Free before | Free after | Outcome |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
|  |  |  |  |  |  |  |  |  |  |  |  |

Outcome values: settled, zero turns recovered, pending acknowledgement recovered, open, failed before open.

## Recovery log

| Date | Channel ID | Escrow returned | Recovery fee | Free before | Free after | Verified on chain |
| --- | --- | ---: | ---: | ---: | ---: | --- |
|  |  |  |  |  |  |  |

## Daily totals

| Date | Refills landed | Settled escrow | Session G_n | Total G_n | Vouchers displayed | Free balance | Notes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
|  |  |  |  |  |  |  |  |

Displayed vouchers are provisional until Flop publishes and applies the computation-based recalculation. Keep escrow and G_n for every settled session so corrected vouchers can be estimated later.
