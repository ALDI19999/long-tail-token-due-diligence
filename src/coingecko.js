// Klien CoinGecko — dua permukaan data:
//  1) REST api.coingecko.com (atau pro-api.coingecko.com bila ada kunci Analyst/Pro)
//  2) GeckoTerminal api.geckoterminal.com — API on-chain milik CoinGecko, publik tanpa kunci.
// Setiap hasil membawa URL persis yang diambil, supaya memo bisa menautkan sumbernya.
import { config } from './config.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, headers = {}, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(10_000) });
      if (res.status === 429 || res.status >= 500) {
        await sleep(1200 * (i + 1));
        lastErr = new Error(`HTTP ${res.status} for ${url}`);
        continue;
      }
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} for ${url}`);
        err.status = res.status;
        throw err;
      }
      return await res.json();
    } catch (e) {
      if (e.status) throw e;
      lastErr = e;
      await sleep(1200 * (i + 1));
    }
  }
  throw lastErr;
}

function cgBase() {
  if (config.cgApiKey && config.cgKeyType === 'pro') return 'https://pro-api.coingecko.com/api/v3';
  return 'https://api.coingecko.com/api/v3';
}
function cgHeaders() {
  if (!config.cgApiKey) return {};
  return config.cgKeyType === 'pro'
    ? { 'x-cg-pro-api-key': config.cgApiKey }
    : { 'x-cg-demo-api-key': config.cgApiKey };
}

// --- CoinGecko REST ---

// Data koin dari alamat kontrak Solana. null bila token belum terdaftar di CoinGecko utama (404).
export async function getCoinByContract(mint) {
  const url = `${cgBase()}/coins/solana/contract/${mint}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`;
  try {
    const json = await fetchJson(url, cgHeaders());
    return { data: json, url };
  } catch (e) {
    if (e.status === 404) return { data: null, url };
    throw e;
  }
}

let categoryMapCache = null;
// Pemetaan nama kategori -> id kategori (untuk /coins/markets?category=).
export async function getCategoryId(name) {
  const url = `${cgBase()}/coins/categories/list`;
  if (!categoryMapCache) {
    const list = await fetchJson(url, cgHeaders());
    categoryMapCache = new Map(list.map((c) => [String(c.name).toLowerCase(), c.category_id]));
  }
  return { id: categoryMapCache.get(String(name).toLowerCase()) ?? null, url };
}

// Token teratas satu kategori by market cap — bahan pembanding se-kategori.
export async function getCategoryPeers(categoryId, perPage = 10) {
  const url = `${cgBase()}/coins/markets?vs_currency=usd&category=${encodeURIComponent(categoryId)}&order=market_cap_desc&per_page=${perPage}&page=1&sparkline=false&price_change_percentage=24h`;
  const json = await fetchJson(url, cgHeaders());
  return { data: json, url };
}

// --- GeckoTerminal (CoinGecko Onchain) ---

const GT = 'https://api.geckoterminal.com/api/v2';

export async function getOnchainToken(mint) {
  const url = `${GT}/networks/solana/tokens/${mint}`;
  try {
    const json = await fetchJson(url);
    return { data: json?.data ?? null, url };
  } catch (e) {
    if (e.status === 404) return { data: null, url };
    throw e;
  }
}

// Pool-pool token, diurutkan cadangan USD terbesar dulu (diurutkan di klien).
export async function getTopPools(mint, limit = 10) {
  const url = `${GT}/networks/solana/tokens/${mint}/pools?page=1`;
  let json;
  try {
    json = await fetchJson(url);
  } catch (e) {
    if (e.status === 404) return { data: [], url }; // no pools: still cite the exact URL fetched
    throw e;
  }
  const pools = (json?.data ?? [])
    .map((p) => ({
      address: p.attributes?.address,
      name: p.attributes?.name,
      dex: p.relationships?.dex?.data?.id ?? null,
      reserveUsd: Number(p.attributes?.reserve_in_usd ?? 0),
      volume24hUsd: Number(p.attributes?.volume_usd?.h24 ?? 0),
      createdAt: p.attributes?.pool_created_at ?? null,
      url: `https://www.geckoterminal.com/solana/pools/${p.attributes?.address}`,
    }))
    .sort((a, b) => b.reserveUsd - a.reserveUsd)
    .slice(0, limit);
  return { data: pools, url };
}
