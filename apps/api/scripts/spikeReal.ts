import { readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { extractLines, PasswordException } from '../src/import/textLines.js';

/**
 * Local-only comparison tool. Prints extracted lines to stdout and writes
 * nothing. The PDF path must live in a gitignored folder (e.g. example/).
 * Password, if needed, comes from SPIKE_PDF_PASSWORD in the shell environment
 * and is never printed or written to a file.
 */
const target = process.argv[2];
if (!target) {
  console.error('Usage: npm run spike:real -- example/<file>.pdf');
  process.exit(1);
}

const path = resolve(process.cwd(), target);
const segments = relative(process.cwd(), path).split(/[\\/]/);
if (!segments.includes('example') && !segments.includes('fixtures-real')) {
  console.error('Rejected: put the PDF in a gitignored folder (example/ or fixtures-real/).');
  process.exit(1);
}

const data = await readFile(path);
if (data.subarray(0, 5).toString('latin1') !== '%PDF-') {
  console.error('Rejected: file does not start with %PDF- (magic bytes).');
  process.exit(1);
}

const password = process.env.SPIKE_PDF_PASSWORD;
try {
  const lines = await extractLines({ data, password });
  for (const item of lines) console.log(`${String(item.line).padStart(3)} | ${item.text}`);
} catch (error) {
  if (error instanceof PasswordException) {
    console.error('PDF is password-protected. Export an unlocked copy, or set SPIKE_PDF_PASSWORD in your shell only.');
    process.exit(1);
  }
  throw error;
}
