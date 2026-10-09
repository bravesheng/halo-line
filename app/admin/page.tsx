import { AdminHome } from './AdminHome';
import { AdminShell } from '@/components/admin/AdminShell';

export const metadata = { title: '店家後台｜哈囉沙龍' };

export default function AdminPage() {
  return (
    <AdminShell liffId={process.env.NEXT_PUBLIC_LIFF_ID_ADMIN ?? ''}>
      <AdminHome />
    </AdminShell>
  );
}
