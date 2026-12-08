// Flop home claim poller (shareable version) - readable source.
// Paste the BUILT file (home-claim-snippet-shareable.js) into the console of
// the chat.flop.network tab. Do not paste this source.
// Build: ./node_modules/.bin/esbuild home-claim-snippet-shareable.src.mjs --bundle --minify --format=iife --outfile=home-claim-snippet-shareable.js
// Run from ~/workspace/flops-labs/aturu (esbuild, @polkadot/keyring and
// @polkadot/util-crypto live in its node_modules).
// Test: node home-claim-snippet-shareable.test.mjs (never prints secrets).
//
// This version works with ANY standard Polkadot keystore: ed25519, sr25519
// and ecdsa, the types Polkadot.js and SubWallet create. It also opens the
// "export all accounts" batch backups (encoding content "batch-pkcs8") that
// Polkadot.js and SubWallet produce: the outer blob is the standard
// jsonEncrypt envelope over a JSON list of ordinary single-account
// keystores, exactly as @polkadot/ui-keyring's backupAccounts builds it and
// restoreAccounts reads it back. A batch holding several accounts shows a
// picker; the account you pick is the one shown for confirmation.
// It is not tied to one wallet: after unlock it shows you the wallet
// address the keystore opens (and the DID as well, for ed25519 wallets),
// and polling only starts once you tick "This is my wallet" to confirm
// the wallet shown is yours.
//
// What it does:
//  - Reads a Polkadot keystore file (wallet.json) that YOU pick, on YOUR machine.
//    A batch backup (export all accounts) opens the same way; if it holds
//    several accounts, you pick the one to claim with.
//  - Unlocks it with a password YOU type, only inside this tab.
//  - Shows the wallet address derived from the keystore, for you to check.
//  - Polls the official Flop faucet (faucet.flop.network) every 8 to 14 seconds
//    with a fresh signed claim, until a grant lands.
//  - Stops on its own when a grant lands, when the IP is in cooldown, or when
//    the faucet says the daily cap or the spend rule blocks it.
//
// What it never does:
//  - It never sends your keystore, your password, your seed or your secret
//    anywhere. The only network call is a signed claim POST to faucet.flop.network
//    and a status GET to faucet.flop.network/limits.
//  - It never signs anything except the official faucet claim message.
//
// Why it must run in the chat tab: the faucet only accepts claim requests from
// the chat.flop.network origin, so a local file or any other page cannot reach
// it. That is the faucet's own rule, checked live on 2026-12-07.
import { Keyring } from '@polkadot/keyring';
import { cryptoWaitReady, jsonDecrypt } from '@polkadot/util-crypto';
import { u8aToString } from '@polkadot/util';

const GENESIS = '0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const FAUCET = 'https://faucet.flop.network';
const CLAIM_PATH = '/v1/testnet/agent-claims';
const SS58_FORMAT = 42;
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function u8aToHex(u8a) {
  return Array.from(u8a).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function base58Encode(bytes) {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const digits = [0];
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) { digits.push(carry % 58); carry = (carry / 58) | 0; }
  }
  let out = '1'.repeat(zeros);
  for (let i = digits.length - 1; i >= 0; i--) out += B58[digits[i]];
  return out;
}
function didFromPubkey(pubkey) {
  // did:key for ed25519: 'z' + base58(0xed 0x01 || public key)
  const prefixed = new Uint8Array(34);
  prefixed[0] = 0xed; prefixed[1] = 0x01;
  prefixed.set(pubkey, 2);
  return 'did:key:z' + base58Encode(prefixed);
}

// The sr25519 and ecdsa signers live in a WASM module that must finish
// initialising before any pair can sign. Safe to call more than once.
async function initCrypto() {
  await cryptoWaitReady();
}

