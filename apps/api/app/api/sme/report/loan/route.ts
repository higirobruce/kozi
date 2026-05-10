import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import PDFDocument from 'pdfkit';
import { prisma } from '@sme/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { computePLFromTransactions } from '@/lib/sme/pl';
import { getLoanScoreForBusiness } from '@/lib/sme/loan';
import { checkPremiumGate } from '@/lib/sme/subscription';
import { generateLoanPackageNarrative } from '@/lib/ai/narratives';
import { fromZodError } from '@/lib/api/respond';
import {
  drawDivider,
  drawKeyValueTable,
  drawNarrative,
  fmtPct,
  fmtRwf,
  pdfToBuffer,
} from '@/lib/pdf/helpers';

export const runtime = 'nodejs';

const Query = z.object({
  loanAmount: z.coerce.number().positive().optional(),
  loanPurpose: z.string().max(200).optional(),
  targetBank: z.string().max(120).optional(),
});

async function getTwelveMonthAverages(businessId: string) {
  const now = new Date();
  let revenueSum = 0;
  let expenseSum = 0;
  let profitSum = 0;
  let monthsWithData = 0;

  for (let i = 11; i >= 0; i--) {
    const ref = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const year = ref.getUTCFullYear();
    const month = ref.getUTCMonth() + 1;
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
    const txns = await prisma.businessTransaction.findMany({
      where: { businessId, deletedAt: null, occurredAt: { gte: start, lte: end } },
      select: { amount: true, direction: true, category: true, occurredAt: true },
    });
    const pl = computePLFromTransactions({
      businessId,
      year,
      month,
      transactions: txns.map((t) => ({
        amount: Number(t.amount.toString()),
        direction: t.direction,
        category: t.category,
        occurredAt: t.occurredAt,
      })),
    });
    revenueSum += pl.totalRevenue;
    expenseSum += pl.totalExpenses;
    profitSum += pl.netProfit;
    if (txns.length > 0) monthsWithData += 1;
  }

  const denom = Math.max(1, monthsWithData);
  return {
    monthsOfData: monthsWithData,
    avgRevenue: revenueSum / denom,
    avgExpenses: expenseSum / denom,
    avgProfit: profitSum / denom,
    avgMargin: revenueSum > 0 ? (profitSum / revenueSum) * 100 : 0,
  };
}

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
    gate: 'LOAN_PACKAGE',
  });
  if (!gate.ok) return gate.response;

  const business = await prisma.business.findUnique({
    where: { id: caller.ctx.businessId },
    select: {
      name: true,
      sector: true,
      rdbNumber: true,
      tinNumber: true,
      vatRegistered: true,
      createdAt: true,
    },
  });
  if (!business) return NextResponse.json({ error: 'BUSINESS_NOT_FOUND' }, { status: 404 });

  const [score, averages] = await Promise.all([
    getLoanScoreForBusiness(caller.ctx.businessId),
    getTwelveMonthAverages(caller.ctx.businessId),
  ]);

  let narrativeText = '';
  try {
    const narrative = await generateLoanPackageNarrative({
      businessName: business.name,
      sector: business.sector,
      operatingSinceMonths: averages.monthsOfData,
      rdbRegistered: business.rdbNumber !== null,
      tinRegistered: business.tinNumber !== null,
      avgMonthlyRevenue: averages.avgRevenue,
      avgMonthlyExpenses: averages.avgExpenses,
      avgMonthlyProfit: averages.avgProfit,
      avgProfitMargin: averages.avgMargin,
      loanScore: score,
      loanAmount: q.loanAmount,
      loanPurpose: q.loanPurpose,
      targetBank: q.targetBank,
    });
    narrativeText = narrative.text;
  } catch (err) {
    narrativeText =
      'AI narrative could not be generated. Please review the figures above and supplement this package with your own description of the business and the loan request.';
    console.error('[loan/pdf] narrative generation failed:', err);
  }

  await prisma.auditLog.create({
    data: {
      userId: caller.ctx.userId,
      action: 'REPORT_GENERATED',
      detail: {
        type: 'LOAN_PACKAGE',
        loanAmount: q.loanAmount ?? null,
        targetBank: q.targetBank ?? null,
      },
    },
  });

  const doc = new PDFDocument({ size: 'A4', margin: 50 });

  doc.font('Helvetica-Bold').fontSize(20).text('Loan Application Package', { align: 'center' });
  doc.moveDown(0.3);
  doc.font('Helvetica').fontSize(13).text(business.name, { align: 'center' });
  doc.fontSize(11).text(business.sector, { align: 'center' });
  doc.moveDown();
  drawDivider(doc);

  doc.font('Helvetica-Bold').fontSize(13).text('Business profile');
  doc.moveDown(0.3);
  drawKeyValueTable(doc, [
    ['Trading name', business.name],
    ['Sector', business.sector],
    ['RDB registered', business.rdbNumber ? 'Yes' : 'No'],
    ['TIN registered', business.tinNumber ? 'Yes' : 'No'],
    ['VAT registered', business.vatRegistered ? 'Yes' : 'No'],
    [
      'Operating history',
      `${averages.monthsOfData} of the last 12 months have recorded transactions`,
    ],
  ]);

  drawDivider(doc);

  doc.font('Helvetica-Bold').fontSize(13).text('Financial performance (last 12 months)');
  doc.moveDown(0.3);
  drawKeyValueTable(
    doc,
    [
      ['Average monthly revenue', fmtRwf(averages.avgRevenue)],
      ['Average monthly expenses', fmtRwf(averages.avgExpenses)],
      ['Average monthly profit', fmtRwf(averages.avgProfit)],
      ['Average profit margin', fmtPct(averages.avgMargin)],
      ['Loan readiness score', `${score.score}/100`],
    ],
    { bold: [false, false, true, false, true] },
  );

  if (score.gaps.length > 0) {
    doc.moveDown(0.6);
    doc.font('Helvetica-Bold').fontSize(11).text('Areas being addressed');
    doc.moveDown(0.2);
    for (const gap of score.gaps) {
      doc
        .font('Helvetica')
        .fontSize(10)
        .text(`• ${gap.label}`, { width: doc.page.width - 100 });
    }
  }

  if (q.loanAmount && q.loanPurpose) {
    drawDivider(doc);
    doc.font('Helvetica-Bold').fontSize(13).text('Loan request');
    doc.moveDown(0.3);
    drawKeyValueTable(doc, [
      ['Amount requested', fmtRwf(q.loanAmount)],
      ['Purpose', q.loanPurpose],
      ['Target lender', q.targetBank ?? '(not specified)'],
    ]);
  }

  drawDivider(doc);

  doc.font('Helvetica-Bold').fontSize(13).text('Narrative');
  doc.moveDown(0.3);
  drawNarrative(doc, narrativeText, {
    headingHints: [
      'Business Description',
      'Financial Performance',
      'Loan Purpose & Repayment Capacity',
    ],
  });

  doc.moveDown(2);
  doc
    .font('Helvetica-Oblique')
    .fontSize(8)
    .fillColor('#666666')
    .text(
      'Disclaimer: this package summarises records held by SME Finance Assistant. Loan approval is at the sole discretion of the lender. Estimates are not a substitute for advice from a certified accountant or RRA.',
      { align: 'center' },
    )
    .fillColor('black');

  const pdf = await pdfToBuffer(doc);
  const body = pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="loan-package-${business.name.replace(/\s+/g, '-').toLowerCase()}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
