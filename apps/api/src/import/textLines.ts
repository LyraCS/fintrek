import type { RawLine } from './StatementExtractor.js';

/** Matches pdf-parse's PasswordException without eagerly importing pdfjs-dist at startup. */
export class PasswordException extends Error {
  constructor(message = 'Password required or invalid') {
    super(message);
    this.name = 'PasswordException';
  }
}

export function isPasswordException(error: unknown): boolean {
  return error instanceof PasswordException || (error instanceof Error && error.name === 'PasswordException');
}

function ensurePdfGlobals(): void {
  const g = globalThis as Record<string, unknown>;
  if (typeof g.DOMMatrix === 'undefined') {
    g.DOMMatrix = class DOMMatrix {};
  }
  if (typeof g.ImageData === 'undefined') {
    g.ImageData = class ImageData {};
  }
  if (typeof g.Path2D === 'undefined') {
    g.Path2D = class Path2D {};
  }
}

/** Extract plain text per page. Lazy-loads pdf-parse so non-import routes stay fast and safe on serverless. */
export async function extractLines(input: {
  data: Buffer;
  password?: string;
}): Promise<RawLine[]> {
  ensurePdfGlobals();
  const { PDFParse } = await import('pdf-parse');
  const parser = new PDFParse({
    data: input.data,
    ...(input.password ? { password: input.password } : {}),
  });
  try {
    const result = await parser.getText();
    return result.pages
      .flatMap((page) => page.text.split(/\r?\n/))
      .map((text) => text.trim())
      .filter((text) => text.length > 0)
      .map((text, index) => ({ line: index + 1, text }));
  } finally {
    await parser.destroy();
  }
}
