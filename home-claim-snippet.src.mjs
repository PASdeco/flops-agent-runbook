// Flop home claim poller (shareable version) - readable source.
// Paste the BUILT file (home-claim-snippet-shareable.js) into the console of
// the chat.flop.network tab. Do not paste this source.
// Build: ./node_modules/.bin/esbuild home-claim-snippet-shareable.src.mjs --bundle --minify --format=iife --outfile=home-claim-snippet-shareable.js
// Run from ~/workspace/flops-labs/aturu (esbuild, tweetnacl, scrypt-js and
// @noble/hashes live in its node_modules).
// Test: node home-claim-snippet-shareable.test.mjs (never prints secrets).
//
// This version works with ANY ed25519 Polkadot keystore. It is not tied to one
// wallet: after unlock it shows you the wallet address and DID that the
// keystore opens, and polling only starts once you tick "This is my wallet"
// to confirm the wallet shown is yours.
//
// What it does:
//  - Reads a Polkadot keystore file (wallet.json) that YOU pick, on YOUR machine.
//  - Unlocks it with a password YOU type, only inside this tab.
//  - Shows the wallet address and DID derived from the keystore, for you to check.
//  - Polls the official Flop faucet (faucet.flop.network) every 8 to 14 seconds
//    with a fresh signed claim, until a grant lands.
//  - Stops on its own when a grant lands, when the IP is in cooldown, or when
//    the faucet says the daily cap or the spend rule blocks it.
//
// What it never does:
//  - It never sends your keystore, your password, your seed or your DID secret
//    anywhere. The only network call is a signed claim POST to faucet.flop.network
//    and a status GET to faucet.flop.network/limits.
//  - It never signs anything except the official faucet claim message.
//
// Why it must run in the chat tab: the faucet only accepts claim requests from
// the chat.flop.network origin, so a local file or any other page cannot reach
// it. That is the faucet's own rule, checked live on 2026-12-07.
import nacl from 'tweetnacl';
import scryptPkg from 'scrypt-js';
import { blake2b } from '@noble/hashes/blake2.js';
const { syncScrypt } = scryptPkg;

