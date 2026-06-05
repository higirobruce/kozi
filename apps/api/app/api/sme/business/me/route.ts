import { NextResponse } from 'next/server';
import { prisma } from '@kozi/db';
import { getSession } from '@/lib/auth/session';
import { decryptField } from '@/lib/crypto';
import { unauthenticated } from '@/lib/api/respond';

export async function GET() {
  const session = await getSession();
  if (!session?.sub) return unauthenticated();

  const business = await prisma.business.findUnique({
    where: { userId: session.sub },
  });

  if (!business) {
    return NextResponse.json({ ok: true, business: null });
  }

  return NextResponse.json({
    ok: true,
    business: {
      id: business.id,
      name: business.name,
      sector: business.sector,
      size: business.size,
      districtCode: business.districtCode,
      vatRegistered: business.vatRegistered,
      cooperativeMember: business.cooperativeMember,
      cooperativeName: business.cooperativeName,
      rdbNumber: business.rdbNumber ? decryptField(business.rdbNumber) : null,
      tinNumber: business.tinNumber ? decryptField(business.tinNumber) : null,
      createdAt: business.createdAt,
    },
  });
}
