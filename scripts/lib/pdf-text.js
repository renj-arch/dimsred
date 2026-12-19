// Extract text from a PDF using pdfjs-dist (legacy build, dynamic import from CJS).
// pdfjs is loaded lazily so the rest of the toolchain never pays for it.
'use strict';

let pdfjsPromise = null;
function pdfjs() {
  if (!pdfjsPromise) pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjsPromise;
}

async function extractPages(file, opts) {
  const { getDocument } = await pdfjs();
  const options = Object.assign({}, opts || {});
  const data = new Uint8Array(require('fs').readFileSync(file));
  const doc = await getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    // Rebuild lines from the item positions: a new line starts when the y moves.
    let lastY = null;
    let line = '';
    const lines = [];
    for (const item of content.items) {
      const y = item.transform ? Math.round(item.transform[5]) : lastY;
      if (lastY !== null && y !== lastY) {
        if (line.trim()) lines.push(line.replace(/\s+/g, ' ').trim());
        line = '';
      }
      line += (item.str || '') + ' ';
      lastY = y;
    }
    if (line.trim()) lines.push(line.replace(/\s+/g, ' ').trim());
    pages.push(lines);
  }
  return { numPages: doc.numPages, pages };
}

module.exports = { extractPages };
