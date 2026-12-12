import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { detectFormat, extractSlides, hasUsableText } from './index';
import { drawingMlText } from './pptx';

async function makePdf(pages: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of pages) {
    const page = doc.addPage([600, 400]);
    page.drawText(text, { x: 40, y: 300, size: 18, font });
  }
  return doc.save();
}

const slideXml = (paras: string[]) =>
  `<?xml version="1.0"?><p:sld xmlns:a="a" xmlns:p="p"><p:cSld><p:spTree>${paras
    .map((t) => `<a:p><a:r><a:t>${t}</a:t></a:r></a:p>`)
    .join('')}</p:spTree></p:cSld></p:sld>`;

async function makePptx(): Promise<Uint8Array> {
  const zip = new JSZip();
  // Presentation order is 2 → 1 on purpose: order must come from presentation.xml, not file names.
  zip.file(
    'ppt/presentation.xml',
    '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/></p:sldIdLst></p:presentation>',
  );
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>',
  );
  zip.file('ppt/slides/slide1.xml', slideXml(['Heuristiky', 'A* &amp; prípustnosť']));
  zip.file('ppt/slides/slide2.xml', slideXml(['Úvod do prehľadávania']));
  zip.file(
    'ppt/slides/_rels/slide1.xml.rels',
    '<Relationships><Relationship Id="rId9" Target="../notesSlides/notesSlide1.xml"/></Relationships>',
  );
  zip.file('ppt/notesSlides/notesSlide1.xml', slideXml(['Zdôrazniť optimalitu.', '1']));
  return zip.generateAsync({ type: 'uint8array' });
}

describe('slide extraction', () => {
  it('detects formats by magic bytes', async () => {
    expect(detectFormat(await makePdf(['x']))).toBe('pdf');
    expect(detectFormat(await makePptx())).toBe('pptx');
    expect(detectFormat(new TextEncoder().encode('hello'))).toBeNull();
  });

  it('extracts PDF text per page', async () => {
    const { format, slides } = await extractSlides(
      await makePdf(['Breadth-first search', 'Depth-first search']),
    );
    expect(format).toBe('pdf');
    expect(slides).toEqual([
      { ref: '1', text: 'Breadth-first search' },
      { ref: '2', text: 'Depth-first search' },
    ]);
  });

  it('extracts PPTX text in presentation order with notes and decoded entities', async () => {
    const { format, slides } = await extractSlides(await makePptx());
    expect(format).toBe('pptx');
    expect(slides).toEqual([
      { ref: '1', text: 'Úvod do prehľadávania' },
      { ref: '2', text: 'Heuristiky\nA* & prípustnosť\nPoznámky: Zdôrazniť optimalitu.' },
    ]);
  });

  it('rejects other files', async () => {
    await expect(extractSlides(new TextEncoder().encode('not a deck'))).rejects.toThrow(
      /PDF or PPTX/,
    );
  });

  it('joins runs within a paragraph', () => {
    expect(
      drawingMlText('<a:p><a:r><a:t>Infor</a:t></a:r><a:r><a:t>mované</a:t></a:r></a:p>'),
    ).toBe('Informované');
  });

  it('flags decks without text', () => {
    expect(hasUsableText([{ ref: '1', text: '  ' }])).toBe(false);
    expect(hasUsableText([{ ref: '1', text: 'x'.repeat(100) }])).toBe(true);
  });
});
