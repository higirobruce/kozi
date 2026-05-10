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
 * Render a Claude-generated narrative paragraph-by-paragraph, treating short
 * standalone lines as headings (rendered bold). Defensively strips any
 * markdown that the model slipped in — `##`, `**bold**`, `*italic*`, and
 * pipe-table syntax — so it doesn't leak into the PDF as raw characters.
 *
 * Headings can be recognised either by leading `#` markers OR by being a
 * short, capitalised standalone line (matches the prompt's "section name on
 * its own line" rule). Pass `headingHints` to force certain phrases (e.g.
 * "Financial Performance") to render bold even without `#`.
 */
export function drawNarrative(
  doc: PDFKit.PDFDocument,
  rawText: string,
  options: { headingHints?: string[]; lineGap?: number } = {},
): void {
  const cleaned = stripMarkdownTables(rawText).trim();
  if (!cleaned) return;

  const hints = new Set((options.headingHints ?? []).map((h) => h.toLowerCase()));
  const lineGap = options.lineGap ?? 2;

  const blocks = cleaned
    .split(/\n{2,}/) // paragraph breaks
    .map((b) => b.trim())
    .filter(Boolean);

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]!;
    const looksLikeHeading = isHeading(block, hints);

    if (looksLikeHeading) {
      const text = stripMarkdownInline(block.replace(/^#+\s*/, '').trim());
      if (i > 0) doc.moveDown(0.4);
      doc.font('Helvetica-Bold').fontSize(12).text(text, { lineGap });
      doc.moveDown(0.2);
    } else {
      doc.font('Helvetica').fontSize(11).text(stripMarkdownInline(block), { lineGap });
      if (i < blocks.length - 1) doc.moveDown(0.5);
    }
  }
}

function isHeading(block: string, hints: Set<string>): boolean {
  const lines = block.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length !== 1) return false;
  const line = lines[0]!.trim();
  if (/^#+\s/.test(line)) return true;
  // Hint match (e.g. "Financial Performance"), with surrounding bold stripped.
  const cleaned = stripMarkdownInline(line).toLowerCase();
  if (hints.has(cleaned)) return true;
  return false;
}

function stripMarkdownInline(s: string): string {
  return s
    .replace(/\*\*([^*]+)\*\*/g, '$1') // bold
    .replace(/(^|\W)\*([^*]+)\*(?=\W|$)/g, '$1$2') // italic
    .replace(/`([^`]+)`/g, '$1') // inline code
    .replace(/\\([_*~`])/g, '$1');
}

function stripMarkdownTables(text: string): string {
  return text
    .split('\n')
    .filter((line) => {
      const trimmed = line.trim();
      // Strip pipe-table separator rows (e.g. `|---|---|`)
      if (/^\|?\s*-{2,}.*\|/.test(trimmed)) return false;
      return true;
    })
    .map((line) => {
      // For rows that are pipe-tables, fall back to a `key: value` shape so
      // the data still appears, just without the table syntax.
      if (/^\|[^|\n]+\|/.test(line.trim())) {
        const cells = line
          .split('|')
          .map((c) => c.trim())
          .filter(Boolean);
        return cells.join(' — ');
      }
      return line;
    })
    .join('\n');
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