// Unlock a Polkadot JSON keystore with a password, using whatever crypto
// type the file itself declares (ed25519, sr25519 or ecdsa). Returns the
// unlocked pair. Throws with a plain message on a wrong password, a file
// that is not a keystore, or an unsupported encoding.
async function unlockKeystore(json, password) {
  if (!json || typeof json !== 'object' || typeof json.encoded !== 'string' || typeof json.address !== 'string') {
    throw new Error('That file is not a keystore (no encoded field).');
  }
  if (!Array.isArray(json.encoding?.content) || !json.encoding.content.includes('pkcs8')) {
    throw new Error('That keystore uses an encoding this tool does not support.');
  }
  await initCrypto();
  const keyring = new Keyring({ ss58Format: SS58_FORMAT });
  let pair;
  try {
    pair = keyring.addFromJson(json);
  } catch (e) {
    throw new Error('That keystore uses an encoding this tool does not support.');
  }
  try {
    pair.decodePkcs8(password);
  } catch (e) {
    throw new Error('Wrong password, or that file is not your keystore.');
  }
  if (pair.isLocked) throw new Error('Wrong password, or that file is not your keystore.');
  return pair;
}

// A batch backup ("export all accounts" from Polkadot.js or SubWallet) has
// encoding content "batch-pkcs8" and no top-level address. Its outer blob
// is the standard jsonEncrypt envelope (scrypt + xsalsa20-poly1305, the
// same envelope a single keystore uses) over the UTF-8 JSON of an array of
// ordinary single-account keystore JSONs. This mirrors @polkadot/ui-keyring:
// backupAccounts builds it with jsonEncrypt(..., ['batch-pkcs8'], password)
// and restoreAccounts reads it back with jsonDecrypt. The accounts inside
// are encrypted with the same password (SubWallet uses one master password
// for the whole wallet), so the typed password unlocks each inner pair too.
function isBatchJson(json) {
  return !!json && typeof json === 'object' &&
    Array.isArray(json.encoding?.content) && json.encoding.content.includes('batch-pkcs8');
}

async function unlockBatch(json, password) {
  if (typeof json.encoded !== 'string') {
    throw new Error('That file is not a keystore (no encoded field).');
  }
  await initCrypto();
  let decrypted;
  try {
    decrypted = jsonDecrypt(json, password);
  } catch (e) {
    throw new Error('Wrong password for this backup file, or the file is damaged.');
  }
  let list;
  try {
    list = JSON.parse(u8aToString(decrypted));
  } catch (e) {
    throw new Error('That backup file decrypted but its contents are not readable.');
  }
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('That backup file holds no accounts this tool can open.');
  }
  // The file's own account list (address + meta) is the cross-check for the
  // accounts found inside, and the source of their display names.
  const listed = Array.isArray(json.accounts) ? json.accounts : [];
  const entries = [];
  const seen = new Set();
  for (const item of list) {
    let inner = item;
    if (typeof item === 'string') {
      try { inner = JSON.parse(item); } catch (e) { continue; }
    }
    if (!inner || typeof inner !== 'object' || typeof inner.encoded !== 'string') continue;
    let pair;
    try {
      pair = await unlockKeystore(inner, password);
    } catch (e) {
      throw new Error('This backup holds an account that does not open with this password.');
    }
    if (seen.has(pair.address)) continue;
    seen.add(pair.address);
    const match = listed.find((a) => a && a.address === pair.address);
    if (listed.length > 0 && !match) {
      throw new Error('An account inside this backup does not match the account list in the file. Stopped.');
    }
    const name = (match && typeof match.meta?.name === 'string' && match.meta.name) ||
      (typeof inner.meta?.name === 'string' ? inner.meta.name : '');
    entries.push({ pair, name });
  }
  if (entries.length === 0) {
    throw new Error('That backup file holds no accounts this tool can open.');
  }
  return entries;
}

// Unlock whatever keystore file was picked. Always resolves to a list of
// { pair, name } entries: one entry for a single-account file, one per
// account for a batch backup.
async function unlockFile(json, password) {
  if (isBatchJson(json)) return unlockBatch(json, password);
  const pair = await unlockKeystore(json, password);
  return [{ pair, name: typeof json.meta?.name === 'string' ? json.meta.name : '' }];
}

