import { PDFParse, PasswordException } from 'pdf-parse';
import type { RawLine } from './StatementExtractor.js';

export { PasswordException };

/** Extract plain text per page. The password is only passed into the parser. */
export async function extractLines(input: {
  data: Buffer;
  password?: string;
}): Promise<RawLine[]> {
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
