import { Prisma, prisma } from '@kozi/db';

const MAX_TITLE_LEN = 60;

export function deriveThreadTitle(firstMessage: string): string {
  const cleaned = firstMessage.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= MAX_TITLE_LEN) return cleaned || 'New chat';
  return `${cleaned.slice(0, MAX_TITLE_LEN - 1).trimEnd()}…`;
}

export async function listThreads(businessId: string) {
  return prisma.chatThread.findMany({
    where: { businessId },
    orderBy: { lastMessageAt: 'desc' },
    take: 50,
    select: { id: true, title: true, lastMessageAt: true, createdAt: true },
  });
}

export async function createThread(args: { businessId: string; title?: string }) {
  return prisma.chatThread.create({
    data: { businessId: args.businessId, title: args.title ?? 'New chat' },
  });
}

export async function getThread(args: { id: string; businessId: string }) {
  const thread = await prisma.chatThread.findUnique({ where: { id: args.id } });
  if (!thread || thread.businessId !== args.businessId) return null;
  return thread;
}

export async function getThreadMessages(args: { id: string; businessId: string }) {
  const thread = await getThread(args);
  if (!thread) return null;
  const messages = await prisma.chatThreadMessage.findMany({
    where: { threadId: thread.id },
    orderBy: { createdAt: 'asc' },
  });
  return { thread, messages };
}

export async function appendMessages(args: {
  threadId: string;
  businessId: string;
  userText: string;
  agentText: string;
  agentCards: Array<{ kind: string; data: unknown }>;
  usage?: { inputTokens: number; outputTokens: number; cacheRead?: number };
}) {
  const thread = await prisma.chatThread.findUnique({ where: { id: args.threadId } });
  if (!thread || thread.businessId !== args.businessId) return;

  const isFirstMessage = thread.title === 'New chat';
  const updates: Prisma.ChatThreadUpdateInput = { lastMessageAt: new Date() };
  if (isFirstMessage && args.userText.trim()) {
    updates.title = deriveThreadTitle(args.userText);
  }

  await prisma.$transaction([
    prisma.chatThreadMessage.create({
      data: {
        threadId: args.threadId,
        role: 'USER',
        text: args.userText,
        cards: Prisma.JsonNull,
      },
    }),
    prisma.chatThreadMessage.create({
      data: {
        threadId: args.threadId,
        role: 'AGENT',
        text: args.agentText,
        cards:
          args.agentCards.length > 0
            ? (JSON.parse(JSON.stringify(args.agentCards)) as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        usage: args.usage
          ? (JSON.parse(JSON.stringify(args.usage)) as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      },
    }),
    prisma.chatThread.update({ where: { id: args.threadId }, data: updates }),
  ]);
}

export async function deleteThread(args: { id: string; businessId: string }): Promise<boolean> {
  const result = await prisma.chatThread.deleteMany({
    where: { id: args.id, businessId: args.businessId },
  });
  return result.count > 0;
}
