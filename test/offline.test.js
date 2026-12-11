// Offline tests: deterministic flag engine + memo renderer.
// No network, no API key. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFlags } from '../src/analyze.js';
import { renderMarkdown, renderHtml } from '../src/memo.js';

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

test('missing data is flagged as info, never guessed', () => {
  const r = buildFlags({ mintInfo: null, holders: null, liquidity: null, coinListed: true, priceChange24h: null });
  assert.ok(r.flags.every((f) => f.level === 'info'));
  assert.ok(r.flags.some((f) => /never guessed/.test(f.evidence)));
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
  assert.doesNotMatch(md, /Vonis|RENDAH|suplai/);
  const html = renderHtml(m);
  assert.match(html, /lang="en"/);
  assert.match(html, /Risk verdict/);
  assert.doesNotMatch(html, /Vonis|RENDAH|suplai/);
});
