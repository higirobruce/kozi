'use client';

export function HelpFab() {
  return (
    <button
      type="button"
      aria-label="Help"
      onClick={() => alert('Need help?\n\nIn dev, the OTP is 123456. Drop a message in the chat — try “Show me last month’s P&L” or “Am I ready for a bank loan?”.')}
      className="fixed bottom-4 right-4 z-30 grid h-10 w-10 place-items-center rounded-full bg-surface-deep/80 text-foreground/80 ring-soft backdrop-blur transition hover:text-foreground hover:bg-surface-base/80 md:bottom-6 md:right-6"
    >
      <span className="text-base font-medium">?</span>
    </button>
  );
}
