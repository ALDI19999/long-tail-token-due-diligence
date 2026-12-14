#!/usr/bin/env node
// CLI: node src/cli.js <solana-mint-address> [--json]
import { runDueDiligence } from './agent.js';
import { renderMarkdown } from './memo.js';

const args = process.argv.slice(2);
const unknown = args.filter((a) => a.startsWith('--') && a !== '--json' && a !== '--help');
const mint = args.find((a) => !a.startsWith('--'));
const asJson = args.includes('--json');

if (args.includes('--help') || !mint || unknown.length) {
  console.error('Usage: node src/cli.js <solana-mint-address> [--json]');
  console.error('Example: node src/cli.js DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
  process.exit(args.includes('--help') && !unknown.length ? 0 : 2);
}

try {
  const memo = await runDueDiligence(mint);
  console.log(asJson ? JSON.stringify(memo, null, 2) : renderMarkdown(memo));
} catch (e) {
  console.error(`Failed: ${e.message}`);
  process.exit(1);
}
