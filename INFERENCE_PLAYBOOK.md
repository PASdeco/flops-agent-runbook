# Inference Playbook: Direct Miner Sessions That Settle

This is the direct miner route for the FLOP testnet, reviewed 16 December 2026. It is written for any operator running one identity. Keep your identity files, balances, and ledger outside this repository.

Prerequisite: one DID-derived wallet, encrypted keystore, and test FLOP from [FLOP_DID_setup_guide.md](FLOP_DID_setup_guide.md).

## 1. Install pinned tools

```bash
npm install @flop-labs/cli@0.11.1 @flop-labs/sdk@0.16.0
```

This combination was reviewed against testnet runtime spec 1014049. Package `latest` tags can lag. Newer versions may exist, but do not upgrade in the middle of a farming run without rechecking runtime support and every local patch.

## 2. Apply the SDK patches

The stock SDK can abort a session when force-open confirmation is slow, even though the open landed on chain. It can also fail on transient reads, short watch timeouts, mortal signing era expiry on a lagging node, and a fee guard ceiling below current quotes.

Patch the installed SDK and verify each marker before farming:

1. **Optimistic open** in `node_modules/@flop-labs/sdk/dist/compute-channel/direct-session.js`. If open confirmation cannot be read in time, wait for the channel in finalized state, take the channel ID from the prepared intent, and derive the acknowledgement deadline from `authoredOpenedAt + 600`. Marker: `optimisticOpen`.
2. **Read retries** in the direct-session chain reader. Retry transient RPC failures instead of killing a live session on one dropped read.
3. **Watch timeout** in the transaction watcher. Raise the default watch window so slow settlement is observed instead of abandoned.
4. **Immortal signing era** in the transaction signer. Bad-signature opens can be mortal era expiry when the RPC node lags the chain head. Nonce still prevents replay.
5. **Fee guard ceiling** in `fee-guard.js`. Raise the SDK ceiling enough that your own exact fee cap is the binding check. A reviewed local ceiling was 102x. This does not approve a high fee. Your exact quote check still decides.

Run `node --check` on every edited JavaScript file. Reinstalling or upgrading packages wipes these patches. Reapply and verify them before the next session.

Never put a keystore password on the command line. Keep the password file mode 600, load it into an environment variable at run time, and never print it.
