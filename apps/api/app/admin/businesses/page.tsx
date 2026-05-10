import { AdminShell } from '@/components/admin/AdminShell';
import { AdminBusinesses } from '@/components/admin/AdminBusinesses';

export const dynamic = 'force-dynamic';

export default function AdminBusinessesPage() {
  return (
    <AdminShell>
      <AdminBusinesses />
    </AdminShell>
  );
}
