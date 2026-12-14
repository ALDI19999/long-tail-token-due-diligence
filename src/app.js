// Shared web handler: local server (src/server.js) and the hosted demo
// (api/index.js on Vercel) run exactly this code — no separate demo build.
//   GET  /                 -> form input mint
//   GET  /memo?mint=...    -> memo HTML
//   GET  /api/memo?mint=...-> memo JSON
// Results are cached 60s per mint to stay friendly to public rate limits.
import { runDueDiligence, isValidMint } from './agent.js';
import { renderHtml } from './memo.js';

const cache = new Map(); // mint -> { at, memo }
async function memoFor(mint) {
  const hit = cache.get(mint);
  if (hit && Date.now() - hit.at < 60_000) return hit.memo;
  const memo = await runDueDiligence(mint);
  if (cache.size >= 100) cache.delete(cache.keys().next().value);
  cache.set(mint, { at: Date.now(), memo });
  return memo;
}

export const homeHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Token Due-Diligence Agent</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:3rem auto;padding:0 1rem;line-height:1.55;color:#1c2430}
input{width:100%;padding:.6rem;font-size:1rem;box-sizing:border-box}button{padding:.6rem 1.2rem;font-size:1rem;margin-top:.6rem}
.examples{color:#66707c;font-size:.92rem}footer{margin-top:2.5rem;color:#66707c;font-size:.85rem}</style></head><body>
<h1>🔎 Token Due-Diligence Agent</h1>
<p>Enter a Solana token mint address. The agent builds a due-diligence memo —
price &amp; history, pool liquidity, holder concentration, security flags,
category peers — with <strong>every figure linked to its source</strong>.
A keyless run takes ~15–25 seconds (public rate limits); missing data is
marked unavailable, never guessed, and an unverifiable address is capped at
INSUFFICIENT DATA instead of reading as low risk.</p>
<form action="/memo" method="get">
<input name="mint" placeholder="Example: DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 (BONK)" required>
<button type="submit">Build memo</button></form>
<p class="examples">Try:
<a href="/memo?mint=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263">BONK</a> ·
<a href="/memo?mint=EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm">WIF</a> ·
<a href="/memo?mint=11111111111111111111111111111111">unknown address (insufficient-data cap)</a></p>
<footer><a href="https://www.coingecko.com">Data by CoinGecko API</a> · On-chain data via Solana JSON-RPC · Not financial advice.</footer>
</body></html>`;

export async function handleRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/' || url.pathname === '/api' || url.pathname === '/api/index') {
      // /api/index is the Vercel rewrite target for the home page too; the
      // original path is preserved in ?__path by vercel.json rewrites.
      const path = url.searchParams.get('__path') ?? url.pathname;
      if (path === '/memo' || path === '/api/memo') return await memoResponse(url, path, res);
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(homeHtml);
    }
    if (url.pathname === '/memo' || url.pathname === '/api/memo') {
      return await memoResponse(url, url.pathname, res);
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  } catch (e) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`Failed to build memo: ${e.message}`);
  }
}

async function memoResponse(url, path, res) {
  const mint = (url.searchParams.get('mint') ?? '').trim();
  if (!mint) {
    res.writeHead(400, { 'content-type': 'text/plain' });
    return res.end('The mint parameter is required.');
  }
  if (!isValidMint(mint)) {
    res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Invalid Solana mint address (expected 32–44 base58 characters).');
  }
  const memo = await memoFor(mint);
  if (path === '/api/memo') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(memo, null, 2));
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  return res.end(renderHtml(memo));
}
