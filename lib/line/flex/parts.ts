import type { messagingApi } from '@line/bot-sdk';

export type Component = messagingApi.FlexComponent;

export const COLORS = {
  brand: '#C2185B',
  text: '#222222',
  muted: '#8A8A8A',
  line: '#EEEEEE',
  ok: '#2E7D32',
  warn: '#C77700',
  danger: '#C62828',
} as const;

export function text(value: string, opts: Partial<messagingApi.FlexText> = {}): messagingApi.FlexText {
  return { type: 'text', text: value || ' ', wrap: true, size: 'sm', color: COLORS.text, ...opts };
}

/** 標籤／值 一列 */
export function kv(label: string, value: string): messagingApi.FlexBox {
  return {
    type: 'box',
    layout: 'horizontal',
    spacing: 'md',
    contents: [
      text(label, { color: COLORS.muted, flex: 2 }),
      text(value, { flex: 5 }),
    ],
  };
}

export function separator(): messagingApi.FlexSeparator {
  return { type: 'separator', color: COLORS.line };
}

export function pill(label: string, color: string): messagingApi.FlexBox {
  return {
    type: 'box',
    layout: 'baseline',
    contents: [text(label, { size: 'xs', color: '#FFFFFF', align: 'center' })],
    backgroundColor: color,
    cornerRadius: 'md',
    paddingAll: '4px',
    paddingStart: '10px',
    paddingEnd: '10px',
    width: '96px',
  };
}

export function button(
  label: string,
  action: messagingApi.Action,
  style: 'primary' | 'secondary' | 'link' = 'primary',
): messagingApi.FlexButton {
  return { type: 'button', style, height: 'sm', action, color: style === 'primary' ? COLORS.brand : undefined };
}

export function bubble(opts: {
  title: string;
  subtitle?: string;
  status?: { label: string; color: string };
  rows: Component[];
  note?: string;
  footer?: Component[];
}): messagingApi.FlexBubble {
  const header: Component[] = [
    text(opts.title, { weight: 'bold', size: 'lg' }),
  ];
  if (opts.subtitle) header.push(text(opts.subtitle, { size: 'xs', color: COLORS.muted }));
  if (opts.status) header.push(pill(opts.status.label, opts.status.color));
  const body: Component[] = [
    { type: 'box', layout: 'vertical', spacing: 'xs', contents: header },
    separator(),
    { type: 'box', layout: 'vertical', spacing: 'sm', contents: opts.rows },
  ];
  if (opts.note) body.push(separator(), text(opts.note, { size: 'xs', color: COLORS.muted }));
  return {
    type: 'bubble',
    size: 'mega',
    body: { type: 'box', layout: 'vertical', spacing: 'md', contents: body },
    ...(opts.footer && opts.footer.length > 0
      ? { footer: { type: 'box', layout: 'vertical', spacing: 'sm', contents: opts.footer } }
      : {}),
  };
}

export function flex(altText: string, contents: messagingApi.FlexBubble): messagingApi.FlexMessage {
  return { type: 'flex', altText: altText.slice(0, 400), contents };
}
