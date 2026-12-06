# UJI — Token Due-Diligence Agent

Tanggal uji: Jumat 5 Des 2026, ±12:00–12:12 WIB (05:00–05:12 UTC).
Mode: TANPA kunci API (endpoint publik CoinGecko + GeckoTerminal + RPC publik Solana) —
persis mode yang akan dipakai juri dari README sebelum kunci Analyst dipasang.

## Uji end-to-end CLI (3 mint nyata)

| Token | Mint | Hasil | Skor risiko | Catatan |
|---|---|---|---|---|
| BONK | `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | ✅ memo lengkap | 97/100 — RENDAH | Pembanding: Solana Meme, subjek #3 by market cap |
| JUP | `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` | ✅ memo lengkap | 97/100 — RENDAH | Pembanding: Solana Ecosystem; likuiditas pool teratas $2.777.811 |
| WIF | `EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm` | ✅ memo lengkap | 87/100 — RENDAH | Flag ⚠️ konsentrasi pool terbukti bekerja: pool terbesar = 95,6% likuiditas terbaca → −10 poin |

Perintah: `node src/cli.js <mint>` (Markdown) dan `node src/cli.js <mint> --json`.
Waktu jalan per memo: ±15–18 detik (didominasi rate-limit endpoint publik + retry RPC).

## Uji server web

- `PORT=8799 node src/server.js` → `GET /` form tampil ✅
- `GET /api/memo?mint=<WIF>` → JSON memo lengkap ✅
- `GET /memo?mint=<WIF>` → HTML memo, atribusi "Data by CoinGecko API" ada ✅
- Cache 60 detik per mint bekerja (respons kedua instan dari cache).

## Cek silang angka vs sumber mentah (BONK, 5 Des ±05:11 UTC)

| Figur | Di memo | Respons mentah sumber | Cocok |
|---|---|---|---|
| Harga USD | $0.00000176 | CoinGecko `current_price.usd` = 0.00000176 | ✅ persis |
| Market cap | $154,808,611 | CoinGecko `market_cap.usd` = 154808611 | ✅ persis |
| Harga on-chain | (figur GT) | GeckoTerminal `price_usd` = 0.0000017634 | ✅ konsisten |
| Suplai beredar | 87,994,263,093,845.17 | Solana RPC `uiAmountString` = 87994263093845.17632 | ✅ persis |

## Keterbatasan yang terverifikasi (jujur, bukan ditebak)

- **Konsentrasi holder**: `getTokenLargestAccounts` kena rate-limit/blok di SEMUA
  endpoint RPC publik yang dicoba dari VM ini (mainnet-beta 429 berulang,
  publicnode "Request blocked", dRPC & Alchemy demo timeout). Memo menandai
  seksi ini "tidak tersedia dari RPC publik" dan memberi penalti info −3 —
  angka TIDAK pernah dikarang. Perbaikan: isi `SOLANA_RPC_URL` dengan RPC
  khusus (mis. Helius gratis) di `.env` — kode langsung membacanya tanpa ubahan.
- Endpoint publik CoinGecko membatasi laju; agen memakai retry + backoff dan
  server memakai cache 60 detik. Kunci Analyst (500 RPM) menghilangkan
  kebanyakan jeda ini — integrasinya langkah terakhir (lihat README).
