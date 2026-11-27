import { BcaSpikeExtractor } from '../src/import/bcaSpikeExtractor.js';
import {
  buildFictionalStatement,
  type FixtureKind,
} from '../src/import/fixtures/fictionalStatements.js';

const extractor = new BcaSpikeExtractor();
const kinds: FixtureKind[] = ['basic', 'page-break', 'bad-decimal'];

for (const kind of kinds) {
  const data = await buildFictionalStatement(kind);
  const result = await extractor.extract({ data });

  console.log(`\n===== ${kind} =====`);
  console.log(`period: ${JSON.stringify(result.period)}`);
  console.log(`opening: ${result.openingBalance?.toString() ?? 'n/a'} | closing: ${result.closingBalance?.toString() ?? 'n/a'}`);
  console.log(`lines: ${result.lines.length} | rows: ${result.rows.length} | unparsed lines: ${result.unparsed.length}`);
  console.log('--- rows ---');
  for (const row of result.rows) {
    console.log(
      `${row.date} ${row.direction} ${String(row.amount ?? 'NEEDS ATTENTION').padStart(12)} | ${row.description}${row.needsReview ? '  [review]' : ''}`,
    );
  }
  if (result.unparsed.length > 0) {
    console.log('--- unparsed ---');
    for (const item of result.unparsed) console.log(`${item.line}: ${item.text}`);
  }
  console.log('--- warnings ---');
  for (const warning of result.warnings) console.log(`[${warning.kind}] ${warning.message}`);
  if (result.warnings.length === 0) console.log('(none)');
}
