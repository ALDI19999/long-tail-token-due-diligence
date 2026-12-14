// Klien Solana JSON-RPC — data on-chain untuk konsentrasi holder + authority mint.
// Mencoba rantai endpoint (SOLANA_RPC_URL atau fallback publik) dengan backoff,
// karena getTokenLargestAccounts sering kena rate-limit di endpoint publik.
import { rpcChain } from './config.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rpcCall(method, params) {
  const errors = [];
  for (const url of rpcChain()) {
    for (let i = 0; i < 2; i++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          signal: AbortSignal.timeout(8_000),
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        });
        const json = await res.json();
        if (json?.result !== undefined) return { data: json.result, endpoint: url };
        errors.push(`${url}: ${json?.error?.message ?? 'no result'}`);
        if (json?.error?.code === 429) await sleep(1500 * (i + 1));
      } catch (e) {
        errors.push(`${url}: ${e.message}`);
        await sleep(800 * (i + 1));
      }
    }
  }
  const err = new Error(`${method} failed on every RPC endpoint: ${errors.join(' | ')}`);
  err.method = method;
  throw err;
}

// Info mint: decimals, suplai mentah, mintAuthority, freezeAuthority.
export async function getMintInfo(mint) {
  const { data, endpoint } = await rpcCall('getAccountInfo', [mint, { encoding: 'jsonParsed' }]);
  const parsed = data?.value?.data?.parsed ?? null;
  const info = parsed?.info ?? null;
  // A wallet/program account parses too, but is not a mint: never read its
  // missing authority fields as "revoked".
  if (!info || parsed?.type !== 'mint') return { data: null, endpoint, status: 'not-mint' };
  return {
    data: {
      decimals: info.decimals,
      supplyRaw: info.supply,
      mintAuthority: info.mintAuthority ?? null,
      freezeAuthority: info.freezeAuthority ?? null,
      tokenProgram: data?.value?.data?.program ?? null,
    },
    endpoint,
    status: 'ok',
  };
}

// Total supply (uiAmount) from RPC getTokenSupply.
export async function getTokenSupply(mint) {
  const { data, endpoint } = await rpcCall('getTokenSupply', [mint]);
  return { data: data?.value ?? null, endpoint };
}

// Akun-akun pemegang terbesar (maks 20 dari RPC).
export async function getLargestAccounts(mint) {
  const { data, endpoint } = await rpcCall('getTokenLargestAccounts', [mint]);
  const list = (data?.value ?? []).map((a) => ({
    address: a.address,
    uiAmount: Number(a.uiAmount ?? 0),
  }));
  return { data: list, endpoint };
}
