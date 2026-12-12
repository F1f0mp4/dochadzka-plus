import { extractText, getDocumentProxy } from 'unpdf';
import type { MaterialChunk } from '@dochadzka/shared/schemas';

/** PDF → text per page (ref = 1-based page number). */
export async function extractPdf(data: ArrayBuffer | Uint8Array): Promise<MaterialChunk[]> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: false });
  return text.map((t, i) => ({ ref: String(i + 1), text: t.replace(/[ \t]+/g, ' ').trim() }));
}
