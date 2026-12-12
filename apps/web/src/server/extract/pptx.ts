import JSZip from 'jszip';
import type { MaterialChunk } from '@dochadzka/shared/schemas';

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === '#') {
      const code =
        e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return String.fromCodePoint(code);
    }
    return XML_ENTITIES[e.toLowerCase()] ?? '';
  });
}

/** Text of a DrawingML part: one line per <a:p> paragraph, runs (<a:t>) concatenated. */
export function drawingMlText(xml: string): string {
  const paragraphs = xml.match(/<a:p[\s>][\s\S]*?<\/a:p>/g) ?? [];
  return paragraphs
    .map((p) =>
      [...p.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)]
        .map((m) => decodeXml(m[1] ?? ''))
        .join(''),
    )
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

function relTargets(relsXml: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of relsXml.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const attrs = m[1] ?? '';
    const id = /\bId="([^"]+)"/.exec(attrs)?.[1];
    const target = /\bTarget="([^"]+)"/.exec(attrs)?.[1];
    if (id && target) map.set(id, target);
  }
  return map;
}

/** Resolves a relationship target relative to the part's folder ("../notesSlides/x.xml"). */
function resolvePath(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = baseDir.split('/').filter(Boolean);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

/** Slide part paths in presentation order (presentation.xml sldIdLst), falling back to file numbering. */
async function slidePaths(zip: JSZip): Promise<string[]> {
  const pres = await zip.file('ppt/presentation.xml')?.async('string');
  const rels = await zip.file('ppt/_rels/presentation.xml.rels')?.async('string');
  if (pres && rels) {
    const targets = relTargets(rels);
    const ordered = [...pres.matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"/g)]
      .map((m) => targets.get(m[1] ?? ''))
      .filter((t): t is string => Boolean(t))
      .map((t) => resolvePath('ppt', t))
      .filter((p) => zip.file(p));
    if (ordered.length > 0) return ordered;
  }
  const num = (p: string) => Number(/slide(\d+)\.xml$/.exec(p)?.[1] ?? 0);
  return Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    .sort((a, b) => num(a) - num(b));
}

/** PPTX → text per slide (ref = 1-based slide number). Speaker notes are appended after "Poznámky:". */
export async function extractPptx(data: ArrayBuffer | Uint8Array): Promise<MaterialChunk[]> {
  const zip = await JSZip.loadAsync(data);
  const paths = await slidePaths(zip);
  if (paths.length === 0) throw new Error('Not a PowerPoint presentation (no slides found)');

  const chunks: MaterialChunk[] = [];
  for (const [i, path] of paths.entries()) {
    const xml = (await zip.file(path)?.async('string')) ?? '';
    let text = drawingMlText(xml);

    const dir = path.slice(0, path.lastIndexOf('/'));
    const relsPath = `${dir}/_rels/${path.slice(path.lastIndexOf('/') + 1)}.rels`;
    const rels = await zip.file(relsPath)?.async('string');
    const notesTarget = rels
      ? [...relTargets(rels).values()].find((t) => t.includes('notesSlide'))
      : undefined;
    if (notesTarget) {
      const notesXml = await zip.file(resolvePath(dir, notesTarget))?.async('string');
      // Notes parts also contain the slide-number placeholder; keep only real sentences.
      const notes = notesXml
        ? drawingMlText(notesXml)
            .split('\n')
            .filter((l) => !/^\d+$/.test(l))
            .join('\n')
        : '';
      if (notes) text = text ? `${text}\nPoznámky: ${notes}` : `Poznámky: ${notes}`;
    }
    chunks.push({ ref: String(i + 1), text });
  }
  return chunks;
}
