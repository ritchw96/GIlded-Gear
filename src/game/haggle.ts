import type { Customer } from './customers';

export type HaggleResult =
  | { kind: 'accept'; price: number }
  | { kind: 'counter'; price: number }
  | { kind: 'insulted' }
  | { kind: 'leave' };

/** A customer selling to you responds to your offer. Mutates the customer's ask and patience. */
export function sellerRespond(c: Customer, offer: number): HaggleResult {
  if (offer >= c.ask) return { kind: 'accept', price: offer };

  if (offer >= c.minAccept) {
    const p = 0.3 + 0.6 * ((offer - c.minAccept) / Math.max(1, c.ask - c.minAccept));
    if (Math.random() < p) return { kind: 'accept', price: offer };
    c.patience -= 1;
    if (c.patience <= 0) return { kind: 'leave' };
    c.ask = Math.max(offer + 1, Math.round((c.ask + offer) / 2));
    return { kind: 'counter', price: c.ask };
  }

  if (offer < c.minAccept * 0.5) {
    c.patience -= 2;
    return c.patience <= 0 ? { kind: 'leave' } : { kind: 'insulted' };
  }

  c.patience -= 1;
  if (c.patience <= 0) return { kind: 'leave' };
  c.ask = Math.max(c.minAccept, Math.round(c.ask - (c.ask - offer) * 0.25));
  return { kind: 'counter', price: c.ask };
}

/** A customer buying from you responds to your quoted price. */
export function buyerRespond(c: Customer, quote: number): HaggleResult {
  if (quote <= c.willingness) return { kind: 'accept', price: quote };

  if (quote > c.willingness * 1.4) {
    c.patience -= 2;
    return c.patience <= 0 ? { kind: 'leave' } : { kind: 'insulted' };
  }

  c.patience -= 1;
  if (c.patience <= 0) return { kind: 'leave' };
  // Each round they creep a little closer to their real limit.
  const next = Math.round(c.willingness * (0.78 + 0.07 * (c.maxPatience - c.patience)));
  c.lastCounter = Math.min(c.willingness, Math.max(c.lastCounter ?? 0, next));
  return { kind: 'counter', price: c.lastCounter };
}
