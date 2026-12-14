// Renderer memo: objek terstruktur -> Markdown & HTML.
// Keduanya selalu menutup dengan atribusi "Data by CoinGecko API" dan daftar sumber.

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const flagIcon = (level) => ({ ok: '✅', info: 'ℹ️', warn: '⚠️', critical: '🔴' }[level] ?? '');

// Harga kecil (meme coin) jangan sampai tampil "$0" karena pembulatan.
const fmtPrice = (n) => {
  const v = Number(n ?? 0);
  if (v !== 0 && Math.abs(v) < 0.01) return `$${v.toPrecision(3)}`;
  return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
};

export function renderMarkdown(m) {
  const L = [];
  L.push(`# Due-Diligence Memo — ${m.identity.name} (${m.identity.symbol})`);
  L.push('');
  L.push(`- Mint (Solana): \`${m.mint}\``);
  L.push(`- CoinGecko ID: ${m.identity.coingeckoId ?? '— (not listed on main CoinGecko)'}`);
  L.push(`- Categories: ${m.identity.categories.join(', ') || '—'}`);
  L.push(`- Generated: ${m.generatedAt}`);
  L.push('');
  L.push(`## Risk verdict: ${m.risk.band} — score ${m.risk.score}/100`);
  const penalties = (m.risk.breakdown ?? []).filter((b) => b.penalty > 0);
  if (penalties.length) {
    L.push(`Score breakdown: 100 ${penalties.map((b) => `− ${b.penalty} (${b.id})`).join(' ')}` +
      `${m.risk.band === 'INSUFFICIENT DATA' ? ', capped at 29 (insufficient data)' : ''} = ${m.risk.score}. Rules: \`src/analyze.js\`.`);
  }
  L.push('');
  L.push('## Price & history');
  for (const f of m.priceFigures) L.push(`- ${f.label}: **${f.value}** _(source: ${f.url ? `[${f.source}](${f.url})` : f.source})_`);
  L.push('');
  L.push('## Liquidity (top pools)');
  if (m.pools.length) {
    L.push('| Pool | DEX | Reserves USD | 24h volume | Created |');
    L.push('|---|---|---:|---:|---|');
    for (const p of m.pools) {
      L.push(`| [${p.name ?? p.address}](${p.url}) | ${p.dex ?? '—'} | $${p.reserveUsd.toLocaleString('en-US')} | $${p.volume24hUsd.toLocaleString('en-US')} | ${String(p.createdAt ?? '—').slice(0, 10)} |`);
    }
  } else L.push('_No pool data from GeckoTerminal._');
  L.push('');
  L.push('## Holder concentration');
  if (m.holders) {
    L.push(`- Top-1: **${(m.holders.top1Share * 100).toFixed(2)}%** of supply`);
    L.push(`- Top-10: **${(m.holders.top10Share * 100).toFixed(2)}%** of supply`);
    L.push(`- Top-20: **${(m.holders.top20Share * 100).toFixed(2)}%** of supply`);
  } else L.push(`_${m.holdersNote ?? 'Holder data unavailable from public RPC at fetch time (rate-limited) — never guessed.'}_`);
  L.push('');
  L.push('## Security flags (deterministic rules)');
  for (const f of m.flags) L.push(`- ${flagIcon(f.level)} **${f.title}** — ${f.evidence} _(source: ${f.source})_`);
  L.push('');
  L.push(`## Category peers${m.peerCategory ? ` (${m.peerCategory})` : ''}`);
  if (m.peers.length) {
    L.push('| # | Token | Price | Market cap | 24h |');
    L.push('|---:|---|---:|---:|---:|');
    m.peers.forEach((p, i) => {
      L.push(`| ${i + 1} | ${p.name} (${p.symbol}) | ${fmtPrice(p.priceUsd)} | $${Number(p.marketCapUsd ?? 0).toLocaleString('en-US')} | ${p.change24h == null ? '—' : p.change24h.toFixed(2) + '%'} |`);
    });
    L.push(m.subjectRank ? `\nSubject rank in category: **#${m.subjectRank}** by market cap.` : '\nSubject is not in its category top 10 by market cap.');
  } else L.push('_No category/peer data from CoinGecko._');
  L.push('');
  L.push('## Sources (fetched ' + m.generatedAt + ')');
  for (const s of m.sources) L.push(`- ${s.label}: ${s.url}`);
  L.push('');
  L.push('---');
  L.push('[Data by CoinGecko API](https://www.coingecko.com) · On-chain data via Solana JSON-RPC · This memo is not financial advice.');
  return L.join('\n');
}

