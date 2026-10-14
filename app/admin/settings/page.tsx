import { SettingsPage } from './SettingsPage';
import { AdminShell } from '@/components/admin/AdminShell';

export const metadata = { title: '設定｜哈囉沙龍後台' };

export default function AdminSettingsPage() {
  return (
    <AdminShell liffId={process.env.NEXT_PUBLIC_LIFF_ID_ADMIN ?? ''}>
      <SettingsPage />
    </AdminShell>
  );
}
