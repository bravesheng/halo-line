import { messagingApi } from '@line/bot-sdk';
import { getEnv } from '@/lib/env';

let client: messagingApi.MessagingApiClient | undefined;

export function lineClient(): messagingApi.MessagingApiClient {
  if (!client) {
    client = new messagingApi.MessagingApiClient({
      channelAccessToken: getEnv().LINE_CHANNEL_ACCESS_TOKEN,
    });
  }
  return client;
}
