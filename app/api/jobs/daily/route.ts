import { getAppEnv } from '@/lib/env';
import { runDailyJobs } from '@/lib/jobs/daily';

/** Vercel Cron 會自動帶 Authorization: Bearer $CRON_SECRET */
export async function GET(req: Request) {
  const auth = req.headers.get('authorization');
  if (auth !== `Bearer ${getAppEnv().CRON_SECRET}`) {
    return new Response('unauthorized', { status: 401 });
  }
  const result = await runDailyJobs();
  return Response.json(result);
}
