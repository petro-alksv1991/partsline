import { describe, expect, it } from 'vitest';
import { attributeFilterWhere, parseAttributeFilters } from '../lib/category-attribute-filters';

describe('parseAttributeFilters', () => {
  it('groups several values of one filter', () => {
    expect(parseAttributeFilters(['brand:bosch', 'brand:mann', 'season:ete'])).toEqual([
      { attributeSlug: 'brand', termSlugs: ['bosch', 'mann'] },
      { attributeSlug: 'season', termSlugs: ['ete'] },
    ]);
  });

  it('drops a broken value and a duplicate', () => {
    expect(parseAttributeFilters(['brand', 'brand:bosch', 'brand:bosch', ' :mann'])).toEqual([
      { attributeSlug: 'brand', termSlugs: ['bosch'] },
    ]);
  });
});

describe('attributeFilterWhere', () => {
  it('requires every selected filter and any of its values', () => {
    expect(attributeFilterWhere([{ attributeSlug: 'brand', termSlugs: ['bosch'] }])).toEqual({
      AND: [
        {
          attributeAssignments: {
            some: {
              attribute: { slug: 'brand' },
              selections: { some: { term: { slug: { in: ['bosch'] } } } },
            },
          },
        },
      ],
    });
  });

  it('leaves the query unchanged when nothing is selected', () => {
    expect(attributeFilterWhere([])).toBeUndefined();
  });
});
