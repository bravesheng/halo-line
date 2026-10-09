import { BookingApp } from './BookingApp';

export const metadata = { title: '線上預約｜哈囉沙龍' };

export default function BookPage() {
  return <BookingApp liffId={process.env.NEXT_PUBLIC_LIFF_ID_BOOK ?? ''} />;
}
