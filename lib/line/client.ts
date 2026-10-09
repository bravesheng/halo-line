import { messagingApi } from '@line/bot-sdk';
import { getLineEnv } from '@/lib/env';

let client: messagingApi.MessagingApiClient | undefined;

export function lineClient(): messagingApi.MessagingApiClient {
  if (!client) {
    client = new messagingApi.MessagingApiClient({
      channelAccessToken: getLineEnv().LINE_CHANNEL_ACCESS_TOKEN,
    });
  }
  return client;
}
