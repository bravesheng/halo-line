import type { CatalogKind } from '@/lib/catalog';
import { HttpError } from '@/lib/http';

/** 網址上的複數名稱對到 CatalogKind */
export function parseKind(raw: string): CatalogKind {
  if (raw === 'services') return 'service';
  if (raw === 'designers') return 'designer';
  throw new HttpError(404, '找不到這類項目');
}
