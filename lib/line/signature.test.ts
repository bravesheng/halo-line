import { createHmac } from 'node:crypto';
import { validateSignature } from '@line/bot-sdk';
import { describe, expect, it } from 'vitest';

describe('x-line-signature', () => {
  const secret = 'test-channel-secret';
  const body = JSON.stringify({ destination: 'U', events: [] });
  const sign = (b: string, s: string) => createHmac('sha256', s).update(b).digest('base64');

  it('正確簽章通過', () => {
    expect(validateSignature(body, secret, sign(body, secret))).toBe(true);
  });

  it('錯誤密鑰或被竄改的內容不通過', () => {
    expect(validateSignature(body, secret, sign(body, 'other'))).toBe(false);
    expect(validateSignature(body + ' ', secret, sign(body, secret))).toBe(false);
  });
});
