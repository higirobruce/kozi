import type PDFDocument from 'pdfkit';

export function fmtRwf(n: number): string {
  return `${Math.round(n).toLocaleString('en-US')} RWF`;
}

export function fmtPct(n: number): string {
  return `${(Math.round(n * 10) / 10).toFixed(1)}%`;
}

export function drawDivider(doc: PDFKit.PDFDocument): void {
  doc.moveDown(0.5);
  doc
    .strokeColor('#cccccc')
    .lineWidth(0.5)
    .moveTo(doc.page.margins.left, doc.y)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y)
    .stroke();
  doc.moveDown(0.5);
}

/** Two-column key/value table — left key, right value. */
export function drawKeyValueTable(
  doc: PDFKit.PDFDocument,
  rows: Array<[string, string]>,
  options: { keyWidth?: number; bold?: boolean[] } = {},
): void {
  const left = doc.page.margins.left;
  const keyWidth = options.keyWidth ?? 200;
  const valueX = left + keyWidth;

  for (let i = 0; i < rows.length; i++) {
    const [k, v] = rows[i]!;
    const isBold = options.bold?.[i] ?? false;
    doc.font(isBold ? 'Helvetica-Bold' : 'Helvetica').fontSize(11);
    doc.text(k, left, doc.y, { width: keyWidth, continued: false });
    const lineY = doc.y - doc.heightOfString(k, { width: keyWidth });
    doc.text(v, valueX, lineY, {
      width: doc.page.width - doc.page.margins.right - valueX,
      align: 'right',
    });
  }
}

/** Three-column breakdown row — category, amount, share. */
export function drawCategoryRow(
  doc: PDFKit.PDFDocument,
  label: string,
  amount: number,
  pct: number,
): void {
  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const amtX = right - 200;
  const pctX = right - 60;
  doc.font('Helvetica').fontSize(10);
  const startY = doc.y;
  doc.text(label, left, startY, { width: amtX - left });
  doc.text(fmtRwf(amount), amtX, startY, { width: pctX - amtX, align: 'right' });
  doc.text(fmtPct(pct), pctX, startY, { width: right - pctX, align: 'right' });
}

/**
 * Stream a PDFDocument into a Buffer. PDFKit writes to a writable stream;
 * we collect every chunk and concat at end.
 */
export function pdfToBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk as Buffer));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}
