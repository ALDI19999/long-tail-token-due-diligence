// Konfigurasi: baca .env lokal (parser sederhana, tanpa dependensi) + process.env.
// Semua kunci OPSIONAL — tanpa kunci, aplikasi jalan lewat endpoint publik.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadDotEnv() {
  const p = join(root, '.env');
  if (!existsSync(p)) return {};
  const out = {};
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i > 0) out[t.slice(0, i).trim()] = t.slice(i + 1).trim();
  }
  return out;
}

const fileEnv = loadDotEnv();
const env = (k, d = '') => process.env[k] ?? fileEnv[k] ?? d;

export const config = {
  cgApiKey: env('COINGECKO_API_KEY'),
  cgKeyType: (env('COINGECKO_KEY_TYPE', 'pro') || 'pro').toLowerCase(), // 'pro' | 'demo'
  rpcUrls: (env('SOLANA_RPC_URL') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  port: Number(env('PORT', '8787')) || 8787,
};

// Rantai fallback RPC publik bila SOLANA_RPC_URL tidak diisi.
export const DEFAULT_RPC_URLS = [
  'https://api.mainnet-beta.solana.com',
  'https://solana-rpc.publicnode.com',
];

export function rpcChain() {
  return config.rpcUrls.length ? config.rpcUrls : DEFAULT_RPC_URLS;
}
