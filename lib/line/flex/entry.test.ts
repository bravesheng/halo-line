import { describe, expect, it } from 'vitest';
import { buildEntryFlex } from './entry';

function flatten(node: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(node)) node.forEach((n) => flatten(n, out));
  else if (node && typeof node === 'object') {
    out.push(node as Record<string, unknown>);
    Object.values(node).forEach((v) => flatten(v, out));
  }
  return out;
}

describe('M1 入口卡片', () => {
  it('有線上預約與撥打電話兩顆按鈕，並提示當天臨時預約請打電話', () => {
    const msg = buildEntryFlex('https://liff.line.me/test');
    const nodes = flatten(msg.contents);
    const buttons = nodes.filter((n) => n.type === 'button').map((n) => n.action as { type: string; label: string; uri: string });
    expect(buttons.map((b) => b.label)).toEqual(['立即預約', '撥打電話']);
    expect(buttons[0].uri).toBe('https://liff.line.me/test');
    expect(buttons[1].uri).toBe('tel:0903141633');
    const texts = nodes.filter((n) => n.type === 'text').map((n) => String(n.text));
    expect(texts.some((t) => t.startsWith('今日臨時預約，請撥打電話預約'))).toBe(true);
    expect(JSON.stringify(msg)).not.toContain('8285');
  });
});
