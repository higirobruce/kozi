import { Direction, PaymentMethod, PrismaClient, Provider, SMECategory } from '@prisma/client';

const prisma = new PrismaClient();

const TEST_PHONE = '+250788111222';

async function main() {
  console.info('🌱 Seeding test business…');

  // Reset the test user (cascades to business + transactions).
  await prisma.user.deleteMany({ where: { phone: TEST_PHONE } });

  const user = await prisma.user.create({
    data: {
      phone: TEST_PHONE,
      language: 'en',
      business: {
        create: {
          name: 'Boutique Inka',
          sector: 'TRADE',
          size: 'MICRO',
          districtCode: 'KICUKIRO',
          // rdbNumber + tinNumber are encrypted in app code; seed leaves them null.
          vatRegistered: false,
          profile: { create: {} },
        },
      },
    },
    include: { business: true },
  });

  if (!user.business) throw new Error('Business not created');

  const businessId = user.business.id;

  // 30 transactions spread over the last ~45 days, mix of income + expenses.
  const now = new Date();
  const startOf = (daysAgo: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(10 + (daysAgo % 8), (daysAgo * 7) % 60, 0, 0);
    return d;
  };

  const incomeRows = [
    { amount: 75_000, category: SMECategory.SALES_REVENUE, daysAgo: 1, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 42_500, category: SMECategory.SALES_REVENUE, daysAgo: 2, method: PaymentMethod.CASH },
    { amount: 18_000, category: SMECategory.SALES_REVENUE, daysAgo: 3, method: PaymentMethod.MOMO, provider: Provider.AIRTEL },
    { amount: 65_000, category: SMECategory.SALES_REVENUE, daysAgo: 5, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 30_000, category: SMECategory.SERVICE_REVENUE, daysAgo: 7, method: PaymentMethod.BANK },
    { amount: 95_000, category: SMECategory.SALES_REVENUE, daysAgo: 9, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 22_000, category: SMECategory.SALES_REVENUE, daysAgo: 11, method: PaymentMethod.CASH },
    { amount: 58_000, category: SMECategory.SALES_REVENUE, daysAgo: 14, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 12_000, category: SMECategory.OTHER_INCOME, daysAgo: 15, method: PaymentMethod.CASH },
    { amount: 80_000, category: SMECategory.SALES_REVENUE, daysAgo: 18, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 45_000, category: SMECategory.SALES_REVENUE, daysAgo: 22, method: PaymentMethod.BANK },
    { amount: 25_000, category: SMECategory.SERVICE_REVENUE, daysAgo: 25, method: PaymentMethod.MOMO, provider: Provider.AIRTEL },
    { amount: 110_000, category: SMECategory.SALES_REVENUE, daysAgo: 28, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 35_000, category: SMECategory.SALES_REVENUE, daysAgo: 32, method: PaymentMethod.CASH },
    { amount: 60_000, category: SMECategory.SALES_REVENUE, daysAgo: 38, method: PaymentMethod.BANK },
  ];

  const expenseRows = [
    { amount: 120_000, category: SMECategory.STOCK_PURCHASE, daysAgo: 2, method: PaymentMethod.BANK },
    { amount: 8_000, category: SMECategory.TRANSPORT, daysAgo: 3, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 45_000, category: SMECategory.RENT, daysAgo: 4, method: PaymentMethod.BANK },
    { amount: 15_000, category: SMECategory.UTILITIES, daysAgo: 6, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 90_000, category: SMECategory.STOCK_PURCHASE, daysAgo: 8, method: PaymentMethod.BANK },
    { amount: 22_000, category: SMECategory.STAFF_WAGES, daysAgo: 10, method: PaymentMethod.CASH },
    { amount: 6_500, category: SMECategory.TRANSPORT, daysAgo: 12, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 75_000, category: SMECategory.STOCK_PURCHASE, daysAgo: 16, method: PaymentMethod.BANK },
    { amount: 4_000, category: SMECategory.MOBILE_MONEY_FEES, daysAgo: 17, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 12_000, category: SMECategory.MARKETING, daysAgo: 20, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 18_000, category: SMECategory.UTILITIES, daysAgo: 24, method: PaymentMethod.BANK },
    { amount: 50_000, category: SMECategory.STOCK_PURCHASE, daysAgo: 26, method: PaymentMethod.CASH },
    { amount: 35_000, category: SMECategory.STAFF_WAGES, daysAgo: 30, method: PaymentMethod.CASH },
    { amount: 5_000, category: SMECategory.OTHER_EXPENSE, daysAgo: 35, method: PaymentMethod.MOMO, provider: Provider.MTN },
    { amount: 28_000, category: SMECategory.STOCK_PURCHASE, daysAgo: 40, method: PaymentMethod.BANK },
  ];

  await prisma.businessTransaction.createMany({
    data: [
      ...incomeRows.map((r) => ({
        businessId,
        amount: r.amount,
        direction: Direction.INBOUND,
        category: r.category,
        paymentMethod: r.method,
        provider: r.provider ?? null,
        occurredAt: startOf(r.daysAgo),
      })),
      ...expenseRows.map((r) => ({
        businessId,
        amount: r.amount,
        direction: Direction.OUTBOUND,
        category: r.category,
        paymentMethod: r.method,
        provider: r.provider ?? null,
        occurredAt: startOf(r.daysAgo),
      })),
    ],
  });

  const [income, expense] = await Promise.all([
    prisma.businessTransaction.aggregate({
      where: { businessId, direction: Direction.INBOUND },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.businessTransaction.aggregate({
      where: { businessId, direction: Direction.OUTBOUND },
      _sum: { amount: true },
      _count: true,
    }),
  ]);

  console.info(
    `✓ Seeded ${income._count + expense._count} transactions for ${user.business.name} (${user.phone}).`,
  );
  console.info(`  Income:   ${income._sum.amount?.toFixed(0) ?? 0} RWF (${income._count})`);
  console.info(`  Expenses: ${expense._sum.amount?.toFixed(0) ?? 0} RWF (${expense._count})`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
