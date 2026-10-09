import { LiffBookingShell } from './LiffBookingShell';

export const metadata = { title: '線上預約｜哈囉沙龍' };

export default function BookPage() {
  return <LiffBookingShell liffId={process.env.NEXT_PUBLIC_LIFF_ID_BOOK ?? ''} />;
}
