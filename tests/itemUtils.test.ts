import { describe, it, expect } from 'vitest';
import { buildItemsFromRows, mergeDetailItems } from '../src/utils/itemUtils';
import type { OrderItem } from '../src/types';

const ORIGIN = 'https://www.amazon.de';

const item = (overrides: Partial<OrderItem> = {}): OrderItem => ({
  title: 'Card Title',
  asin: 'B000000001',
  quantity: 1,
  price: 0,
  discount: 0,
  itemUrl: `${ORIGIN}/dp/B000000001`,
  ...overrides,
});

describe('buildItemsFromRows', () => {
  it('derives the per-item price from the line total and quantity', () => {
    const [result] = buildItemsFromRows(
      [
        {
          asin: 'B005HDI0C0',
          title: '  Schafskäse  Light ',
          quantityText: ' 2 ',
          totalPriceText: ' 7,98 € ',
        },
      ],
      ORIGIN
    );
    expect(result).toEqual({
      title: 'Schafskäse Light',
      asin: 'B005HDI0C0',
      quantity: 2,
      price: 3.99,
      discount: 0,
      itemUrl: 'https://www.amazon.de/dp/B005HDI0C0',
    });
  });

  it('defaults to quantity 1 and price 0 when cells are empty', () => {
    const [result] = buildItemsFromRows(
      [{ asin: 'B01MG5V9PP', title: 'Brezeln', quantityText: '', totalPriceText: '' }],
      ORIGIN
    );
    expect(result?.quantity).toBe(1);
    expect(result?.price).toBe(0);
  });

  it('parses thousands separators in line totals', () => {
    const [result] = buildItemsFromRows(
      [{ asin: 'B0TEST0001', title: 'TV', quantityText: '1', totalPriceText: '1.299,00 €' }],
      ORIGIN
    );
    expect(result?.price).toBe(1299);
  });

  it('skips rows without a valid ASIN and duplicate ASINs', () => {
    const result = buildItemsFromRows(
      [
        { asin: 'not-an-asin', title: 'x', quantityText: '1', totalPriceText: '1,00 €' },
        { asin: 'b0039ogly1', title: 'Pizza', quantityText: '2', totalPriceText: '7,38 €' },
        { asin: 'B0039OGLY1', title: 'Pizza again', quantityText: '1', totalPriceText: '3,69 €' },
      ],
      ORIGIN
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.asin).toBe('B0039OGLY1');
    expect(result[0]?.price).toBe(3.69);
  });
});

describe('mergeDetailItems', () => {
  it('returns the card items unchanged when the table is empty', () => {
    const existing = [item()];
    expect(mergeDetailItems(existing, [])).toBe(existing);
  });

  it('updates quantity and price of known items and keeps the card title', () => {
    const merged = mergeDetailItems(
      [item({ asin: 'B000000001', title: 'Card Title', quantity: 1, price: 7.98 })],
      [item({ asin: 'B000000001', title: 'Table Title', quantity: 2, price: 3.99 })]
    );
    expect(merged).toEqual([
      item({ asin: 'B000000001', title: 'Card Title', quantity: 2, price: 3.99 }),
    ]);
  });

  it('appends items that only appear in the table, after the card items', () => {
    const merged = mergeDetailItems(
      [item({ asin: 'B000000002' })],
      [
        item({ asin: 'B000000003', title: 'Only in table' }),
        item({ asin: 'B000000002', quantity: 5, price: 0.99 }),
      ]
    );
    expect(merged.map((i) => i.asin)).toEqual(['B000000002', 'B000000003']);
    expect(merged[0]?.quantity).toBe(5);
    expect(merged[1]?.title).toBe('Only in table');
  });

  it('keeps the card price when the table has no price', () => {
    const merged = mergeDetailItems([item({ price: 4.5 })], [item({ price: 0, quantity: 3 })]);
    expect(merged[0]?.price).toBe(4.5);
    expect(merged[0]?.quantity).toBe(3);
  });

  it('fills an empty card title from the table', () => {
    const merged = mergeDetailItems([item({ title: '' })], [item({ title: 'From table' })]);
    expect(merged[0]?.title).toBe('From table');
  });
});
