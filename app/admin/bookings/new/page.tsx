import { NewBooking } from './NewBooking';
import { AdminShell } from '@/components/admin/AdminShell';

export const metadata = { title: '新增預約｜哈囉沙龍後台' };

export default function NewBookingPage() {
  return (
    <AdminShell liffId={process.env.NEXT_PUBLIC_LIFF_ID_ADMIN ?? ''}>
      <NewBooking />
    </AdminShell>
  );
}
