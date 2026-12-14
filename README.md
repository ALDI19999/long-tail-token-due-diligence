# Token Due-Diligence Agent

> Paste a Solana token address. Get a due-diligence memo where **every single number
> is linked to the CoinGecko data (or on-chain record) it came from** — no vibes, no
> fabricated figures, no black-box AI opinion.

Built for the **Long Tail Hackathon — AI Agents with CoinGecko Data** track
(CoinGecko × Superteam Earn), during the hackathon window (December 2026).

**Live demo (no key, no install): https://long-tail-token-due-diligence.vercel.app**
— paste a mint, or try the BONK / WIF / unknown-address examples on the home
page. The hosted demo runs the exact handler in `src/app.js` (via
`api/index.js`); there is no separate demo build.

## What it does

Give the agent any Solana mint address and it autonomously:

1. **Identifies** the token (name, symbol, CoinGecko ID, categories).
2. **Prices it** — current price, 24h / 7d / 30d change, market cap, FDV, ATH.
3. **Reads its liquidity** — top pools across Solana DEXes (Meteora, Orca, Raydium, …):
   reserves, 24h volume, pool age, and how concentrated that liquidity is.
4. **Measures holder concentration** — top-1 / top-10 / top-20 share of supply,
   straight from Solana RPC.
5. **Checks the mint itself** — is mint authority still active? Freeze authority?
   (The two classic rug levers, read from the mint account on-chain.)
6. **Benchmarks it against its category peers** — top tokens in the token's own
   CoinGecko category by market cap, and where the subject ranks.
7. **Issues a verdict** — a deterministic risk score (0–100) computed by written,
   auditable rules (`src/analyze.js`). Same data in → same verdict out. Every flag
   in the memo cites the figures that triggered it and the source they came from.
   If neither mint authority nor pool liquidity can be read, the verdict is
   capped at **INSUFFICIENT DATA** (score ≤ 29) — an unknown token never
   reads as low risk.

If a data source is unavailable (e.g. a public RPC rate-limits the holder query),
the memo says so explicitly and scores the gap — it **never invents a number**.
That grounding discipline is the product.

## Live example memos (real runs — 6 December 2026, public endpoints, no API key)

These are unedited outputs of the commands in Quick start below, run live against
CoinGecko + Solana mainnet on 6 December 2026. Note on language: the committed
example memos retain the original Indonesian UI labels from that run (e.g.
"Vonis risiko: RENDAH"); the judge-facing output was translated to English
afterwards, so a fresh run today prints the same fields, scores and sources in
English ("Risk verdict: LOW"). The examples are kept exactly as produced rather
than rewritten after the fact. Full memos in [`examples/`](examples/):

| Token | Mint | Risk verdict | Market cap at run time |
|---|---|---|---|
| BONK | `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | **97/100 — LOW** | $155,194,978 |
| JUP | `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` | **97/100 — LOW** | $643,259,065 |
| WIF | `EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm` | **87/100 — LOW** | $121,386,922 |

WIF scores lower for a reason the memo shows, not hides: its largest pool held
95.6% of the liquidity the agent could read, so the pool-concentration rule in
`src/analyze.js` deducted 10 points. An earlier test log with cross-checked
figures against the raw source responses is in [`UJI.md`](UJI.md) (Indonesian).

Demo video (66 seconds, real live runs): https://www.youtube.com/watch?v=7g2GwzUDhoc
— the memos above are exactly what the video shows being produced.

Re-verified live on 15 December 2026 from a clean clone (keyless): BONK again
**97/100 — LOW** in ~19 s, and an unknown/non-mint address
(`11111111111111111111111111111111`) capped at **29/100 — INSUFFICIENT DATA**
in ~5 s, with every figure carrying a clickable link to the exact source URL
fetched. The score breakdown is printed in the memo (e.g.
`100 − 3 (holders) = 97`), so any verdict can be re-derived by hand from
`src/analyze.js`.

## Screenshots

The web UI from real live runs (15 December 2026, public endpoints, no API key):

![Web UI — paste a mint, every figure linked to its source](docs/screenshots/00-overview.png)

![BONK memo — verdict 97/100 LOW with score breakdown and per-figure source links](docs/screenshots/01-memo-run.png)

![BONK liquidity pools, security flags and category peers](docs/screenshots/02-memo-detail.png)

![Unknown address — capped at 29/100 INSUFFICIENT DATA, never low risk](docs/screenshots/03-unknown-run.png)

## Known limitations (honest)

- **Holder concentration vs public RPC rate limits.** `getTokenLargestAccounts`
  is rate-limited or blocked on every public Solana RPC endpoint we tried, so on
  a keyless run the memo marks that section "unavailable from public RPC" and
  applies a small information-gap penalty — it never estimates the number.
  Setting `SOLANA_RPC_URL` to a dedicated RPC (e.g. Helius) in `.env` fixes it;
  the code reads the variable with no other change.
- **Holder shares are raw largest accounts.** `getTokenLargestAccounts`
  includes DEX pool vaults and other program accounts, so top-1/10/20
  shares can overstate human holder concentration; the memo reports the
  raw on-chain shares; it does not de-duplicate pool accounts.
- **Liquidity is the top-10 pools by reserves** (first GeckoTerminal page,
  sorted client-side); pool-concentration shares use that readable total as
  the denominator, which the memo states.
- **Category rank is top-10 only.** Peer benchmarking reads the category
  top 10 by market cap; a subject outside it is reported as not in the
  top 10, not assigned an invented exact rank.
- **Public CoinGecko rate limits** add latency (a memo takes ~15–18 s keyless).
  An Analyst/Pro key (`COINGECKO_API_KEY`, 500 RPM) removes most of the waiting;
  the agent works fully without one.

## Quick start

Requirements: Node.js ≥ 20. No dependencies to install.

```bash
git clone https://github.com/ALDI19999/long-tail-token-due-diligence.git
cd long-tail-token-due-diligence

