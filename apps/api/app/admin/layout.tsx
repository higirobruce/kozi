/**
 * Pass-through layout. The /admin/login page renders bare; every other
 * admin page wraps itself with `<AdminShell>` so the layout doesn't have
 * to sniff the current path.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
