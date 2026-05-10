import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import PDFDocument from 'pdfkit';
import { prisma } from '@sme/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { computePL } from '@/lib/sme/pl';
import { checkPremiumGate } from '@/lib/sme/subscription';
import { generatePLNarrative } from '@/lib/ai/narratives';
import { fromZodError } from '@/lib/api/respond';
import {
  drawCategoryRow,
  drawDivider,
  drawKeyValueTable,
  drawNarrative,
  fmtPct,
  fmtRwf,
  pdfToBuffer,
} from '@/lib/pdf/helpers';

export const runtime = 'nodejs';

const Query = z.object({
  year: z.coerce.number().int().min(2020).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  language: z.enum(['en', 'rw', 'fr']).default('en'),
});

export async function GET(req: Request) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const url = new URL(req.url);
  let q: z.infer<typeof Query>;
  try {
    q = Query.parse(Object.fromEntries(url.searchParams));
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_QUERY' }, { status: 400 });
  }

  const gate = await checkPremiumGate({
    businessId: caller.ctx.businessId,
    gate: 'PDF_DOWNLOAD',
  });
  if (!gate.ok) return gate.response;

  const business = await prisma.business.findUnique({
    where: { id: caller.ctx.businessId },
    select: { name: true, sector: true },
  });
  if (!business) return NextResponse.json({ error: 'BUSINESS_NOT_FOUND' }, { status: 404 });

  const pl = await computePL(caller.ctx.businessId, q.year, q.month);

  let narrativeText = '';
  try {
    const narrative = await generatePLNarrative({
      pl,
      language: q.language,
      businessName: business.name,
      sector: business.sector,
    });
    narrativeText = narrative.text;
  } catch (err) {
    narrativeText =
      'AI narrative could not be generated for this report. Please review the figures above.';
    console.error('[pl/pdf] narrative generation failed:', err);
  }

  await prisma.auditLog.create({
    data: {
      userId: caller.ctx.userId,
      action: 'REPORT_GENERATED',
      detail: { type: 'PL', period: pl.period },
    },
  });

  const doc = new PDFDocument({ size: 'A4', margin: 50 });

  // Header
  doc.font('Helvetica-Bold').fontSize(20).text('Profit & Loss Report', { align: 'center' });
  doc.moveDown(0.3);
  doc.font('Helvetica').fontSize(13).text(business.name, { align: 'center' });
  doc.fontSize(11).text(`${business.sector}  •  Period: ${pl.period}`, { align: 'center' });
  doc.moveDown();
  drawDivider(doc);

  // Summary
  doc.font('Helvetica-Bold').fontSize(13).text('Summary');
  doc.moveDown(0.3);
  drawKeyValueTable(
    doc,
    [
      ['Total revenue', fmtRwf(pl.totalRevenue)],
      ['Total expenses', fmtRwf(pl.totalExpenses)],
      ['Net profit', fmtRwf(pl.netProfit)],
      ['Profit margin', fmtPct(pl.profitMargin)],
      ['Transactions', String(pl.transactionCount)],
      ['Data completeness', `${pl.dataCompleteness}/100`],
    ],
    { bold: [false, false, true, false, false, false] },
  );

  if (pl.comparison) {
    doc.moveDown(0.5);
    doc.font('Helvetica-Bold').fontSize(11).text(`vs previous period (${pl.comparison.prevPeriod})`);
    doc.moveDown(0.2);
    drawKeyValueTable(doc, [
      ['Revenue change', fmtPct(pl.comparison.revenueChange)],
      ['Expense change', fmtPct(pl.comparison.expenseChange)],
      ['Profit change', fmtPct(pl.comparison.profitChange)],
    ]);
  }

  if (pl.dataCompleteness < 70) {
    doc.moveDown(0.5);
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor('#a85a00')
      .text(
        `⚠ Data completeness is ${pl.dataCompleteness}/100. This report is based on partial data — record any missing transactions for an accurate picture.`,
        { width: doc.page.width - 100 },
      )
      .fillColor('black');
  }

  drawDivider(doc);

  // Revenue breakdown
  doc.font('Helvetica-Bold').fontSize(13).text('Revenue by category');
  doc.moveDown(0.3);
  if (pl.revenueByCategory.length === 0) {
    doc.font('Helvetica').fontSize(10).text('No revenue recorded.');
  } else {
    for (const c of pl.revenueByCategory) {
      drawCategoryRow(doc, c.category, c.amount, c.pct);
      doc.moveDown(0.2);
    }
  }

  doc.moveDown();
  doc.font('Helvetica-Bold').fontSize(13).text('Expenses by category');
  doc.moveDown(0.3);
  if (pl.expensesByCategory.length === 0) {
    doc.font('Helvetica').fontSize(10).text('No expenses recorded.');
  } else {
    for (const c of pl.expensesByCategory) {
      drawCategoryRow(doc, c.category, c.amount, c.pct);
      doc.moveDown(0.2);
    }
  }

  drawDivider(doc);

  // AI narrative — markdown stripped, headings rendered bold.
  doc.font('Helvetica-Bold').fontSize(13).text('Analysis');
  doc.moveDown(0.3);
  drawNarrative(doc, narrativeText);

  // Footer
  doc.moveDown(2);
  doc
    .font('Helvetica-Oblique')
    .fontSize(8)
    .fillColor('#666666')
    .text(
      `Generated by SME Finance Assistant on ${new Date().toLocaleDateString('en-GB')}. Estimates are not a substitute for advice from a certified accountant or RRA.`,
      { align: 'center' },
    )
    .fillColor('black');

  const pdf = await pdfToBuffer(doc);
  // Convert to ArrayBuffer — TS' BodyInit accepts ArrayBuffer cleanly.
  const body = pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="pl-${pl.period}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
