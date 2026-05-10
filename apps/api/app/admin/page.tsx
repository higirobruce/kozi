import { AdminShell } from '@/components/admin/AdminShell';
import { AdminDashboard } from '@/components/admin/AdminDashboard';

export const dynamic = 'force-dynamic';

export default function AdminHomePage() {
  return (
    <AdminShell>
      <AdminDashboard />
    </AdminShell>
  );
}
