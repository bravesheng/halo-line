import Link from 'next/link';

export default function Home() {
  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-bold text-gray-900">哈囉沙龍 LINE 預約系統</h1>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
        <li>
          <Link className="underline" href="/liff/book">
            顧客預約表單（LIFF）
          </Link>
        </li>
        <li>
          <Link className="underline" href="/admin">
            店家後台
          </Link>
        </li>
        <li>
          <Link className="underline" href="/api/line/webhook">
            Webhook 健康檢查
          </Link>
        </li>
      </ul>
    </main>
  );
}
