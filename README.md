# Midnight Order — GTA RP Operations Ledger

A mobile-friendly GTA roleplay operations website powered by GitHub Pages, Cloudflare Worker, D1 SQLite and Discord webhook. No login; each person types their RP name.

## Main sections

- **Meth / Weed / Coke / Molly production:** ingredient valuation, finished stock and crew payments owed. Coke runs are paid $500 per run report; Meth $100 per batch; Molly $100 per 10-pill batch.
- **Ingredient receipts:** member purchases, reimbursement requests, and $0 defaults for unknown costs. Powdered Milk is $15; Brick is currently $0.
- **Molly member sales:** $100 per pill paid **to the group**; selling reduces stock and credits the bank only when payment is confirmed.
- **D collections:** one-tap collected report to Discord, next due time five hours later, and an automatic once-only Discord reminder via a Cloudflare Cron Trigger.
- **Stock / Joint bank / Payments / Who is Paid? / History:** shared D1 records with payment status and receipts.


## Coke bags used for Molly (December 2026)

**1 Coke bag makes 10 Molly pills.** Each Molly batch now requires exactly one Coke bag and posts a negative Coke stock movement; two batches require two bags. The server rejects an incorrect Coke quantity so the stock estimate cannot be understated by changing a recipe field.

The **Overview**, **Coke Run**, and **Stock Inventory** pages now show estimated bags **remaining after recorded usage**, plus Coke bags consumed by Molly. If Coke is used before bags from handed-in bricks have been physically counted, the negative counted balance is applied against the unconfirmed 9–12-bags-per-brick range rather than shown as negative physical stock. An over-usage warning appears when usage exceeds even the high estimate. Confirming a brick run later replaces its estimate with its counted bags, and prior Molly use is still deducted once.

Deploy the updated Cloudflare Worker in addition to the GitHub Pages site. No D1 schema changes or bank changes are required.

## Already handed-in Coke bricks recorded as ingredients

If bricks were already handed in, but **Stock Inventory** still lists them as **Brick (picked up)** and Coke Run says **0 hand-ins**, do **not** submit a new $500 Coke Run just to recover the estimate.

1. Deploy the latest `worker/midnight-order-worker.mjs` to the existing Cloudflare Worker (same D1 binding, no schema change).
2. Open **Coke Run → Already handed in? Reconcile existing bricks**. Enter the number of already-handed-in bricks that still appear in ingredient stock (e.g. 8), then confirm.
3. The correction transfers those bricks out of `ing:brick` ingredient inventory and into the uncounted Coke Run 9–12 bags-per-brick estimate. **No new $500 wage, bank movement, or confirmed Coke bags** are created. Earlier Molly usage stays deducted.
4. If you know the actual bags from those bricks, later use **Confirm bags** on the resulting historical run. The historical reconciliation can also be deleted from Report History to reverse the transfer.

**Warning:** 8 bricks only estimate **72–96 bags**. If the website already shows **221 bags of Coke usage not covered by confirmed stock**, even all 8 handed-in bricks still leave **125–149 bags** of historical usage unaccounted for. This must be reconciled with additional historical records or corrected entries, not silently hidden.

## Coke brick yield estimate (V7)

**Coke Run:** Record how many Coke bricks were handed in. Each brick is estimated to make **9–12 bags** (1 brick = 9–12; 5 bricks = 45–60). The **Overview**, **Coke Run** and **Stock Inventory** pages show separate **uncounted brick estimates**, **actual Coke stock** and their **possible combined range**. Estimated bags are never silently added to confirmed stock.

If the actual number of bags becomes known later, use **Coke Run → Confirm bags** to close the estimate and update counted Coke stock once. A Coke run still creates one **$500 crew payout owed**; confirming actual bags does not create an extra wage or change the bank. Ingredient stocks, including Powdered Milk and collected Brick, are independent.

This requires **Worker version 7** (deploy the latest `worker/midnight-order-worker.mjs`). There are **no new D1 SQL tables**. See [SETUP_GUIDE.md](SETUP_GUIDE.md).

## Payment clarity (V6)

Use **Payments / Who is Paid?** to see three bold-name lists: **We Need to Pay Members**, **Members Need to Pay Us** and **Already Paid / Completed**. Each receipt shows the member RP name, outstanding/paid amount, payment direction and confirmer.

**Confirm money SENT** subtracts a member payout once; **Confirm money RECEIVED** adds a sale once. **Not Paid** reverses an earlier settlement if it was marked by mistake. The joint bank, payment confirmation and original receipt status stay linked in D1 and Discord. New wages and supply receipts record the payee; Molly sales require the buyer's RP name.

Upgrade to Worker **version 6** to use this page. No new D1 SQL tables are required. See [SETUP_GUIDE.md](SETUP_GUIDE.md) for the Cloudflare deployment instructions.

## Latest V4 changes

The website calls the member purchase page **Buy Molly**, with **Paid / Not Paid** recorded as group income due or received. **Coke Run** logs Coke received and a flat $500 run payment; Powdered Milk remains tracked independently in stock. **Stock Out / Sell** is hidden, not deleted. **Joint Bank → Set exact bank balance** makes a logged adjustment, preserving all previous transactions. No new D1 tables or secrets are needed beyond V3. Deploy the latest `worker/midnight-order-worker.mjs` to Cloudflare so the website can connect (Worker version 4).

## Setup

Read [SETUP_GUIDE.md](SETUP_GUIDE.md) for **all three Cloudflare requirements**: run additive D1 SQL (including `mo_d_collections`), deploy the latest Worker, and add the every-minute Cron Trigger `* * * * *` for the five-hour Discord reminder.

The public `site/config.js` has only Worker URL and editable game costs; it must **never** hold the Discord webhook. Cloudflare keeps `DISCORD_WEBHOOK_URL` secret and the D1 `DB` binding. `ALLOWED_ORIGIN` remains `https://gnachonbot.github.io`.

Old Midnight Order history remains intact. Existing legacy Molly buy-in transactions are not retroactively changed. Only new member sales use the new income direction.

## Tests

Run `node --test tests/ledger.test.mjs` with Node.js 22 or later.

**RP-only accounting.** No in-game bank integration or identity verification; payment status is self-reported.
