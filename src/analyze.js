// Mesin flag deterministik. Setiap flag = aturan tertulis + bukti angka + sumber.
// Tidak ada penilaian model bahasa di sini: aturan yang sama selalu menghasilkan
// flag yang sama untuk data yang sama (bisa diaudit juri dari kode ini).

export const LEVELS = { ok: 0, info: 1, warn: 2, critical: 3 };
const PENALTY = { ok: 0, info: 3, warn: 10, critical: 25 };

/**
 * ctx: {
 *   mintInfo,        // dari Solana RPC (boleh null)
 *   holders,         // { top1Share, top10Share, top20Share, count } | null
 *   liquidity,       // { totalUsd, topPoolShare, volume24hUsd } | null
 *   coinListed,      // boolean — terdaftar di CoinGecko utama
 *   priceChange24h,  // number | null (persen)
 * }
 */
export function buildFlags(ctx) {
  const flags = [];
  const add = (id, level, title, evidence, source) =>
    flags.push({ id, level, title, evidence, source });

  // --- Authority (Solana RPC) ---
  if (ctx.mintInfo) {
    if (ctx.mintInfo.mintAuthority) {
      add('mint-authority', 'critical', 'Mint authority masih aktif',
        'Pemilik mint masih bisa mencetak token baru tanpa batas (dilusi suplai).',
        'Solana RPC getAccountInfo');
    } else {
      add('mint-authority', 'ok', 'Mint authority sudah dicabut',
        'Suplai tidak bisa ditambah oleh siapa pun.', 'Solana RPC getAccountInfo');
    }
    if (ctx.mintInfo.freezeAuthority) {
      add('freeze-authority', 'warn', 'Freeze authority masih aktif',
        'Pemilik freeze authority bisa membekukan akun pemegang token.',
        'Solana RPC getAccountInfo');
    } else {
      add('freeze-authority', 'ok', 'Freeze authority sudah dicabut',
        'Tidak ada pihak yang bisa membekukan saldo pemegang.', 'Solana RPC getAccountInfo');
    }
  } else {
    add('mint-info', 'info', 'Info mint tidak terbaca',
      'Endpoint RPC publik tidak mengembalikan data mint saat pengambilan.',
      'Solana RPC getAccountInfo');
  }

  // --- Konsentrasi holder (Solana RPC) ---
  if (ctx.holders) {
    const { top1Share, top10Share } = ctx.holders;
    if (top10Share > 0.5) {
      add('holder-top10', 'critical', 'Top-10 holder menguasai >50% suplai',
        `Top-10 memegang ${(top10Share * 100).toFixed(1)}% suplai beredar.`,
        'Solana RPC getTokenLargestAccounts + getTokenSupply');
    } else if (top10Share > 0.3) {
      add('holder-top10', 'warn', 'Top-10 holder menguasai >30% suplai',
        `Top-10 memegang ${(top10Share * 100).toFixed(1)}% suplai beredar.`,
        'Solana RPC getTokenLargestAccounts + getTokenSupply');
    } else {
      add('holder-top10', 'ok', 'Konsentrasi top-10 moderat',
        `Top-10 memegang ${(top10Share * 100).toFixed(1)}% suplai beredar.`,
        'Solana RPC getTokenLargestAccounts + getTokenSupply');
    }
    if (top1Share > 0.2) {
      add('holder-top1', 'critical', 'Satu akun menguasai >20% suplai',
        `Akun terbesar memegang ${(top1Share * 100).toFixed(1)}% suplai.`,
        'Solana RPC getTokenLargestAccounts + getTokenSupply');
    } else if (top1Share > 0.1) {
      add('holder-top1', 'warn', 'Satu akun menguasai >10% suplai',
        `Akun terbesar memegang ${(top1Share * 100).toFixed(1)}% suplai.`,
        'Solana RPC getTokenLargestAccounts + getTokenSupply');
    }
  } else {
    add('holders', 'info', 'Data holder tidak tersedia dari RPC publik',
      'getTokenLargestAccounts kena rate-limit di semua endpoint publik saat pengambilan; ' +
        'atur SOLANA_RPC_URL (mis. Helius) untuk membaca seksi ini. Angka tidak ditebak.',
      'Solana RPC getTokenLargestAccounts');
  }

  // --- Likuiditas (GeckoTerminal / CoinGecko Onchain) ---
  if (ctx.liquidity) {
    const { totalUsd, topPoolShare, volume24hUsd } = ctx.liquidity;
    if (totalUsd < 10_000) {
      add('liquidity', 'critical', 'Likuiditas sangat tipis (< $10rb)',
        `Total cadangan pool teratas $${totalUsd.toLocaleString('en-US')} — slippage ekstrem, rawan rug.`,
        'GeckoTerminal (CoinGecko Onchain)');
    } else if (totalUsd < 100_000) {
      add('liquidity', 'warn', 'Likuiditas tipis (< $100rb)',
        `Total cadangan pool teratas $${totalUsd.toLocaleString('en-US')}.`,
        'GeckoTerminal (CoinGecko Onchain)');
    } else {
      add('liquidity', 'ok', 'Likuiditas memadai (>= $100rb)',
        `Total cadangan pool teratas $${totalUsd.toLocaleString('en-US')}.`,
        'GeckoTerminal (CoinGecko Onchain)');
    }
    if (topPoolShare > 0.9) {
      add('pool-concentration', 'warn', 'Likuiditas menumpuk di satu pool (>90%)',
        `Pool terbesar memegang ${(topPoolShare * 100).toFixed(1)}% likuiditas yang terbaca.`,
        'GeckoTerminal (CoinGecko Onchain)');
    }
    const ratio = totalUsd > 0 ? volume24hUsd / totalUsd : 0;
    if (ratio > 5) {
      add('vol-liq', 'warn', 'Volume 24j > 5x likuiditas',
        `Rasio volume/likuiditas ${ratio.toFixed(1)}x — pola churn/wash yang umum di token spekulatif.`,
        'GeckoTerminal (CoinGecko Onchain)');
    } else if (ratio < 0.01 && totalUsd > 0) {
      add('vol-liq', 'info', 'Volume 24j nyaris nol vs likuiditas',
        `Rasio volume/likuiditas ${ratio.toFixed(3)}x — token tidak aktif diperdagangkan.`,
        'GeckoTerminal (CoinGecko Onchain)');
    }
  } else {
    add('liquidity', 'info', 'Data pool tidak tersedia',
      'Token tidak ditemukan di GeckoTerminal saat pengambilan.', 'GeckoTerminal (CoinGecko Onchain)');
  }

  // --- Listing & volatilitas (CoinGecko REST) ---
  if (!ctx.coinListed) {
    add('cg-listing', 'info', 'Belum terdaftar di CoinGecko utama',
      'Token hanya terbaca on-chain; belum ada halaman CoinGecko (kurasi belum lolos).',
      'CoinGecko REST /coins/solana/contract');
  }
  if (ctx.priceChange24h != null && Math.abs(ctx.priceChange24h) > 50) {
    add('volatility', 'warn', 'Pergerakan harga 24j ekstrem (>50%)',
      `Perubahan 24j ${ctx.priceChange24h.toFixed(1)}%.`, 'CoinGecko REST market_data');
  }

  // --- Skor risiko deterministik ---
  const breakdown = flags.map((f) => ({ id: f.id, level: f.level, penalty: PENALTY[f.level] }));
  const score = Math.max(0, 100 - breakdown.reduce((s, b) => s + b.penalty, 0));
  const band = score >= 80 ? 'RENDAH' : score >= 55 ? 'SEDANG' : score >= 30 ? 'TINGGI' : 'SANGAT TINGGI';
  return { flags, score, band, breakdown };
}
