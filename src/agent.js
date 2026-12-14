// Orkestrator agen: alamat mint Solana -> memo due-diligence terstruktur.
// Agen bekerja sendiri: mengambil data, menghitung konsentrasi, menjalankan
// aturan flag, dan menyusun memo — setiap figur tertaut ke sumbernya.
import {
  getCoinByContract,
  getCategoryId,
  getCategoryPeers,
  getOnchainToken,
  getTopPools,
} from './coingecko.js';
import { getMintInfo, getTokenSupply, getLargestAccounts } from './solana.js';
import { buildFlags } from './analyze.js';

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const isValidMint = (mint) => MINT_RE.test(mint ?? '');
// Null-safe numeric coercion: Number(null) === 0 would fabricate a $0 figure
// for an unlisted token whose source field is simply absent.
export const numOrNull = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

export const fmtUsd = (n) => {
  if (n == null || Number.isNaN(n)) return '—';
  if (n !== 0 && Math.abs(n) < 0.01) return `$${Number(n).toPrecision(3)}`;
  return `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
};
export const fmtPct = (n) => (n == null || Number.isNaN(n) ? '—' : `${Number(n).toFixed(2)}%`);
export const fmtNum = (n) => (n == null || Number.isNaN(n) ? '—' : Number(n).toLocaleString('en-US'));

export async function runDueDiligence(mint) {
  if (!MINT_RE.test(mint)) throw new Error(`Invalid mint address: ${mint}`);
  const generatedAt = new Date().toISOString();
  const sources = [];
  const src = (label, url) => sources.push({ label, url });

  // 1) Data on-chain CoinGecko (GeckoTerminal) + info mint dari RPC — host berbeda, jalan paralel.
  const [gtToken, gtPools, mintInfoRes] = await Promise.all([
    getOnchainToken(mint).catch(() => ({ data: null, url: null })),
    getTopPools(mint).catch(() => ({ data: [], url: null })),
    getMintInfo(mint).catch(() => ({ data: null, endpoint: null, status: 'unavailable' })),
  ]);
  if (gtToken.url) src('GeckoTerminal — token', gtToken.url);
  if (gtPools.url) src('GeckoTerminal — pools', gtPools.url);

  // 2) CoinGecko utama (harga/riwayat/kategori). 404 = belum terdaftar, bukan error.
  let cgLookupFailed = false;
  const cg = await getCoinByContract(mint).catch(() => {
    cgLookupFailed = true;
    return { data: null, url: null };
  });
  if (cg.url) src('CoinGecko — coin by contract', cg.url);
  const coin = cg.data;
  const md = coin?.market_data ?? null;

  // 3) Suplai + holder terbesar dari RPC (holder boleh gagal kena rate-limit -> null, ditandai).
  const notMint = mintInfoRes.status === 'not-mint';
  const supplyRes = notMint
    ? { data: null, endpoint: null }
    : await getTokenSupply(mint).catch(() => ({ data: null, endpoint: null }));
  const supplyUi = supplyRes.data?.uiAmount ?? null;
  if (supplyRes.endpoint) src('Solana RPC — total supply', supplyRes.endpoint);
  let holders = null;
  try {
    if (notMint) throw new Error('not a mint account');
    const largest = await getLargestAccounts(mint);
    if (supplyUi && largest.data.length) {
      const sum = (arr) => arr.reduce((s, a) => s + a.uiAmount, 0);
      holders = {
        count: largest.data.length,
        top1Share: sum(largest.data.slice(0, 1)) / supplyUi,
        top10Share: sum(largest.data.slice(0, 10)) / supplyUi,
        top20Share: sum(largest.data) / supplyUi,
        top: largest.data.slice(0, 10),
        endpoint: largest.endpoint,
      };
      src('Solana RPC — largest accounts', largest.endpoint);
    }
  } catch {
    holders = null;
  }
  if (mintInfoRes.data) src('Solana RPC — mint info', mintInfoRes.endpoint);

  // 4) Likuiditas dari pool GeckoTerminal.
  const pools = gtPools.data ?? [];
  const liqTotal = pools.reduce((s, p) => s + p.reserveUsd, 0);
  const gtVol24 = numOrNull(gtToken.data?.attributes?.volume_usd?.h24);
  const tokenVol24 = gtVol24 ?? (pools.length ? pools.reduce((s, p) => s + p.volume24hUsd, 0) : null);
  const liquidity = pools.length
    ? {
        totalUsd: liqTotal,
        topPoolShare: liqTotal > 0 ? pools[0].reserveUsd / liqTotal : 0,
        volume24hUsd: tokenVol24 ?? 0,
        poolCount: pools.length,
      }
    : null;

  // 5) Category peers dari CoinGecko.
  //    Kategori CoinGecko berisi banyak label ekosistem chain lain (token multi-chain);
  //    untuk token Solana, utamakan kategori Solana/meme dan hindari ekosistem chain lain.
  const rankCategory = (name) => {
    const n = String(name).toLowerCase();
    let s = 0;
    if (n.includes('solana')) s += 4;
    if (n.includes('meme')) s += 3;
    if (/(bnb|ethereum|polygon|arbitrum|aptos|unichain|neon|avalanche|base|optimism)/.test(n) && n.includes('ecosystem')) s -= 5;
    if (n.includes('ecosystem')) s -= 1;
    if (n.includes('index')) s -= 2;
    return s;
  };
  const categories = [...(coin?.categories ?? [])].sort((a, b) => rankCategory(b) - rankCategory(a));
  let peers = [];
  let peerCategory = null;
  let subjectRank = null;
  for (const name of categories) {
    const cat = await getCategoryId(name).catch(() => null);
    if (cat?.url && !sources.some((s) => s.url === cat.url)) src('CoinGecko — categories list', cat.url);
    const id = cat?.id ?? null;
    if (!id) continue;
    const res = await getCategoryPeers(id).catch(() => null);
    if (!res?.data?.length) continue;
    peerCategory = name;
    src(`CoinGecko — markets category ${id}`, res.url);
    peers = res.data.map((c) => ({
      id: c.id,
      name: c.name,
      symbol: String(c.symbol ?? '').toUpperCase(),
      priceUsd: c.current_price,
      marketCapUsd: c.market_cap,
      change24h: c.price_change_percentage_24h,
    }));
    const idx = peers.findIndex((p) => p.id === coin.id);
    subjectRank = idx >= 0 ? idx + 1 : null;
    break;
  }

  // 6) Flag + skor deterministik.
  const { flags, score, band, breakdown } = buildFlags({
    mintInfo: mintInfoRes.data,
    mintStatus: mintInfoRes.status ?? (mintInfoRes.data ? 'ok' : 'unavailable'),
    holders,
    liquidity,
    coinListed: Boolean(coin),
    coinLookupFailed: cgLookupFailed,
    priceChange24h: md?.price_change_percentage_24h ?? null,
  });

  const gtAttr = gtToken.data?.attributes ?? null;
  const fig = (label, value, source, url) => ({ label, value, source, url });

  return {
    mint,
    generatedAt,
    identity: {
      name: coin?.name ?? gtAttr?.name ?? 'Unknown',
      symbol: (coin?.symbol ?? gtAttr?.symbol ?? '?').toUpperCase(),
      coingeckoId: coin?.id ?? gtAttr?.coingecko_coin_id ?? null,
      categories: categories.slice(0, 6),
      image: coin?.image?.small ?? gtAttr?.image_url ?? null,
    },
    priceFigures: [
      fig('Price (USD)', fmtUsd(md?.current_price?.usd ?? numOrNull(gtAttr?.price_usd)),
        md ? 'CoinGecko REST' : 'GeckoTerminal', md ? cg.url : gtToken.url),
      fig('24h change', fmtPct(md?.price_change_percentage_24h), 'CoinGecko REST', cg.url),
      fig('7d change', fmtPct(md?.price_change_percentage_7d), 'CoinGecko REST', cg.url),
      fig('30d change', fmtPct(md?.price_change_percentage_30d), 'CoinGecko REST', cg.url),
      fig('Market cap', fmtUsd(md?.market_cap?.usd ?? numOrNull(gtAttr?.market_cap_usd)),
        md ? 'CoinGecko REST' : 'GeckoTerminal', md ? cg.url : gtToken.url),
      fig('FDV', fmtUsd(md?.fully_diluted_valuation?.usd ?? numOrNull(gtAttr?.fdv_usd)),
        md ? 'CoinGecko REST' : 'GeckoTerminal', md ? cg.url : gtToken.url),
      fig('ATH', md?.ath?.usd != null
        ? fmtUsd(md.ath.usd) + (md.ath_date?.usd ? ` (${String(md.ath_date.usd).slice(0, 10)})` : '')
        : '—',
        'CoinGecko REST', cg.url),
      fig('24h volume (token)', fmtUsd(tokenVol24), 'GeckoTerminal', gtToken.url ?? gtPools.url),
      fig('Total supply (RPC)', supplyUi != null ? fmtNum(supplyUi) : '—', 'Solana RPC', supplyRes.endpoint ?? mintInfoRes.endpoint),
    ],
    pools,
    liquidity,
    holders,
    holdersNote: holders
      ? null
      : notMint
        ? 'Not applicable — this address is not a mint account.'
        : 'Holder data unavailable from public RPC at fetch time (rate-limited) — never guessed.',
    mintInfo: mintInfoRes.data,
    peers,
    peerCategory,
    subjectRank,
    flags,
    risk: { score, band, breakdown },
    sources,
  };
}
