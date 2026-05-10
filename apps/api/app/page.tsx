export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <span className="text-5xl">🏪</span>
      <h1 className="text-3xl font-semibold tracking-tight">SME Finance Assistant</h1>
      <p className="max-w-xl text-muted-foreground">
        Run your business with clarity — income, expenses, taxes, and loan readiness in one place.
      </p>
      <p className="text-sm text-muted-foreground">
        Phase 2 in progress. Auth + transaction APIs are live; the chat UI lands in Phase 5.
      </p>
    </main>
  );
}
