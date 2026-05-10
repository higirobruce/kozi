import { redirect } from 'next/navigation';
import { prisma } from '@sme/db';
import { getSession } from '@/lib/auth/session';
import { ChatShell } from '@/components/chat/ChatShell';
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import { getEffectiveSubscription } from '@/lib/sme/subscription';

const PERSONA = { name: 'Diane', role: 'Finance Assistant', initial: 'D' };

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
    <ChatShell
      language={user.language}
      businessName={user.business.name}
      phone={user.phone}
      persona={PERSONA}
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
  );
}
