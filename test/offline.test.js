// Offline tests: deterministic flag engine + memo renderer.
// No network, no API key. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFlags } from '../src/analyze.js';
import { renderMarkdown, renderHtml } from '../src/memo.js';
import { numOrNull, isValidMint } from '../src/agent.js';
import { readFileSync } from 'node:fs';

const cleanCtx = {
  mintInfo: { mintAuthority: null, freezeAuthority: null },
  holders: { top1Share: 0.05, top10Share: 0.2, top20Share: 0.3 },
  liquidity: { totalUsd: 500000, topPoolShare: 0.5, volume24hUsd: 50000 },
  coinListed: true,
  priceChange24h: 2,
};

test('clean token scores 100 LOW with English flag titles', () => {
  const r = buildFlags(cleanCtx);
  assert.equal(r.score, 100);
  assert.equal(r.band, 'LOW');
  assert.ok(r.flags.some((f) => f.title === 'Mint authority revoked'));
  assert.ok(r.flags.every((f) => !/suplai|Likuiditas|RENDAH/.test(f.title + f.evidence)));
});

test('active authorities + thin liquidity are penalized deterministically', () => {
  const r = buildFlags({
    mintInfo: { mintAuthority: 'X', freezeAuthority: 'Y' },
    holders: { top1Share: 0.25, top10Share: 0.6, top20Share: 0.7 },
    liquidity: { totalUsd: 5000, topPoolShare: 0.95, volume24hUsd: 100 },
    coinListed: false,
    priceChange24h: 80,
  });
  // 25 mint + 10 freeze + 25 top10 + 25 top1 + 25 liquidity + 10 pool-conc
  // + 3 listing + 10 volatility = 133 penalty, floored at 0.
  assert.equal(r.score, 0);
  assert.equal(r.band, 'VERY HIGH');
  assert.equal(buildFlags(cleanCtx).score, buildFlags(cleanCtx).score);
});

test('missing data is never guessed and never reads as low risk', () => {
  const r = buildFlags({ mintInfo: null, holders: null, liquidity: null, coinListed: true, priceChange24h: null });
  assert.ok(r.flags.some((f) => /never guessed/.test(f.evidence)));
  // Kill-test: an unknown/non-token address must not score LOW.
  assert.equal(r.band, 'INSUFFICIENT DATA');
  assert.ok(r.score <= 29);
  assert.ok(r.flags.some((f) => f.id === 'insufficient-data'));
});

test('markdown and HTML memos render in English with attribution', () => {
  const r = buildFlags(cleanCtx);
  const m = {
    identity: { name: 'Test', symbol: 'T', coingeckoId: 'test', categories: ['x'] },
    mint: 'MINT', generatedAt: '2026-12-12T00:00:00Z',
    risk: { band: r.band, score: r.score },
    priceFigures: [{ label: 'Price (USD)', value: '$1', source: 'CoinGecko REST' }],
    pools: [], holders: null, flags: r.flags,
    peerCategory: null, peers: [], subjectRank: null,
    sources: [{ label: 'CoinGecko', url: 'https://example.invalid' }],
  };
  const md = renderMarkdown(m);
  assert.match(md, /Risk verdict: LOW — score 100\/100/);
  assert.match(md, /Data by CoinGecko API/);
  assert.doesNotMatch(md, /Vonis|RENDAH|suplai|saat pengambilan|tidak ditebak/);
  assert.match(md, /Holder data unavailable from public RPC at fetch time/);
  const html = renderHtml(m);
  assert.match(html, /lang="en"/);
  assert.match(html, /Risk verdict/);
  assert.doesNotMatch(html, /Vonis|RENDAH|suplai|saat pengambilan|tidak ditebak/);
});

test('failed CoinGecko lookup is unknown listing, never claimed unlisted', () => {
  const r = buildFlags({ ...cleanCtx, coinListed: false, coinLookupFailed: true });
  assert.ok(r.flags.some((f) => f.title === 'CoinGecko lookup unavailable'));
  assert.ok(!r.flags.some((f) => f.title === 'Not listed on main CoinGecko'));
  const unlisted = buildFlags({ ...cleanCtx, coinListed: false, coinLookupFailed: false });
  assert.ok(unlisted.flags.some((f) => f.title === 'Not listed on main CoinGecko'));
});

test('web UI home and error strings are English', () => {
  const serverSrc = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(serverSrc, /Masukkan|Contoh:|Susun memo|Gagal menyusun|Bukan saran/);
  assert.match(serverSrc, /Enter a Solana token mint address/);
});

test('absent source fields stay absent — never a fabricated $0', () => {
  assert.equal(numOrNull(null), null);
  assert.equal(numOrNull(undefined), null);
  assert.equal(numOrNull(''), null);
  assert.equal(numOrNull('0'), 0);
  assert.equal(numOrNull('1.5'), 1.5);
  assert.ok(isValidMint('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'));
  assert.ok(!isValidMint('not-a-mint'));
});

test('non-mint address is flagged as such, not as revoked authorities', () => {
  const r = buildFlags({ mintInfo: null, mintStatus: 'not-mint', holders: null, liquidity: null, coinListed: false, priceChange24h: null });
  assert.ok(r.flags.some((f) => f.id === 'not-mint' && f.level === 'critical'));
  assert.ok(!r.flags.some((f) => /revoked/.test(f.title)));
  assert.ok(!r.flags.some((f) => f.id === 'holders'));
  assert.equal(r.band, 'INSUFFICIENT DATA');
  assert.ok(r.score <= 29);
});

test('every figure carries a clickable source link and the score breakdown', () => {
  const r = buildFlags({ ...cleanCtx, holders: null });
  const m = {
    identity: { name: 'Test', symbol: 'T', coingeckoId: 'test', categories: [] },
    mint: 'MINT', generatedAt: '2026-12-15T00:00:00Z',
    risk: { band: r.band, score: r.score, breakdown: r.breakdown },
    priceFigures: [{ label: 'Price (USD)', value: '$1', source: 'CoinGecko REST', url: 'https://api.coingecko.com/api/v3/coins/solana/contract/MINT' }],
    pools: [{ name: 'T / SOL', address: 'P', dex: 'orca', reserveUsd: 1, volume24hUsd: 2, createdAt: '2026-01-01', url: 'https://www.geckoterminal.com/solana/pools/P' }],
    holders: null, flags: r.flags, peerCategory: null, peers: [], subjectRank: null,
    sources: [{ label: 'CoinGecko', url: 'https://api.coingecko.com/x' }],
  };
  const md = renderMarkdown(m);
  assert.match(md, /\[CoinGecko REST\]\(https:\/\/api\.coingecko\.com/);
  assert.match(md, /Score breakdown: 100 − 3 \(holders\) = 97/);
  assert.match(md, /\[Data by CoinGecko API\]\(https:\/\/www\.coingecko\.com\)/);
  const html = renderHtml(m);
  assert.match(html, /<a href="https:\/\/api\.coingecko\.com[^"]*">CoinGecko REST<\/a>/);
  assert.match(html, /Score breakdown/);
});
