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
  L.push(`# Memo Due-Diligence — ${m.identity.name} (${m.identity.symbol})`);
  L.push('');
  L.push(`- Mint (Solana): \`${m.mint}\``);
  L.push(`- CoinGecko ID: ${m.identity.coingeckoId ?? '— (belum terdaftar di CoinGecko utama)'}`);
  L.push(`- Kategori: ${m.identity.categories.join(', ') || '—'}`);
  L.push(`- Dibuat: ${m.generatedAt}`);
  L.push('');
  L.push(`## Vonis risiko: ${m.risk.band} — skor ${m.risk.score}/100`);
  L.push('');
  L.push('## Harga & riwayat');
  for (const f of m.priceFigures) L.push(`- ${f.label}: **${f.value}** _(sumber: ${f.source})_`);
  L.push('');
  L.push('## Likuiditas (pool teratas)');
  if (m.pools.length) {
    L.push('| Pool | DEX | Cadangan USD | Volume 24j | Dibuat |');
    L.push('|---|---|---:|---:|---|');
    for (const p of m.pools) {
      L.push(`| ${p.name ?? p.address} | ${p.dex ?? '—'} | $${p.reserveUsd.toLocaleString('en-US')} | $${p.volume24hUsd.toLocaleString('en-US')} | ${String(p.createdAt ?? '—').slice(0, 10)} |`);
    }
  } else L.push('_Tidak ada data pool dari GeckoTerminal._');
  L.push('');
  L.push('## Konsentrasi holder');
  if (m.holders) {
    L.push(`- Top-1: **${(m.holders.top1Share * 100).toFixed(2)}%** suplai`);
    L.push(`- Top-10: **${(m.holders.top10Share * 100).toFixed(2)}%** suplai`);
    L.push(`- Top-20: **${(m.holders.top20Share * 100).toFixed(2)}%** suplai`);
  } else L.push('_Data holder tidak tersedia dari RPC publik saat pengambilan (rate-limit) — tidak ditebak._');
  L.push('');
  L.push('## Flag keamanan (aturan deterministik)');
  for (const f of m.flags) L.push(`- ${flagIcon(f.level)} **${f.title}** — ${f.evidence} _(sumber: ${f.source})_`);
  L.push('');
  L.push(`## Pembanding se-kategori${m.peerCategory ? ` (${m.peerCategory})` : ''}`);
  if (m.peers.length) {
    L.push('| # | Token | Harga | Market cap | 24j |');
    L.push('|---:|---|---:|---:|---:|');
    m.peers.forEach((p, i) => {
      L.push(`| ${i + 1} | ${p.name} (${p.symbol}) | ${fmtPrice(p.priceUsd)} | $${Number(p.marketCapUsd ?? 0).toLocaleString('en-US')} | ${p.change24h == null ? '—' : p.change24h.toFixed(2) + '%'} |`);
    });
    L.push(m.subjectRank ? `\nPosisi token subjek di kategori: **#${m.subjectRank}** by market cap.` : '\nToken subjek tidak masuk 10 besar kategorinya by market cap.');
  } else L.push('_Tidak ada data kategori/pembanding dari CoinGecko._');
  L.push('');
  L.push('## Sumber (diambil ' + m.generatedAt + ')');
  for (const s of m.sources) L.push(`- ${s.label}: ${s.url}`);
  L.push('');
  L.push('---');
  L.push('Data by CoinGecko API · Data on-chain via Solana JSON-RPC · Memo ini bukan saran keuangan.');
  return L.join('\n');
}

export function renderHtml(m) {
  const figRows = m.priceFigures
    .map((f) => `<tr><td>${esc(f.label)}</td><td><strong>${esc(f.value)}</strong></td><td class="src">${esc(f.source)}</td></tr>`)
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
    ? `<p>Top-1: <strong>${(m.holders.top1Share * 100).toFixed(2)}%</strong> · Top-10: <strong>${(m.holders.top10Share * 100).toFixed(2)}%</strong> · Top-20: <strong>${(m.holders.top20Share * 100).toFixed(2)}%</strong> suplai</p>`
    : '<p><em>Data holder tidak tersedia dari RPC publik saat pengambilan (rate-limit) — tidak ditebak.</em></p>';
  const srcList = m.sources.map((s) => `<li>${esc(s.label)}: <a href="${esc(s.url)}">${esc(s.url)}</a></li>`).join('');

  return `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Memo — ${esc(m.identity.name)} (${esc(m.identity.symbol)})</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;line-height:1.5;color:#1c2430}
table{border-collapse:collapse;width:100%;margin:.5rem 0 1rem}td,th{border:1px solid #d5dbe3;padding:.35rem .5rem;text-align:left;font-size:.92rem}
.src{color:#66707c;font-size:.82rem}.verdict{font-size:1.15rem}footer{margin-top:2rem;color:#66707c;font-size:.85rem}</style></head><body>
<h1>Memo Due-Diligence — ${esc(m.identity.name)} (${esc(m.identity.symbol)})</h1>
<p>Mint: <code>${esc(m.mint)}</code> · CoinGecko ID: ${esc(m.identity.coingeckoId ?? '—')} · Dibuat: ${esc(m.generatedAt)}</p>
<p class="verdict">Vonis risiko: <strong>${esc(m.risk.band)}</strong> — skor <strong>${m.risk.score}/100</strong></p>
<h2>Harga &amp; riwayat</h2><table>${figRows}</table>
<h2>Likuiditas (pool teratas)</h2>${m.pools.length ? `<table><tr><th>Pool</th><th>DEX</th><th>Cadangan USD</th><th>Volume 24j</th><th>Dibuat</th></tr>${poolRows}</table>` : '<p><em>Tidak ada data pool.</em></p>'}
<h2>Konsentrasi holder</h2>${holderBlock}
<h2>Flag keamanan (aturan deterministik)</h2><ul>${flagRows}</ul>
<h2>Pembanding se-kategori${m.peerCategory ? ` (${esc(m.peerCategory)})` : ''}</h2>
${m.peers.length ? `<table><tr><th>#</th><th>Token</th><th>Harga</th><th>Market cap</th><th>24j</th></tr>${peerRows}</table>${m.subjectRank ? `<p>Posisi token subjek: <strong>#${m.subjectRank}</strong> by market cap.</p>` : '<p>Token subjek tidak masuk 10 besar kategorinya.</p>'}` : '<p><em>Tidak ada data kategori.</em></p>'}
<h2>Sumber</h2><ul>${srcList}</ul>
<footer>Data by CoinGecko API · Data on-chain via Solana JSON-RPC · Memo ini bukan saran keuangan.</footer>
</body></html>`;
}
