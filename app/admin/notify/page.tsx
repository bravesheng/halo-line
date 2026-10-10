import { NotifyPage } from './NotifyPage';
import { AdminShell } from '@/components/admin/AdminShell';

export const metadata = { title: '通知設定｜哈囉沙龍後台' };

export default function AdminNotifyPage() {
  return (
    <AdminShell liffId={process.env.NEXT_PUBLIC_LIFF_ID_ADMIN ?? ''}>
      <NotifyPage />
    </AdminShell>
  );
}
