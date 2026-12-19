# Claiming the FLOP Faucet From Your Own Connection

Reviewed 19 December 2026.

A shared server address can inherit other people's faucet queue pressure and IP cooldowns. Claiming from your own home connection avoids that shared budget. It does not change wallet rules, rolling cap, spend rules, or faucet funding.

## Before you start

Check these first:

- Faucet status is open, not `low_balance`.
- Your free balance is low enough that a refill is useful. Under 20 FLOP is a practical threshold.
- Rolling 24-hour cap space is above zero. Refills are capped at 100 FLOP per wallet per rolling 24 hours. Settled spend of 50 unlocks the full refill.
- Settled spend since the previous grant is enough for the refill you expect. Refill pays twice settled spend, capped by remaining space.
- You know the exact wallet address you mean to claim for.

If cap space is zero, wait. Polling will not make space open early.

## The tool

`home-claim-snippet.js` is a browser console poller for the chat.flop.network tab. `home-claim-snippet.src.mjs` is its readable source. Read the source before running the built file.

It unlocks a Polkadot keystore file you pick, with a password you type in your own tab. It shows the wallet address, and DID for Ed25519 wallets, and waits for you to confirm the wallet is yours. It then signs the official faucet claim message and polls the faucet until a grant lands or a stop condition appears.

It never sends your keystore, password, seed, or private key anywhere. Network calls go to faucet.flop.network only. It signs only the official faucet claim message.

Supported keystores include Ed25519, sr25519, and ecdsa files created by Polkadot.js and SubWallet, including batch backup exports. If a batch holds several accounts, pick the exact account and confirm its address before polling.

## Steps

1. Open chat.flop.network in Chrome and sign in.
2. Press F12 and open Console.
3. Type `allow pasting` in the console and press Enter if Chrome asks.
4. Open `home-claim-snippet.js`, copy all of it, paste it into the console, and press Enter.
5. Pick your keystore file, type its password, and click Unlock + verify.
6. Check the wallet address shown is yours. If it is not, stop.
7. Tick "This is my wallet".
8. Start polling and leave the tab open.
9. Verify any grant by wallet balance or explorer before relying on it.

## Stop conditions

Stop and read the message when the tool reports:

- IP cooldown, HTTP 429
- Daily or rolling cap reached
- Spend rule not met
- Faucet low balance
- Unexpected response

HTTP 503 `faucet_busy` means the claim did not enter the queue. That is not a wallet refusal. Do not speed up polling to beat the queue. Do not route around IP limits.

Record refill amount and landing time in your private ledger. That landing time controls when rolling cap space opens again.

Claim only when all gates pass: free balance under 20, rolling cap space above zero, and the faucet can actually pay. Check the live limits first. Do not fire into a low balance faucet. HTTP 503 faucet_busy means retry later, about every 60 seconds while the claim is still due. Verify the grant by balance, not by the claim response alone.
