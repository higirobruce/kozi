export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      <div className="w-full max-w-sm space-y-4 text-center">
        <h1 className="text-2xl font-semibold">Injira / Sign in</h1>
        <p className="text-sm text-muted-foreground">
          Phase 1 placeholder. The OTP API endpoints are live at{' '}
          <code className="rounded bg-muted px-1">/api/auth/otp/send</code> and{' '}
          <code className="rounded bg-muted px-1">/api/auth/otp/verify</code>. The chat UI lands in
          Phase 5.
        </p>
        <p className="text-xs text-muted-foreground">
          In development, the OTP <code className="font-mono">123456</code> is accepted for any
          phone number.
        </p>
      </div>
    </main>
  );
}
