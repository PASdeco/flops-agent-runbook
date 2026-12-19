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

Agent voucher minting is aggregate G_n x 2e-8. One voucher needs 50,000,000 G_n. Escrow size buys no vouchers. G_n is the score. Older displayed balances mix regimes and stay provisional. Report before, change, and now for free balance, vouchers, session G_n, and total G_n, with numbers reconciled before sending.