function signClaim(pair, nonce) {
  const address = pair.address;
  const message = `flop-faucet-agent/v1|${GENESIS}|${address}|${nonce}`;
  const sig = pair.sign(new TextEncoder().encode(message));
  return { address, nonce: String(nonce), signature: '0x' + u8aToHex(sig) };
}

export { unlockKeystore, unlockFile, unlockBatch, isBatchJson, signClaim, didFromPubkey, initCrypto, GENESIS };

// ---- Panel and polling. Runs only when pasted into a browser tab. ----
(function () {
  if (typeof document === 'undefined') return;
  // If this line appears in the console, the code ran. If it does not, the
  // paste never executed (Chrome's "allow pasting" gate is the usual cause).
  console.log('[flop-home-claim] loaded. Panel should be at the top right of the page.');
  const old = document.getElementById('flop-home-claim');
  if (old) old.remove();
  const panel = document.createElement('div');
  panel.id = 'flop-home-claim';
  panel.style.cssText = 'position:fixed;top:12px;right:12px;z-index:999999;width:380px;max-height:92vh;overflow:auto;background:#fff;color:#111;border:1px solid #999;border-radius:10px;padding:14px;font-family:system-ui,sans-serif;font-size:13px;line-height:1.45;box-shadow:0 4px 24px rgba(0,0,0,.3)';
  panel.innerHTML =
    '<b>Flop home claim poller</b>' +
    '<div style="margin:6px 0;color:#444">Polls the official Flop faucet from this tab every 8 to 14 seconds until a grant lands. Your keystore and password never leave this tab. It only talks to faucet.flop.network.</div>' +
    '<div>Status: <span id="fhc-status">preparing the crypto, one moment</span></div>' +
    '<div style="margin:8px 0"><label>Keystore file (wallet.json):<br><input id="fhc-file" type="file" accept=".json,application/json" style="width:100%"></label></div>' +
    '<div style="margin:8px 0"><label>Keystore password:<br><input id="fhc-pass" type="password" autocomplete="off" style="width:100%;padding:6px;box-sizing:border-box"></label></div>' +
    '<div><button id="fhc-unlock" disabled style="padding:7px 12px">Unlock + verify</button> ' +
    '<button id="fhc-start" disabled style="padding:7px 12px">Start polling</button> ' +
    '<button id="fhc-stop" disabled style="padding:7px 12px">Stop</button></div>' +
    '<div id="fhc-pickwrap" style="margin:8px 0;display:none"><label>Account in this backup:<br><select id="fhc-pick" style="width:100%;padding:6px;box-sizing:border-box"></select></label></div>' +
    '<div id="fhc-id" style="margin:8px 0;word-break:break-all"></div>' +
    '<div style="margin:8px 0"><label><input id="fhc-confirm" type="checkbox"> This is my wallet</label></div>' +
    '<div>Attempts: <span id="fhc-count">0</span> &nbsp; Last: <span id="fhc-last">-</span></div>' +
    '<pre id="fhc-log" style="background:#f4f4f4;border:1px solid #ddd;border-radius:6px;padding:8px;white-space:pre-wrap;word-break:break-word;max-height:220px;overflow:auto;margin:8px 0 0"></pre>';
  document.body.appendChild(panel);
  const $ = (id) => document.getElementById(id);
  const logEl = $('fhc-log');
  function log(msg) {
    const t = new Date().toLocaleTimeString('en-GB');
    logEl.textContent += '[' + t + '] ' + msg + '\n';
    logEl.scrollTop = logEl.scrollHeight;
  }
  function setStatus(s) { $('fhc-status').textContent = s; }

  let pair = null;
  let walletAddress = null;
  let unlockedEntries = [];
  let running = false;
  let timer = null;
  let attempts = 0;
  let lastNonce = 0;
  let lastUnknownNonce = null;

  function updateStart() {
    $('fhc-start').disabled = !(pair && $('fhc-confirm').checked);
  }

  // The signers (sr25519 and ecdsa especially) need their crypto module
  // ready before any unlock can work. Unlock stays disabled until then.
  initCrypto().then(() => {
    $('fhc-unlock').disabled = false;
    setStatus('waiting for keystore');
    log('Ready. Pick wallet.json, type the password, unlock, check the wallet shown is yours, tick "This is my wallet", then start polling.');
  }).catch((e) => {
    setStatus('the crypto failed to start in this tab');
    log('The crypto module did not start (' + e.message + '). Reload the tab and paste again.');
  });

  async function faucetStatus() {
    try {
      const res = await fetch(FAUCET + '/limits');
      const data = await res.json();
      log('Faucet: ' + data.faucet.status + ', funded ' + data.faucet.funded +
        ', balance ' + Number(data.faucet.balanceFlop).toLocaleString('en-GB') +
        ' FLOP, ' + data.pendingGrants + ' grants waiting.');
    } catch (e) { log('Could not read faucet status (' + e.message + '). Polling anyway.'); }
  }

  async function claimOnce(nonce) {
    const body = signClaim(pair, nonce);
    const res = await fetch(FAUCET + CLAIM_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* non-JSON body */ }
    return { status: res.status, data, text };
  }

  function stopPolling(reason) {
    running = false;
    if (timer) { clearTimeout(timer); timer = null; }
    updateStart();
    $('fhc-stop').disabled = true;
    setStatus(reason);
  }

  async function pollLoop() {
    if (!running) return;
    const nonce = Math.max(Date.now(), lastNonce + 1);
    lastNonce = nonce;
    attempts++;
    $('fhc-count').textContent = String(attempts);
    try {
      const { status, data, text } = await claimOnce(nonce);
      const detail = (data && (data.error || data.detail || data.message)) || text.slice(0, 160);
      $('fhc-last').textContent = status + ' ' + String(detail).slice(0, 60);
      if (status === 200 && data && data.txHash) {
        log('GRANT LANDED. txHash: ' + data.txHash + ' amount: ' + (data.amount ?? '?'));
        stopPolling('GRANT LANDED. txHash: ' + data.txHash);
        return;
      }
      if (status === 503) {
        log('Attempt ' + attempts + ': queue full (503). Nothing reached the faucet. Trying again.');
      } else if (status === 429) {
        const retry = (data && data.retryAfterSeconds) || (data?.details?.retryAfterSeconds) || null;
        log('Attempt ' + attempts + ': IP cooldown (429).' + (retry ? ' Retry in about ' + Math.round(retry / 60) + ' minutes.' : ''));
        setStatus('IP cooldown. Stopped. Wait out the cooldown, then start again.');
        stopPolling('IP cooldown');
        return;
      } else if (data && data.error === 'agent_spend_missing') {
        log('Faucet says the last grant must be spent first (agent_spend_missing). Stopped.');
        setStatus('Spend rule. Stopped.');
        stopPolling('spend rule');
        return;
      } else if (data && data.error === 'agent_daily_cap') {
        log('Faucet says the daily cap is hit (agent_daily_cap). Stopped.');
        setStatus('Daily cap. Stopped.');
        stopPolling('daily cap');
        return;
      } else {
        log('Attempt ' + attempts + ': HTTP ' + status + ' ' + String(detail).slice(0, 120));
        setStatus('Unexpected reply. Stopped so nothing is retried blind.');
        stopPolling('unexpected reply');
        return;
      }
    } catch (e) {
      // Unknown outcome: the request may or may not have reached the faucet.
      // Same-nonce repeat resolves it: a repeat never pays twice.
      $('fhc-last').textContent = 'unknown';
      log('Attempt ' + attempts + ': no clear reply (' + e.message + '). Repeating the same nonce once to resolve it.');
      try {
        const retry = await claimOnce(nonce);
        if (retry.status === 200 && retry.data && retry.data.txHash) {
          log('GRANT LANDED on the repeat. txHash: ' + retry.data.txHash);
          stopPolling('GRANT LANDED. txHash: ' + retry.data.txHash);
          return;
        }
        log('Repeat settled as HTTP ' + retry.status + '. Continuing with fresh nonces.');
        lastUnknownNonce = null;
      } catch (e2) {
        log('Repeat also unclear. Nonce ' + nonce + ' is unknown; continuing with a fresh higher nonce.');
        lastUnknownNonce = nonce;
      }
    }
    if (!running) return;
    const waitMs = 8000 + Math.random() * 6000;
    setStatus('polling, next try in ' + Math.round(waitMs / 1000) + 's');
    timer = setTimeout(pollLoop, waitMs);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Show one unlocked account as the wallet to be confirmed. The confirm
  // box resets every time the shown account changes.
  function showPair(entry) {
    pair = entry.pair;
    walletAddress = pair.address;
    $('fhc-confirm').checked = false;
    let idHtml = 'Wallet: <b>' + walletAddress + '</b>';
    if (entry.name) idHtml += '<br>Account name: ' + escapeHtml(entry.name);
    if (pair.type === 'ed25519') {
      idHtml += '<br>DID: <b>' + didFromPubkey(pair.publicKey) + '</b>';
    } else {
      idHtml += '<br>This wallet signs with ' + pair.type + '. The claim needs only the wallet address, so there is no DID line for this wallet type.';
    }
    $('fhc-id').innerHTML = idHtml;
    updateStart();
  }

  $('fhc-pick').addEventListener('change', () => {
    if (running) return;
    const entry = unlockedEntries[Number($('fhc-pick').value)];
    if (entry) {
      showPair(entry);
      log('Account picked. Check the wallet shown is the one to claim with.');
    }
  });

  $('fhc-unlock').addEventListener('click', async () => {
    const file = $('fhc-file').files[0];
    const password = $('fhc-pass').value;
    if (!file) { log('Pick your wallet.json file first.'); return; }
    if (!password) { log('Type your keystore password first.'); return; }
    setStatus('unlocking, this takes a second');
    try {
      const json = JSON.parse(await file.text());
      unlockedEntries = await unlockFile(json, password);
      $('fhc-pass').value = '';
      const pick = $('fhc-pick');
      pick.innerHTML = '';
      if (unlockedEntries.length > 1) {
        unlockedEntries.forEach((entry, i) => {
          const opt = document.createElement('option');
          opt.value = String(i);
          opt.textContent = (entry.name ? entry.name + ' - ' : '') + entry.pair.address;
          pick.appendChild(opt);
        });
        $('fhc-pickwrap').style.display = '';
        log('This backup holds ' + unlockedEntries.length + ' accounts. Pick the one to claim with in the list above.');
      } else {
        $('fhc-pickwrap').style.display = 'none';
      }
      showPair(unlockedEntries[0]);
      log('Unlocked. Check the wallet above is yours, tick "This is my wallet", then start polling.');
      setStatus('unlocked. Confirm the wallet is yours to start polling.');
      faucetStatus();
    } catch (e) {
      pair = null;
      walletAddress = null;
      unlockedEntries = [];
      $('fhc-pickwrap').style.display = 'none';
      updateStart();
      log('Unlock failed: ' + e.message);
      setStatus('unlock failed');
    }
  });
  $('fhc-confirm').addEventListener('change', updateStart);
  $('fhc-start').addEventListener('click', () => {
    if (!pair) { log('Unlock the keystore first.'); return; }
    if (!$('fhc-confirm').checked) { log('Tick "This is my wallet" first.'); return; }
    if (running) return;
    running = true;
    attempts = 0;
    $('fhc-count').textContent = '0';
    $('fhc-start').disabled = true;
    $('fhc-stop').disabled = false;
    setStatus('polling');
    log('Polling started. Leave this tab open until a grant lands.');
    pollLoop();
  });
  $('fhc-stop').addEventListener('click', () => {
    pair = null;
    walletAddress = null;
    unlockedEntries = [];
    $('fhc-pickwrap').style.display = 'none';
    $('fhc-pass').value = '';
    $('fhc-confirm').checked = false;
    log('Stopped. Key unlocked state cleared. Unlock again to restart.');
    stopPolling('stopped by you');
  });
})();