export function renderHtml(m) {
  const figRows = m.priceFigures
    .map((f) => `<tr><td>${esc(f.label)}</td><td><strong>${esc(f.value)}</strong></td><td class="src">${f.url ? `<a href="${esc(f.url)}">${esc(f.source)}</a>` : esc(f.source)}</td></tr>`)
    .join('');
  const poolRows = m.pools
    .map((p) => `<tr><td><a href="${esc(p.url)}">${esc(p.name ?? p.address)}</a></td><td>${esc(p.dex ?? '—')}</td><td>$${p.reserveUsd.toLocaleString('en-US')}</td><td>$${p.volume24hUsd.toLocaleString('en-US')}</td><td>${esc(String(p.createdAt ?? '—').slice(0, 10))}</td></tr>`)
    .join('');
  const flagRows = m.flags
    .map((f) => `<li>${flagIcon(f.level)} <strong>${esc(f.title)}</strong> — ${esc(f.evidence)} <span class="src">(${esc(f.source)})</span></li>`)
    .join('');
  const peerRows = m.peers
    .map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)} (${esc(p.symbol)})</td><td>${fmtPrice(p.priceUsd)}</td><td>$${Number(p.marketCapUsd ?? 0).toLocaleString('en-US')}</td><td>${p.change24h == null ? '—' : p.change24h.toFixed(2) + '%'}</td></tr>`)
    .join('');
  const holderBlock = m.holders
    ? `<p>Top-1: <strong>${(m.holders.top1Share * 100).toFixed(2)}%</strong> · Top-10: <strong>${(m.holders.top10Share * 100).toFixed(2)}%</strong> · Top-20: <strong>${(m.holders.top20Share * 100).toFixed(2)}%</strong> of supply</p>`
    : `<p><em>${esc(m.holdersNote ?? 'Holder data unavailable from public RPC at fetch time (rate-limited) — never guessed.')}</em></p>`;
  const srcList = m.sources.map((s) => `<li>${esc(s.label)}: <a href="${esc(s.url)}">${esc(s.url)}</a></li>`).join('');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Memo — ${esc(m.identity.name)} (${esc(m.identity.symbol)})</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;line-height:1.5;color:#1c2430}
table{border-collapse:collapse;width:100%;margin:.5rem 0 1rem}td,th{border:1px solid #d5dbe3;padding:.35rem .5rem;text-align:left;font-size:.92rem}
.src{color:#66707c;font-size:.82rem}.verdict{font-size:1.15rem}footer{margin-top:2rem;color:#66707c;font-size:.85rem}</style></head><body>
<h1>Due-Diligence Memo — ${esc(m.identity.name)} (${esc(m.identity.symbol)})</h1>
<p>Mint: <code>${esc(m.mint)}</code> · CoinGecko ID: ${esc(m.identity.coingeckoId ?? '—')} · Generated: ${esc(m.generatedAt)}</p>
<p class="verdict">Risk verdict: <strong>${esc(m.risk.band)}</strong> — score <strong>${m.risk.score}/100</strong></p>
${(m.risk.breakdown ?? []).some((b) => b.penalty > 0) ? `<p class="src">Score breakdown: 100 ${(m.risk.breakdown).filter((b) => b.penalty > 0).map((b) => `− ${b.penalty} (${esc(b.id)})`).join(' ')}${m.risk.band === 'INSUFFICIENT DATA' ? ', capped at 29 (insufficient data)' : ''} = ${m.risk.score}. Rules in src/analyze.js.</p>` : ''}
<h2>Price &amp; history</h2><table>${figRows}</table>
<h2>Liquidity (top pools)</h2>${m.pools.length ? `<table><tr><th>Pool</th><th>DEX</th><th>Reserves USD</th><th>24h volume</th><th>Created</th></tr>${poolRows}</table>` : '<p><em>No pool data.</em></p>'}
<h2>Holder concentration</h2>${holderBlock}
<h2>Security flags (deterministic rules)</h2><ul>${flagRows}</ul>
<h2>Category peers${m.peerCategory ? ` (${esc(m.peerCategory)})` : ''}</h2>
${m.peers.length ? `<table><tr><th>#</th><th>Token</th><th>Price</th><th>Market cap</th><th>24h</th></tr>${peerRows}</table>${m.subjectRank ? `<p>Subject rank: <strong>#${m.subjectRank}</strong> by market cap.</p>` : '<p>Subject is not in its category top 10.</p>'}` : '<p><em>No category data.</em></p>'}
<h2>Sources</h2><ul>${srcList}</ul>
<footer><a href="https://www.coingecko.com">Data by CoinGecko API</a> · On-chain data via Solana JSON-RPC · This memo is not financial advice.</footer>
</body></html>`;
}
