import type { MaterialChunk } from '@dochadzka/shared/schemas';
import { extractPdf } from './pdf';
import { extractPptx } from './pptx';

export const PDF_MIME = 'application/pdf';
export const PPTX_MIME =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';

export type SlideFormat = 'pdf' | 'pptx';

/** Detects the format from magic bytes (not the file name), so a renamed file can't fool the parser. */
export function detectFormat(data: Uint8Array): SlideFormat | null {
  if (data[0] === 0x25 && data[1] === 0x50 && data[2] === 0x44 && data[3] === 0x46) return 'pdf'; // %PDF
  if (data[0] === 0x50 && data[1] === 0x4b && data[2] === 0x03 && data[3] === 0x04) return 'pptx'; // PK zip
  return null;
}

export async function extractSlides(
  data: Uint8Array,
): Promise<{ format: SlideFormat; slides: MaterialChunk[] }> {
  const format = detectFormat(data);
  if (!format) throw new Error('Unsupported file: upload a PDF or PPTX');
  const slides = format === 'pdf' ? await extractPdf(data) : await extractPptx(data);
  return { format, slides };
}

/** True if there is enough text to generate questions from (image-only decks have none). */
export function hasUsableText(slides: MaterialChunk[]): boolean {
  return slides.reduce((n, s) => n + s.text.replace(/\s/g, '').length, 0) >= 80;
}
