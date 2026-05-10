import { AdminShell } from '@/components/admin/AdminShell';
import { AdminUpgrades } from '@/components/admin/AdminUpgrades';

export const dynamic = 'force-dynamic';

export default function AdminUpgradesPage() {
  return (
    <AdminShell>
      <AdminUpgrades />
    </AdminShell>
  );
}
