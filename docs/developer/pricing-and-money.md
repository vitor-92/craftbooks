# Pricing and money

Two modules handle money:

- **`server/kdp.ts`**: print cost, royalty, minimum price and suggested price on amazon.com, all in USD;
- **`server/money.ts`**: what's left after US tax withholding, currency exchange and (optionally) Brazilian income tax. It is an estimate for authors paid in BRL.

`GET /api/projects/:id/summary` combines them, and the Listing and Export tabs display the result.

## Print cost table (`PrintCostTable`)

KDP charges a print cost per copy, which it subtracts from the royalty. The defaults (`DEFAULT_PRINT_COST`, amazon.com, black ink on white or cream paper, the table in force since June 2025):

| Trim class | Up to `lowMaxPages` | Above that |
|---|---|---|
| `regular` (≤ 6.12" wide and ≤ 9" tall, e.g. 6×9) | 108 pages → flat **$2.30** | **$1.00 + $0.012 × pages** |
| `large` (every other trim, e.g. 8.5×11) | 108 pages → flat **$2.84** | **$1.00 + $0.017 × pages** |

Royalty settings in the same table:

| Field | Default | Meaning |
|---|---|---|
| `royaltyRate` | 0.60 | Amazon marketplaces at or above the threshold |
| `lowRoyaltyRate` | 0.50 | below the threshold |
| `royaltyThreshold` | 9.99 | list price at which the rate goes up to 60% |
| `expandedRate` | 0.40 | Expanded Distribution |

The table is **editable on the Config page** and stored in `data/config.json` → `printCost`. `getConfig()` merges it over the defaults. When KDP changes its prices, update `DEFAULT_PRINT_COST` (and the defaults in the in-app guide) rather than hard-coding numbers anywhere else. **All KDP rules belong in `kdp.ts`.**

## Functions in `kdp.ts`

| Function | Returns |
|---|---|
| `printingCost(trim, pages, table)` | `lowFlat` if `pages ≤ lowMaxPages`, else `fixed + perPage × pages` (by `trim.large`) |
| `royaltyRateFor(price, table)` | 0.60 at or above $9.99, else 0.50 |
| `royalty(price, trim, pages, table)` | `{ cost, rate, amazon = price×rate − cost, expanded = price×0.40 − cost, minPrice = ceil(cost / 0.50), expandedMinPrice = ceil(cost / 0.40) }`, rounded up to the cent |
| `suggestPrice(trim, pages, drawings, audience, table)` | see below |
| `bookSuggestedPrice(p, pageCount, table)` | `suggestPrice` for a project. Uses `max(pages.length, targetPages)` drawings, so the suggestion already reflects the planned size. |

### `suggestPrice`

1. **Market tier** by audience and number of drawings:

   | Audience | ≤ 25 drawings | 26–44 | ≥ 45 |
   |---|---|---|---|
   | toddlers, kids | $6.99 | $8.99 | $9.99 |
   | teens, adults | $7.99 | $9.99 | $11.99 |

   About 45 drawings or more justify the $9.99 step, where the royalty goes up to 60%.
2. **Cost floor:** `(cost + $1) / 0.50`, rounded up to the next `.99`. This guarantees at least $1 of royalty per sale.
3. `price = max(market, floor)`, and `basis` is `'market'` or `'cost'`, a stable id the UI translates.
4. Also returned: a `low`/`high` range, the `royalty` and `rate` at that price, and `threshold`: what the book would earn at $9.99.

Worked example: 8.5×11 (large), 30 drawings, kids, all extras → 68 pages:

- cost = $2.84 (≤ 108 pages), minimum price = $5.68;
- market tier $8.99, floor `(2.84 + 1) / 0.5 = 7.68` → $7.99, so **price $8.99** (`basis: 'market'`);
- royalty at $8.99 = 8.99 × 0.50 − 2.84 ≈ **$1.65**; at $9.99 = 9.99 × 0.60 − 2.84 ≈ **$3.15**.

The `/summary` route adds `growth`: for 20/30/40/50/60 drawings, the page count (`pageCountForDrawings`), print cost, suggested price and royalty. It shows whether adding pages pays off.

Checks in `summary()` that involve price: an **error** if `listing.price < minPrice`. The listing job passes `minPrice` and the suggested price to Claude, and uses the suggestion when Claude's price is missing or invalid.

## Earnings after tax and exchange (`server/money.ts`)

`FinanceConfig` (Config page → taxes and exchange; `data/config.json` → `finance`):

| Field | Default | Meaning |
|---|---|---|
| `usWithholding` | 0.30 | US withholding on royalties (30% for residents of countries without a tax treaty, such as Brazil) |
| `fxSpread` | 0.02 | estimated loss converting USD → BRL |
| `brIncomeTax` | 0 | Brazilian income tax rate (carnê-leão) on the royalty. 0 means don't calculate. |
| `usdBrlFallback` | 5.5 | manual rate used when the live rate can't be fetched |

- **`usdBrl(cfg)`** fetches the commercial USD-BRL bid from `economia.awesomeapi.com.br` (4 s timeout) and caches it for **6 hours**. When offline it uses `usdBrlFallback` with `source: 'manual'`, and retries after 30 minutes.
- **`earnings(price, rate, printCost, fx, finance)`** computes the per-sale cascade:

  ```
  price
  − Amazon's share      price × (1 − rate)
  − print cost
  = gross royalty       price × rate − printCost
  − US withholding      max(0, gross) × usWithholding
  = net USD
  × exchange rate × (1 − fxSpread)
  − Brazilian tax       max(0, gross) × brIncomeTax × rate_brl, minus a credit for the US tax already withheld
  = BRL in the bank
  ```

`/summary` returns `earnings.current` (at `listing.price`) and `earnings.suggested`.

This part is **Brazil-specific** (BRL, carnê-leão, awesomeapi). To support another currency or tax regime, generalize `FinanceConfig`, `usdBrl` and the UI labels. Nothing else depends on them. These figures are estimates, not tax advice.
