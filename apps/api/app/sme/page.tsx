import { redirect } from 'next/navigation';
import { prisma } from '@sme/db';
import { getSession } from '@/lib/auth/session';
import { ChatShell } from '@/components/chat/ChatShell';
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import { Sidebar } from '@/components/nav/Sidebar';
import { BottomNav } from '@/components/nav/BottomNav';
import { getEffectiveSubscription } from '@/lib/sme/subscription';

export default async function SMEPage() {
  const session = await getSession();
  if (!session?.sub) {
    redirect('/login?next=/sme');
  }

  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    include: { business: { select: { id: true, name: true, sector: true } } },
  });
  if (!user) redirect('/login?next=/sme');

  if (!user.business) {
    return <OnboardingFlow />;
  }

  const sub = await getEffectiveSubscription(user.business.id);

  return (
    <div className="flex h-screen flex-col md:flex-row">
      <Sidebar
        businessName={user.business.name}
        sector={user.business.sector}
        phone={user.phone}
        subscription={{
          tier: sub.tier,
          status: sub.status,
          isPremium: sub.isPremium,
          inGrace: sub.inGrace,
          expiresAt: sub.expiresAt?.toISOString() ?? null,
          freeLimitRemaining: sub.freeLimitRemaining,
          transactionsThisMonth: sub.transactionsThisMonth,
        }}
      />
      <main className="flex h-full min-h-0 flex-1 flex-col pb-16 md:pb-0">
        <ChatShell language={user.language} />
      </main>
      <BottomNav />
    </div>
  );
}
