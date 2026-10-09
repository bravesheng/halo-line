import { describe, expect, it } from 'vitest';
import { decodePostback, encodePostback } from './postback';

describe('postback', () => {
  it('編碼與解碼', () => {
    const data = encodePostback({ a: 'pick', b: 1027, p: 2 });
    expect(data).toBe('v=1&a=pick&b=1027&p=2');
    expect(decodePostback(data)).toEqual({ a: 'pick', b: 1027, p: 2 });
    expect(decodePostback(encodePostback({ a: 'none', b: 5 }))).toEqual({ a: 'none', b: 5 });
  });

  it('無效資料回 null', () => {
    expect(decodePostback('v=2&a=pick&b=1')).toBeNull();
    expect(decodePostback('v=1&a=hack&b=1')).toBeNull();
    expect(decodePostback('v=1&a=pick&b=-1')).toBeNull();
    expect(decodePostback('garbage')).toBeNull();
  });
});
