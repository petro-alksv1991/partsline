import { describe, expect, it } from 'vitest';
import { toAttributeSlug } from '../lib/attribute-slug';
import { parseProductAttributes } from '../lib/product-attributes';

describe('toAttributeSlug', () => {
  it('builds a slug from a Ukrainian name', () => {
    expect(toAttributeSlug('Бренд товару')).toBe('бренд-товару');
  });

  it('keeps an explicit latin slug', () => {
    expect(toAttributeSlug('Front Left')).toBe('front-left');
  });
});

describe('parseProductAttributes', () => {
  it('treats a missing field as unchanged', () => {
    expect(parseProductAttributes(null)).toEqual({ ok: true, value: null });
  });

  it('keeps an empty list so the product can drop every filter', () => {
    expect(parseProductAttributes('[]')).toEqual({ ok: true, value: [] });
  });

  it('merges duplicate filters and values', () => {
    const raw = JSON.stringify([
      { attributeId: 2, visible: true, termIds: [4, 4] },
      { attributeId: 2, visible: false, termIds: [5] },
    ]);
    expect(parseProductAttributes(raw)).toEqual({
      ok: true,
      value: [{ attributeId: 2, visible: false, termIds: [4, 5] }],
    });
  });

  it('rejects a broken payload', () => {
    expect(parseProductAttributes('{')).toEqual({ ok: false, error: 'Некоректні фільтри' });
    expect(parseProductAttributes('{"attributeId":1}')).toEqual({
      ok: false,
      error: 'Некоректні фільтри',
    });
  });
});