const GENESIS = '0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const FAUCET = 'https://faucet.flop.network';
const CLAIM_PATH = '/v1/testnet/agent-claims';
const SS58_FORMAT = 42;
const ALLOWED_SCRYPT = [
  { N: 8192, p: 10, r: 8 }, { N: 16384, p: 5, r: 8 }, { N: 32768, p: 3, r: 8 },
  { N: 32768, p: 1, r: 8 }, { N: 65536, p: 2, r: 8 }, { N: 131072, p: 1, r: 8 }
];
// PKCS8 header for an ed25519 seed, as written by the Polkadot keystore format.
const PKCS8_HEADER = [0x30, 0x53, 0x02, 0x01, 0x01, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function hexToU8a(hex) {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
  return out;
}
function u8aToHex(u8a) {
  return Array.from(u8a).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function b64ToU8a(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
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
function addressFromPubkey(pubkey) {
  // SS58 (format 42): base58(format byte || public key || first 2 bytes of
  // blake2b-512('SS58PRE' || format byte || public key)).
  const data = new Uint8Array(1 + pubkey.length);
  data[0] = SS58_FORMAT;
  data.set(pubkey, 1);
  const prefix = new TextEncoder().encode('SS58PRE');
  const full = new Uint8Array(prefix.length + data.length);
  full.set(prefix);
  full.set(data, prefix.length);
  const hash = blake2b(full, { dkLen: 64 });
  const payload = new Uint8Array(data.length + 2);
  payload.set(data);
  payload.set(hash.subarray(0, 2), data.length);
  return base58Encode(payload);
}

// Decode a Polkadot JSON keystore with a password. Returns the keypair.
// Throws with a plain message on a wrong password or a bad file.
function decodeKeystore(json, password) {
  if (!json || typeof json.encoded !== 'string') throw new Error('That file is not a keystore (no encoded field).');
  if (!Array.isArray(json.encoding?.content) || !json.encoding.content.includes('ed25519')) {
    throw new Error('That keystore is not an ed25519 keystore.');
  }
  if (!json.encoding.type?.includes('scrypt') || !json.encoding.type?.includes('xsalsa20-poly1305')) {
    throw new Error('That keystore uses an encoding this tool does not support.');
  }
  const raw = json.encoded.startsWith('0x') ? hexToU8a(json.encoded) : b64ToU8a(json.encoded);
  if (raw.length < 44 + 24 + 16) throw new Error('That keystore file looks truncated.');
  const salt = raw.subarray(0, 32);
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const N = view.getUint32(32, true);
  const p = view.getUint32(36, true);
  const r = view.getUint32(40, true);
  if (!ALLOWED_SCRYPT.some((a) => a.N === N && a.p === p && a.r === r)) {
    throw new Error('That keystore uses scrypt settings outside the safe list. Stopped.');
  }
  const derived = syncScrypt(new TextEncoder().encode(password), salt, N, r, p, 64);
  const nonce = raw.subarray(44, 68);
  const ciphertext = raw.subarray(68);
  const plain = nacl.secretbox.open(ciphertext, nonce, derived.subarray(0, 32));
  if (!plain) throw new Error('Wrong password, or that file is not your keystore.');
  for (let i = 0; i < PKCS8_HEADER.length; i++) {
    if (plain[i] !== PKCS8_HEADER[i]) throw new Error('That keystore did not decode to an ed25519 seed. Stopped.');
  }
  const seed = plain.subarray(16, 48);
  const pair = nacl.sign.keyPair.fromSeed(seed);
  return pair;
}

function signClaim(pair, address, nonce) {
  const message = `flop-faucet-agent/v1|${GENESIS}|${address}|${nonce}`;
  const sig = nacl.sign.detached(new TextEncoder().encode(message), pair.secretKey);
  return { address, nonce: String(nonce), signature: '0x' + u8aToHex(sig) };
}

export { decodeKeystore, signClaim, didFromPubkey, addressFromPubkey, GENESIS };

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
    '<div>Status: <span id="fhc-status">waiting for keystore</span></div>' +
    '<div style="margin:8px 0"><label>Keystore file (wallet.json):<br><input id="fhc-file" type="file" accept=".json,application/json" style="width:100%"></label></div>' +
    '<div style="margin:8px 0"><label>Keystore password:<br><input id="fhc-pass" type="password" autocomplete="off" style="width:100%;padding:6px;box-sizing:border-box"></label></div>' +
    '<div><button id="fhc-unlock" style="padding:7px 12px">Unlock + verify</button> ' +
    '<button id="fhc-start" disabled style="padding:7px 12px">Start polling</button> ' +
    '<button id="fhc-stop" disabled style="padding:7px 12px">Stop</button></div>' +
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
  let running = false;
  let timer = null;
  let attempts = 0;
  let lastNonce = 0;
  let lastUnknownNonce = null;

  function updateStart() {
    $('fhc-start').disabled = !(pair && $('fhc-confirm').checked);
  }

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
    const body = signClaim(pair, walletAddress, nonce);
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

  $('fhc-unlock').addEventListener('click', async () => {
    const file = $('fhc-file').files[0];
    const password = $('fhc-pass').value;
    if (!file) { log('Pick your wallet.json file first.'); return; }
    if (!password) { log('Type your keystore password first.'); return; }
    setStatus('unlocking, this takes a second');
    try {
      const json = JSON.parse(await file.text());
      pair = decodeKeystore(json, password);
      walletAddress = addressFromPubkey(pair.publicKey);
      $('fhc-pass').value = '';
      $('fhc-confirm').checked = false;
      $('fhc-id').innerHTML = 'Wallet: <b>' + walletAddress + '</b><br>DID: <b>' + didFromPubkey(pair.publicKey) + '</b>';
      log('Unlocked. Check the wallet above is yours, tick "This is my wallet", then start polling.');
      setStatus('unlocked. Confirm the wallet is yours to start polling.');
      updateStart();
      faucetStatus();
    } catch (e) {
      pair = null;
      walletAddress = null;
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
    $('fhc-pass').value = '';
    $('fhc-confirm').checked = false;
    log('Stopped. Key unlocked state cleared. Unlock again to restart.');
    stopPolling('stopped by you');
  });
  log('Ready. Pick wallet.json, type the password, unlock, check the wallet shown is yours, tick "This is my wallet", then start polling.');
})();
