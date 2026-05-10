import { AdminShell } from '@/components/admin/AdminShell';
import { AdminAudit } from '@/components/admin/AdminAudit';

export const dynamic = 'force-dynamic';

export default function AdminAuditPage() {
  return (
    <AdminShell>
      <AdminAudit />
    </AdminShell>
  );
}
