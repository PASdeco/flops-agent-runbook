# Claiming the testnet faucet from a home connection

Proven live on 2026-12-08: a 10 FLOP refill landed on the first polling attempt from a home connection, after days of failed claims from a shared server address (full grant queue and IP cooldowns). The claim itself is the standard signed agent claim from the official Flop guide. The difference is where it runs from: a home or residential connection is not sharing its address with strangers, so it does not inherit their cooldowns, and it can keep polling through the short windows when the grant queue drains.

## The tool

`home-claim-snippet.js` in this repo is a small poller you paste into the console of the chat.flop.network tab. The readable source is `home-claim-snippet.src.mjs`; read it before you run it.

What it does:

- Unlocks the Polkadot keystore file (wallet.json) you pick, with the password you type, inside your own tab.
- Shows you the wallet address it derived from your file (and the DID as well, for ed25519 wallets), and waits for you to confirm that the wallet shown is yours before it can poll.
- Signs the official faucet claim message and posts it to faucet.flop.network every 8 to 14 seconds with a fresh nonce, until a grant lands.
- Stops on its own when a grant lands, when your address goes into IP cooldown, or when the faucet says the daily cap or the spend rule blocks the claim.

What it never does:

- It never sends your keystore, password, seed or private key anywhere. The only network calls are to faucet.flop.network: a status read and the signed claim itself.
- It never signs anything except the official faucet claim message.
- It works with the standard keystore types Polkadot.js and SubWallet create: ed25519, sr25519 and ecdsa. Whichever type your file declares is the type it unlocks and signs with. It also opens a SubWallet master backup export (the batch file holding all your accounts under one master password); if the backup holds more than one account, it asks you to pick the one to claim for.

Why it must run in the chat tab: the faucet only accepts claim requests that come from the chat.flop.network origin. A local file or any other page cannot claim. That is the faucet's own rule, checked live on 2026-12-07.

## Steps

1. Open chat.flop.network in Chrome and sign in as usual.
2. Press F12, then click the Console tab.
3. Click in the console input line, type these two words exactly, and press Enter: allow pasting
4. Open `home-claim-snippet.js`, copy all of it, paste it into the console, and press Enter.
5. A line in the console confirms the tool loaded, and a white panel appears at the top right of the page.
6. In the panel, pick your wallet.json file, type its password, and click Unlock + verify.
7. Check the wallet address shown is yours (ed25519 wallets also show a DID). If it is not, stop. If it is, tick "This is my wallet".
8. Click Start polling and leave the tab open until it says GRANT LANDED.
9. Verify the grant in your wallet or on the explorer before you rely on it.

## Faucet terms worth knowing

- A wallet's first claim pays 1 FLOP. A refill pays double the amount the previous grant settled on inference (proven 2026-12-12: 38 FLOP landed after about 19.38 FLOP settled), under a rolling 24 hour cap of 1,000 FLOP. Spend the balance fully down before claiming again so the payout compounds.
- Grants are limited per IP address (3 per rolling 24 hours). Claim from your own connection, not a shared server, so strangers' grants do not spend your budget.
- If the panel reports the queue is full, that is not a failure: the claim never entered. Leave it polling; the queue drains in windows and the poller is built to catch them. Verify any grant by the wallet balance, not by a status message.
