import { readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { summarizeStatementBuffer } from '../src/import/aggregateSummary.js';
import { PasswordException } from '../src/import/textLines.js';

/**
 * Local-only real-statement verification.
 * Privacy rules: never print file paths, file names, passwords, error messages,
 * Zod issue values, or any row contents — only aggregate numbers and codes.
 */
const target = process.argv[2];
if (!target) {
  console.error('ERROR: MISSING_ARG (usage: npm run import:check-real -- example/<file>.pdf)');
  process.exit(1);
}

const resolved = resolve(process.cwd(), target);
const rel = relative(process.cwd(), resolved);
const segments = rel.split(/[\\/]/);
const first = segments[0];
if (
  isAbsolute(rel) ||
  rel.startsWith('..') ||
  (first !== 'example' && first !== 'fixtures-real')
) {
  console.error('ERROR: PATH_NOT_ALLOWED');
  process.exit(1);
}

let data: Buffer;
try {
  data = await readFile(resolved);
} catch (error) {
  const code = (error as NodeJS.ErrnoException)?.code ?? 'UNKNOWN';
  console.error(`ERROR: FILE_READ_FAILED ${code}`);
  process.exit(1);
}

if (data.length < 5 || data.subarray(0, 5).toString('latin1') !== '%PDF-') {
  console.error('ERROR: INVALID_PDF');
  process.exit(1);
}

const password = process.env.IMPORT_PDF_PASSWORD || process.env.SPIKE_PDF_PASSWORD || undefined;

try {
  const summary = await summarizeStatementBuffer(data, password);
  console.log(JSON.stringify(summary, null, 2));
} catch (error) {
  if (error instanceof PasswordException) {
    console.error(password ? 'ERROR: PDF_PASSWORD_WRONG' : 'ERROR: PDF_PASSWORD_REQUIRED');
    process.exit(1);
  }
  console.error(`ERROR: EXTRACT_FAILED ${error instanceof Error ? error.name : 'UnknownError'}`);
  process.exit(1);
}