# Offline tests — deterministic rules, source links, anti-fabrication (9/9)
npm test

# CLI — print a Markdown memo (keyless run takes ~15–25 s; expect
# "Risk verdict: LOW — score 97/100" for BONK, live figures will differ)
node src/cli.js DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263

# CLI — machine-readable JSON
node src/cli.js DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 --json

# Kill-test — an unknown/non-mint address must cap at INSUFFICIENT DATA (≤29)
node src/cli.js 11111111111111111111111111111111

# Web UI — form + rendered memo at http://localhost:8787
node src/server.js
```

Every fetch has a timeout (10 s CoinGecko/GeckoTerminal, 8 s per RPC
attempt), so a rate-limited source degrades to an explicit "unavailable"
flag instead of hanging the memo.

Optional configuration: copy `.env.example` to `.env`.

- `COINGECKO_API_KEY` — a CoinGecko Demo or Analyst/Pro key raises rate limits
  (the app runs fully without one, on public endpoints). **Never commit a real key.**
- `SOLANA_RPC_URL` — a dedicated Solana RPC (e.g. Helius) makes the holder-
  concentration read reliable; public endpoints rate-limit `getTokenLargestAccounts`.
- `PORT` — web UI port (default 8787).

## How CoinGecko API is used

CoinGecko data drives almost every section of the memo:

| CoinGecko surface | Endpoint | Used for |
|---|---|---|
| REST | `GET /coins/solana/contract/{mint}` | identity, categories, price, 24h/7d/30d change, market cap, FDV, ATH/ATL |
| REST | `GET /coins/categories/list` | mapping category names → category IDs |
| REST | `GET /coins/markets?category={id}` | category peer benchmark + subject rank |
| Onchain (GeckoTerminal) | `GET /networks/solana/tokens/{mint}` | on-chain price, FDV, 24h volume for unlisted tokens |
| Onchain (GeckoTerminal) | `GET /networks/solana/tokens/{mint}/pools` | pool liquidity, per-pool volume, pool age, DEX |

Every figure in the memo carries its source label and the exact URL fetched
(listed in the memo's "Sources" section). Attribution: [**Data by CoinGecko API**](https://www.coingecko.com) —
shown on every memo, CLI and web.

## How Solana is used

- The **mint address is the input and the anchor**: all CoinGecko lookups key off
  the Solana contract address.
- **Solana JSON-RPC** provides the on-chain ground truth CoinGecko doesn't carry:
  `getAccountInfo` (mint & freeze authority, decimals, supply), `getTokenSupply`,
  and `getTokenLargestAccounts` (holder concentration). The agent tries a fallback
  chain of RPC endpoints with backoff, configurable via `SOLANA_RPC_URL`.
- Pool data covers Solana DEXes (Meteora, Orca, Raydium, …) via CoinGecko's
  on-chain network data for `solana`.

## Project layout

```
src/config.js     env loading (keys optional, never committed)
src/coingecko.js  CoinGecko REST + GeckoTerminal clients (retry/backoff, source URLs)
src/solana.js     Solana JSON-RPC client (fallback chain)
src/analyze.js    deterministic flag rules + risk score — read the rules yourself
src/memo.js       memo renderers (Markdown + HTML)
src/agent.js      orchestrator: mint -> memo
src/cli.js        CLI entry
src/app.js        shared web handler (60s cache per mint)
src/server.js     local web UI entry (node src/server.js)
api/index.js      hosted-demo entry — same handler, no separate demo build
test/offline.test.js  offline tests (npm test, 9/9)
```

## Notes

- The risk score is a transparent heuristic, not financial advice.
- Built solo during the hackathon window; all code in this repo is new for this event.

---

[Data by CoinGecko API](https://www.coingecko.com)
