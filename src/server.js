// Web tipis (node:http, tanpa dependensi):
//   GET  /                 -> form input mint
//   GET  /memo?mint=...    -> memo HTML
//   GET  /api/memo?mint=...-> memo JSON
// Hasil di-cache 60 detik per mint agar ramah rate-limit API publik.
import { createServer } from 'node:http';
import { config } from './config.js';
import { runDueDiligence } from './agent.js';
import { renderHtml } from './memo.js';

const cache = new Map(); // mint -> { at, memo }
async function memoFor(mint) {
  const hit = cache.get(mint);
  if (hit && Date.now() - hit.at < 60_000) return hit.memo;
  const memo = await runDueDiligence(mint);
  cache.set(mint, { at: Date.now(), memo });
  return memo;
}

const home = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Token Due-Diligence Agent</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:3rem auto;padding:0 1rem;line-height:1.55;color:#1c2430}
input{width:100%;padding:.6rem;font-size:1rem}button{padding:.6rem 1.2rem;font-size:1rem;margin-top:.6rem}
footer{margin-top:2.5rem;color:#66707c;font-size:.85rem}</style></head><body>
<h1>🔎 Token Due-Diligence Agent</h1>
<p>Enter a Solana token mint address. The agent builds a due-diligence memo —
price &amp; history, pool liquidity, holder concentration, security flags,
category peers — with <strong>every figure linked to its source</strong>.</p>
<form action="/memo" method="get">
<input name="mint" placeholder="Example: DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 (BONK)" required>
<button type="submit">Build memo</button></form>
<footer>Data by CoinGecko API · Data on-chain via Solana JSON-RPC · Not financial advice.</footer>
</body></html>`;

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(home);
    }
    if (url.pathname === '/memo' || url.pathname === '/api/memo') {
      const mint = (url.searchParams.get('mint') ?? '').trim();
      if (!mint) {
        res.writeHead(400, { 'content-type': 'text/plain' });
        return res.end('The mint parameter is required.');
      }
      const memo = await memoFor(mint);
      if (url.pathname === '/api/memo') {
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify(memo, null, 2));
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(renderHtml(memo));
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  } catch (e) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`Failed to build memo: ${e.message}`);
  }
});

server.listen(config.port, () => {
  console.log(`Token Due-Diligence Agent running at http://localhost:${config.port}`);
});
