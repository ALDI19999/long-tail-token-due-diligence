#!/usr/bin/env node
// CLI: node src/cli.js <alamat-mint-solana> [--json]
import { runDueDiligence } from './agent.js';
import { renderMarkdown } from './memo.js';

const args = process.argv.slice(2);
const mint = args.find((a) => !a.startsWith('--'));
const asJson = args.includes('--json');

if (!mint) {
  console.error('Pakai: node src/cli.js <alamat-mint-solana> [--json]');
  process.exit(2);
}

try {
  const memo = await runDueDiligence(mint);
  console.log(asJson ? JSON.stringify(memo, null, 2) : renderMarkdown(memo));
} catch (e) {
  console.error(`Gagal: ${e.message}`);
  process.exit(1);
}
