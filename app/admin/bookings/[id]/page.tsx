import { Suspense } from 'react';
import { BookingDetail } from './BookingDetail';
import { AdminShell } from '@/components/admin/AdminShell';

export const metadata = { title: '預約詳情｜哈囉沙龍後台' };

/** params 是執行期資料，依 Cache Components 的規則要放在 Suspense 邊界內 */
async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BookingDetail id={Number(id)} />;
}

export default function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <AdminShell liffId={process.env.NEXT_PUBLIC_LIFF_ID_ADMIN ?? ''}>
      <Suspense fallback={<p className="text-sm text-gray-700">載入中…</p>}>
        <Detail params={params} />
      </Suspense>
    </AdminShell>
  );
}
