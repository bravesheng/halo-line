import { StaffPage } from './StaffPage';
import { AdminShell } from '@/components/admin/AdminShell';

export const metadata = { title: '後台人員｜哈囉沙龍後台' };

export default function AdminStaffPage() {
  return (
    <AdminShell liffId={process.env.NEXT_PUBLIC_LIFF_ID_ADMIN ?? ''}>
      <StaffPage />
    </AdminShell>
  );
}
