/**
 * Item-list utilities for order-details pages that render the complete item
 * table (e.g. Amazon Fresh / partner grocery orders such as Knuspr on
 * amazon.de, served under `/uff/your-account/order-details`).
 *
 * On those orders the order-history card and the order-details carousel only
 * show the first few products, so items scraped from the card are
 * incomplete. The details page HTML, however, already contains the full item
 * table (`#item-list-page`, one `<ASIN>-item-grid-row` per product). These
 * helpers turn the raw text of those rows into `OrderItem`s and merge them
 * into the items already collected from the card.
 */

import type { OrderItem } from '../types';
import { parsePrice } from './priceUtils';

/** Raw text extracted from one row of the details-page item table. */
export interface RawItemRow {
  asin: string;
  title: string;
  /** Text of the quantity cell, e.g. "2". */
  quantityText: string;
  /** Text of the line-total cell (quantity × unit price), e.g. "7,98 €". */
  totalPriceText: string;
}

function parseQuantity(text: string): number {
  const match = text.match(/\d+/);
  const qty = match ? parseInt(match[0], 10) : NaN;
  return Number.isFinite(qty) && qty > 0 ? qty : 1;
}

/**
 * Convert raw item-table rows into order items. The table shows line totals,
 * while `OrderItem.price` is documented as the price per item, so the line
 * total is divided by the quantity. Rows without a valid ASIN are skipped.
 */
export function buildItemsFromRows(rows: RawItemRow[], origin: string): OrderItem[] {
  const items: OrderItem[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const asin = row.asin.trim().toUpperCase();
    if (!/^[A-Z0-9]{10}$/.test(asin) || seen.has(asin)) continue;
    seen.add(asin);

    const quantity = parseQuantity(row.quantityText);
    const lineTotal = parsePrice(row.totalPriceText.replace(/[^\d.,-]/g, ''));
    const unitPrice = lineTotal > 0 ? Math.round((lineTotal / quantity) * 100) / 100 : 0;

    items.push({
      title: row.title.replace(/\s+/g, ' ').trim(),
      asin,
      quantity,
      price: unitPrice,
      discount: 0,
      itemUrl: `${origin}/dp/${asin}`,
    });
  }

  return items;
}

/**
 * Merge items from the details-page item table into the items scraped from
 * the order card. The table is authoritative for quantity and price; titles
 * from the card are kept unless they are empty. Items that only appear in the
 * table are appended, preserving the card order first.
 */
export function mergeDetailItems(existing: OrderItem[], detailItems: OrderItem[]): OrderItem[] {
  if (detailItems.length === 0) return existing;

  const byAsin = new Map(detailItems.map((item) => [item.asin, item]));
  const merged: OrderItem[] = existing.map((item) => {
    const detail = byAsin.get(item.asin);
    if (!detail) return item;
    byAsin.delete(item.asin);
    return {
      ...item,
      title: item.title || detail.title,
      quantity: detail.quantity,
      price: detail.price > 0 ? detail.price : item.price,
    };
  });

  for (const detail of detailItems) {
    if (byAsin.has(detail.asin)) merged.push(detail);
  }

  return merged;
}
