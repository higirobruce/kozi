import { redirect } from 'next/navigation';
import { hasAdminSession } from '@/lib/admin/session';
import { AdminLoginForm } from '@/components/admin/AdminLoginForm';
import { BrandMark } from '@/components/shell/BrandMark';

export default async function AdminLoginPage() {
  if (await hasAdminSession()) redirect('/admin');
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-6 rounded-3xl border border-border/40 bg-surface-soft/50 p-8 ring-soft backdrop-blur">
        <div className="flex flex-col items-center gap-2 text-center">
          <BrandMark subtitle="admin" />
          <h1 className="font-display text-2xl">Admin sign-in</h1>
          <p className="text-xs text-foreground/65">
            Paste the <code className="font-mono">ADMIN_KEY</code> set in your environment.
          </p>
        </div>
        <AdminLoginForm />
      </div>
    </main>
  );
}
