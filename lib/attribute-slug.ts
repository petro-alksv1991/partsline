import { slugify } from '../utils/common/slug.utils';

export function toAttributeSlug(value: string): string {
  return slugify(value).replace(/-+/g, '-').replace(/^-|-$/g, '');
}
