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
  if (ctx.mintStatus === 'not-mint') {
    add('not-mint', 'critical', 'Address is not a Solana mint account',
      'getAccountInfo returned no mint account for this address, so there is ' +
        'no token supply or authority to verify.',
      'Solana RPC getAccountInfo');
  } else if (ctx.mintInfo) {
    if (ctx.mintInfo.mintAuthority) {
      add('mint-authority', 'critical', 'Mint authority still active',
        'The mint owner can still mint unlimited new tokens (supply dilution).',
        'Solana RPC getAccountInfo');
    } else {
      add('mint-authority', 'ok', 'Mint authority revoked',
        'No one can increase the supply.', 'Solana RPC getAccountInfo');
    }
    if (ctx.mintInfo.freezeAuthority) {
      add('freeze-authority', 'warn', 'Freeze authority still active',
        'The freeze authority can freeze token holder accounts.',
        'Solana RPC getAccountInfo');
    } else {
      add('freeze-authority', 'ok', 'Freeze authority revoked',
        'No one can freeze holder balances.', 'Solana RPC getAccountInfo');
    }
  } else {
    add('mint-info', 'info', 'Mint info unreadable',
      'Public RPC endpoints did not return mint data at fetch time.',
      'Solana RPC getAccountInfo');
  }

  // --- Holder concentration (Solana RPC) ---
  if (ctx.holders) {
    const { top1Share, top10Share } = ctx.holders;
    if (top10Share > 0.5) {
      add('holder-top10', 'critical', 'Top-10 holders control >50% of supply',
        `Top-10 hold ${(top10Share * 100).toFixed(1)}% of total supply.`,
        'Solana RPC getTokenLargestAccounts + getTokenSupply');
    } else if (top10Share > 0.3) {
      add('holder-top10', 'warn', 'Top-10 holders control >30% of supply',
        `Top-10 hold ${(top10Share * 100).toFixed(1)}% of total supply.`,
        'Solana RPC getTokenLargestAccounts + getTokenSupply');
    } else {
      add('holder-top10', 'ok', 'Moderate top-10 concentration',
        `Top-10 hold ${(top10Share * 100).toFixed(1)}% of total supply.`,
        'Solana RPC getTokenLargestAccounts + getTokenSupply');
    }
    if (top1Share > 0.2) {
      add('holder-top1', 'critical', 'One account controls >20% of supply',
        `Largest account holds ${(top1Share * 100).toFixed(1)}% of supply.`,
        'Solana RPC getTokenLargestAccounts + getTokenSupply');
    } else if (top1Share > 0.1) {
      add('holder-top1', 'warn', 'One account controls >10% of supply',
        `Largest account holds ${(top1Share * 100).toFixed(1)}% of supply.`,
        'Solana RPC getTokenLargestAccounts + getTokenSupply');
    }
  } else if (ctx.mintStatus !== 'not-mint') {
    add('holders', 'info', 'Holder data unavailable from public RPC',
      'getTokenLargestAccounts returned no data from the public endpoints at fetch time; ' +
        'set SOLANA_RPC_URL (e.g. Helius) to read this section. Figures are never guessed.',
      'Solana RPC getTokenLargestAccounts');
  }

  // --- Likuiditas (GeckoTerminal / CoinGecko Onchain) ---
  if (ctx.liquidity) {
    const { totalUsd, topPoolShare, volume24hUsd } = ctx.liquidity;
    if (totalUsd < 10_000) {
      add('liquidity', 'critical', 'Very thin liquidity (< $10k)',
        `Total top-pool reserves $${totalUsd.toLocaleString('en-US')} — extreme slippage, rug-prone.`,
        'GeckoTerminal (CoinGecko Onchain)');
    } else if (totalUsd < 100_000) {
      add('liquidity', 'warn', 'Thin liquidity (< $100k)',
        `Total top-pool reserves $${totalUsd.toLocaleString('en-US')}.`,
        'GeckoTerminal (CoinGecko Onchain)');
    } else {
      add('liquidity', 'ok', 'Adequate liquidity (>= $100k)',
        `Total top-pool reserves $${totalUsd.toLocaleString('en-US')}.`,
        'GeckoTerminal (CoinGecko Onchain)');
    }
    if (topPoolShare > 0.9) {
      add('pool-concentration', 'warn', 'Liquidity concentrated in one pool (>90%)',
        `Largest pool holds ${(topPoolShare * 100).toFixed(1)}% of readable liquidity.`,
        'GeckoTerminal (CoinGecko Onchain)');
    }
    const ratio = totalUsd > 0 ? volume24hUsd / totalUsd : 0;
    if (ratio > 5) {
      add('vol-liq', 'warn', '24h volume > 5x liquidity',
        `Volume/liquidity ratio ${ratio.toFixed(1)}x — churn/wash pattern common in speculative tokens.`,
        'GeckoTerminal (CoinGecko Onchain)');
    } else if (ratio < 0.01 && totalUsd > 0) {
      add('vol-liq', 'info', '24h volume near zero vs liquidity',
        `Volume/liquidity ratio ${ratio.toFixed(3)}x — token is not actively traded.`,
        'GeckoTerminal (CoinGecko Onchain)');
    }
  } else {
    add('liquidity', 'info', 'Pool data unavailable',
      'No readable pool data from GeckoTerminal at fetch time (not found or source unavailable).', 'GeckoTerminal (CoinGecko Onchain)');
  }

  // --- Listing & volatilitas (CoinGecko REST) ---
  if (!ctx.coinListed && ctx.coinLookupFailed) {
    add('cg-listing', 'info', 'CoinGecko lookup unavailable',
      'The CoinGecko contract lookup failed at fetch time (e.g. rate limit); ' +
        'listing status is unknown, not assumed unlisted.',
      'CoinGecko REST /coins/solana/contract');
  } else if (!ctx.coinListed) {
    add('cg-listing', 'info', 'Not listed on main CoinGecko',
      'Token is only readable on-chain; no CoinGecko page yet (not curated).',
      'CoinGecko REST /coins/solana/contract');
  }
  if (ctx.priceChange24h != null && Math.abs(ctx.priceChange24h) > 50) {
    add('volatility', 'warn', 'Extreme 24h price move (>50%)',
      `24h change ${ctx.priceChange24h.toFixed(1)}%.`, 'CoinGecko REST market_data');
  }

  // --- Insufficient-data cap: unknown must never read as low risk ---
  // If neither mint authority nor pool liquidity could be read, there is
  // nothing verified to base a LOW verdict on (an unknown/non-token
  // address previously scored 88/100 LOW from info penalties alone).
  const insufficientData = !ctx.mintInfo && !ctx.liquidity;
  if (insufficientData) {
    add('insufficient-data', 'critical', 'Insufficient data to verify this token',
      'Neither mint authority (Solana RPC) nor pool liquidity (GeckoTerminal) ' +
        'could be read, so the score is capped and must not be read as low risk.',
      'Solana RPC + GeckoTerminal');
  }

  // --- Skor risiko deterministik ---
  const breakdown = flags.map((f) => ({ id: f.id, level: f.level, penalty: PENALTY[f.level] }));
  let score = Math.max(0, 100 - breakdown.reduce((s, b) => s + b.penalty, 0));
  if (insufficientData) score = Math.min(score, 29);
  const band = insufficientData
    ? 'INSUFFICIENT DATA'
    : score >= 80 ? 'LOW' : score >= 55 ? 'MEDIUM' : score >= 30 ? 'HIGH' : 'VERY HIGH';
  return { flags, score, band, breakdown, insufficientData };
}
