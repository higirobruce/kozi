import { redirect } from 'next/navigation';
import { prisma } from '@kozi/db';
import { getSession } from '@/lib/auth/session';
import { InvoicesPage } from '@/components/invoices/InvoicesPage';

export default async function SMEInvoicesPage() {
  const session = await getSession();
  if (!session?.sub) redirect('/login?next=/sme/invoices');

  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    include: { business: { select: { id: true } } },
  });
  if (!user?.business) redirect('/sme');

  return <InvoicesPage />;
}
