# Midnight Order — GTA RP Operations Ledger

A mobile-friendly GTA roleplay operations website powered by GitHub Pages, Cloudflare Worker, D1 SQLite and Discord webhook. No login; each person types their RP name.


## Family Dossiers — fictional personnel archive (December 2026)

A new **Family dossiers** page in the sidebar and Overview shortcuts shows a
scrolling series of classified paper case files with cover art, folder tabs,
stamps, photo cards and a dossier index. The order is **Tiff — The Donna / Boss
(rank 1)**, **Rick — Ironkeeper / Underboss (rank 2)**, **Megan —
Quartermaster / Consigliere (rank 3)**, followed by **Ana — Outrider**,
**Tink — Apothecary**, **Frost — Botanists**, **Ice — Botanists** and
**David — Scout** in a shuffled family-member order.

Every person has an editable **Character description**, **Family history**
and **photo** (HTTPS image URL or uploaded PNG/JPEG/WebP). Uploaded photos are
resized/compressed in the browser and stored in the separate D1 dossier table
(maximum roughly 75 KB per picture). The user must enter an RP name before
saving; the dossier records the last editor and time. Stories begin empty
rather than inventing member facts. Removing a photo is supported.

Each file also displays linked **supply purchases and reimbursement status**,
**estimated production ingredient value**, **wages earned / paid / owed**,
**Molly sales generated** and recent member activity. The supply-spending
totals are attributed to the member being reimbursed (payee); the cost
report uses the original RP ledger and respects known nickname links such as
Frost / Roman Frost and Tink / Tinkerbell Dexter. Ingredient valuation is
a separate estimate and **should not be added to purchases as though it were
new money out of the bank**. Figures link back to the main Overview page.

The archive is fetched separately only when opened, not inside the usual
five-minute stock/bank refresh. Dossier edits do not produce finance
events, post Discord messages or invalidate the dashboard D1 snapshot.
A small `mo_family_dossiers` table is automatically created for existing
Cloudflare D1 databases; `worker/schema.sql` includes it for fresh installs.
**Deploy the updated Cloudflare Worker** before editing; no data reset
or manual SQL migration is required.

**Access:** the current RP website has no accounts/roles. Anyone who can
submit to the website can edit dossiers; members should share the link
only within the trusted group. Dossier information is RP-only, not verified
identity information. Use in-game character photos and stories with
permission from their creators.


## Payment safety: NOT PAID defaults and Discord receipt colours (December 2026)

All new payment choices on the **Buy Ingredients**, **Buy Molly**, **Stock Taken Out
to Sell**, and **Who Is Paid?** screens now default to **NOT PAID**.
Nobody is marked PAID by simply opening a form or clicking a receipt.
The user must deliberately choose PAID after the money really moves.
When viewing an already-paid receipt on the correction screen, its existing
PAID status is shown rather than defaulting to an accidental reversal.

Discord embeds for receipts with payments use **red** when a sale,
reimbursement, or wage is unpaid or pending, and **gold** when PAID.
Each payment-bearing message also has an explicit **PAYMENT STATUS** field.
A payment correction from PAID back to NOT PAID sends a red message;
confirming receipt or payout sends a gold message. Stock-only reports,
withdrawals for use, and other actions without a monetary payment retain
their neutral colours. Older Discord messages are not recoloured.

These are UI and receipt-display changes only: the Worker still credits or
deducts the RP joint bank solely on an explicit PAID entry, never on a
default NOT PAID selection. Deploy the latest Worker to activate the
Discord colour changes; no D1 migration is needed.

## Buy Ingredients: custom receipt items and optional delivery (December 2026)

In **Buy Ingredients / Supplies**, registered ingredients work as before:
each stock line increases the corresponding stock quantity on the receipt.

There is also a **Custom receipt-only item** area for purchases from any
unlisted shop. Enter an item name, quantity, and unit price. These custom
items are displayed on the receipt and Discord summary and contribute to
the reimbursement/bank total, **but never add anything to stock or recipe
ingredient counts**. The shop/vendor name remains free text.

Tick **Add $5 delivery fee** when delivery costs $5. Leave it unticked for
**free delivery ($0)**. The fee is charged once per receipt, not per item,
and is shown separately from the item subtotal. Existing receipts that
do not specify this field remain free delivery.

The final amount (registered items + custom items + optional delivery)
is owed to the payee when marked NOT PAID/PENDING; only a PAID purchase or
later payment confirmation decreases the joint bank, and it is deducted
only once. All details are retained in the purchase report and Discord
receipt. A receipt may have **only custom items**; nothing is added to
inventory in that case. Up to 20 combined lines per purchase are allowed.

To enable these options, deploy the latest Cloudflare Worker from
`worker/midnight-order-worker.mjs` to the existing Worker. There are no
new D1 tables or manual migrations.

## Main sections

- **Meth / Weed / Coke / Molly production:** ingredient valuation, finished stock and crew payments owed. Coke runs are paid $500 per run report; Meth $300 per batch; Molly $100 per 10-pill batch.
- **Ingredient receipts:** member purchases, reimbursement requests, and $0 defaults for unknown costs. Powdered Milk is $15; Brick is currently $0.
- **Molly member sales:** $100 per pill paid **to the group**; selling reduces stock and credits the bank only when payment is confirmed.
- **D collections:** one-tap collected report to Discord, next due time five hours later, and an automatic once-only Discord reminder via a Cloudflare Cron Trigger.
- **Stock / Joint bank / Payments / Who is Paid? / History:** shared D1 records with payment status and receipts.


### D1 dashboard snapshot (December 2026)

The Worker now stores the assembled dashboard JSON in a single `mo_state_snapshot`
row in D1. Repeated `/api/v2/state` requests read that one row instead of
re-running the full historical stock, bank, payment, Coke estimate and member
earnings aggregates. Every successful website write invalidates the snapshot,
so the next dashboard read rebuilds it from the ledger; a five-minute expiry is
also used as a safety net for edits made directly in D1. The Worker creates the
table automatically on older databases. No database reset or manual migration
is required. The table is also included in `worker/schema.sql` for new installs.

## Reduce Cloudflare daily usage (December 2026)

To avoid hitting the free Workers/D1 daily caps, the website now fetches shared stock,
bank, receipts and earnings **once every five minutes per visible tab**, rather than
every 30 seconds. Returning to an already-fresh tab does not trigger another
request. A **Refresh** button in the website header gives an optional immediate
read. Saving a report, payment, or stock count still happens **immediately** and
reloads the latest totals.

Automatic alerts and D-collection reminders should be scheduled every **10
minutes**. In Cloudflare **Workers & Pages → icy-rose-receipts → Settings →
Triggers → Cron Triggers**, **replace** the old `* * * * *` with
`*/10 * * * *`. Do not leave both enabled. Until changed, the updated Worker
skips database work on 9 out of 10 of the old minute-based Cron events, but
those scheduled invocations can still count against the Workers request limit.
Stock-related submissions still check low inventory immediately. The backup
Cron check now queries just the inventory balances and pending Coke bricks
instead of reloading every wage, receipt, and bank event.

**Trade-off:** background warnings and 5-hour D-collection reminders may be
around 10 minutes later, and open pages can display figures up to five minutes
old until refreshed. These settings reduce request and D1 usage significantly;
they cannot guarantee the account will never reach a daily cap if many other
services use it. View account-specific Workers Requests and D1 Rows Read metrics
in Cloudflare to identify the actual limiting quota.

## Discord inventory overview + automatic low-stock alerts (December 2026)

The Overview and Stock Inventory pages now include a **Send full stock & bank overview to Discord** button. It sends one Discord embed with the current bank balance, total bank income/outgoings, unpaid wages and reimbursements, money owed to the group, all products and ingredients, chest Coke bricks, 9–12 bag range, **10-bags-per-brick planning estimate**, and readiness for 500 Molly and a minimum of 100 Meth bags. Sending an overview is audited as a **zero-value** event and never moves stock, bank cash or payments.

**Automatic alerts:** The Worker sends a Discord warning when one or more watched inventory items first drop below target. Alerts are based on the **set of low item names**, not every quantity change, so making more Molly while the same ingredients remain low will not spam Discord. When an item recovers above target, the Worker sends a recovery update. The alert checkpoint is automatically created in existing Cloudflare D1; there is **no database reset**. Checks run after stock-affecting entries (production, purchases, sales, manual stock corrections, actual Coke bag counts, report deletions) and from a **ten-minute Cron Trigger** shared with D collection reminders. If you have not already configured Cron, see [SETUP_GUIDE.md](SETUP_GUIDE.md).

**Stock reserve targets:**

- **500 Molly pills:** 50 production batches of 10 pills each; needs **50 Pill Bottles**, **50 Coke bags** (estimated using 10 bags per brick), and **50 Meth Bags** (either already in stock or craftable from Meth ingredients).
- **Always keep 100 Meth bags physically in stock:** The website and Discord alert when the finished Meth Bag count falls below **100**, even if you have enough ingredients to make more. Separately, Meth makes 12 bags per batch, so the ingredients reserve covers **9 complete batches (108 bags)**: 27 Preservative, 27 Bulk Gelatin, 45 Caffeine Pills, 9 Baggies and 9 Vacuum Seals. If there are fewer than 50 finished Meth bags available for the 500 Molly target, the system also reserves ingredient quantities for the extra batches needed to make up that Molly shortfall. These are separate from the physical 100-bag warning.
- 10 bags per Coke brick is a **planning midpoint**, not a guaranteed yield. The 9–12 range remains displayed for comparison. Each Molly batch deducts **exactly 1 Coke bag**; the estimated Coke bags left fall with consumption. Every 10 estimated bags used is displayed as approximately **one brick-equivalent consumed**. The physical chest-brick stock value is **not** secretly decremented, avoiding a second deduction if someone later counts the chest. Use **Set exact amount** or **Confirm bags** for actual stock changes.

**Historical records:** Existing negative Coke bag usage still subtracts from estimates; new code does not wipe this history or invent stock to hide an old shortfall. Reconcile older missing receipts or establish a verified physical count if historical records predate this ledger.

Deploy the latest `worker/midnight-order-worker.mjs` to your existing Cloudflare Worker to enable the overview and alerts, and use the ten-minute Cron schedule above. The website only enables the Discord overview button when the live Worker advertises support. Cloudflare D1, the Discord webhook, bank ledger, payments and earlier reports remain in place.

## Exact stock corrections and smoother inventory editing

The **Stock Inventory** page now supports three clear actions: **Add stock**,
**Remove stock**, and **Set exact amount counted**. Each inventory row also has
a **Set exact** shortcut.

For example, if the website says 50 Molly pills but there are really 37,
select **Molly Pill → Set exact amount counted → 37**. The website creates an
auditable **-13 Molly** stock movement. It does **not** delete the old production
or sale receipts, reset earnings, or change the bank. Zero is a valid exact
count. Products and chest bricks require whole units; ingredients can use up to
three decimal places.

The browser displays the existing stock, target quantity, and computed adjustment
**before** confirmation. Every actual correction gets a Discord receipt.
Chest Coke bricks contribute 9–12 **estimated** Coke bags apiece; correcting the
number of bricks updates this estimate without creating another Coke Run wage.
The exact Coke Bag item instead adjusts **counted** bags, not the chest-brick
estimate. Do not use Set exact to erase historical usage unless you have
verified the physical count and understand the adjustment.

The new `POST /api/v2/stock-set` endpoint checks that the current
stock (including stock from the original legacy reports) still matches the
quantity shown in the browser. If another user changes it first, the server
returns a conflict so the operator can refresh and review the value.
A repeated request ID doesn't make a second correction. No schema changes
are required.

The Stock Inventory page now updates displayed counts in place during automatic
refreshes, instead of rebuilding the form and clearing quantities or reasons.
**Set exact amount** is only enabled after the latest Cloudflare Worker reports
`capabilities.stockExact` in `/api/v2/state`. Add and Remove stock still use
the existing API. On the Joint Bank page, a separate **Set exact bank amount**
shortcut now opens the existing audited exact-bank adjustment, with the old and
new balances and the net difference displayed before saving.

Important: **Bank and stock exact counts are different.** For stock, use the
inventory's physical unit count; for the bank, use the real RP bank amount.
Neither operation confirms a payment or automatically transfers in-game money.

## Read-only Money Audit — tracing missing cash (December 2026)

Use **Treasury & Reports → Money audit / Missing cash** to compare the recorded website balance with what the group actually sees in the GTA RP joint bank. Enter the **current in-game bank balance** (in dollars). The difference is calculated locally; no real bank amount is saved and no payment or stock record is modified.

The audit uses `GET /api/v2/money-audit?page=N` and reports:

- Full event-bank balance vs an **independently reconstructed balance** from every receipt's current PAID/NOT PAID status, plus manual bank changes.
- All PAID Molly sales, other sales, paid wages, paid ingredient reimbursements, and manual bank adjustments. Money in and money out are separate. **Total generated** on the earnings spotlight is *not* the joint bank balance: it also includes unpaid sales and production wages.
- All outstanding member sales and unpaid wages/supplies, not just those visible in the recent report history.
- **Receipts marked PAID but with an incorrect bank movement**, e.g. an amount marked paid but missing its corresponding credit, or an unexpected extra credit. The endpoint checks each original receipt against its linked confirmation/correction events.
- Every bank movement, in batches of 150, with the amount and the recorded running balance after it. Manual **Set exact bank balance** records are shown, even if they change $0.
- Legacy paid sales from the original `reports` table, which are **not automatically added to the new bank ledger**; some may already be represented by an opening-bank adjustment, so don't add them again without verifying.

Use **Copy audit snapshot** on this page to share the summary, outstanding receipts, mismatches, and current 150-movement page for investigation. The export includes RP names and payment references; share only with trusted members. A balanced website ledger still **cannot prove an in-game transfer happened**: the records are self-reported. Compare the actual bank balance, actual game transfers, and Discord receipts for a real cash reconciliation.

A $5,000 discrepancy could be an unmarked 50-pill Molly sale at $100 per pill, an incorrect manual balance reset, a group of smaller missing receipts, or an unrecorded in-game movement. Do not reset the bank or relabel payments based on the difference alone.

This is a read-only feature and requires the latest Cloudflare Worker (no D1 schema migrations, bank resets, or record deletions).

## Linking RP nicknames without duplicating member earnings

Some crew use a short name on one report and a full name on another. By default, the
earnings board now recognizes **Frost → Roman Frost** and **Tink → Tinkerbell Dexter**.
Wages and Molly sales recorded under either name appear as a single member on the rotating
Overview. The preferred name is shown in the cards, while payment/history receipts keep
the original typed RP name for audit.

To add more names, open **Member names / Nicknames** in the website menu. Enter the
**Nickname or older RP name** and **Preferred full RP name**, then link them. The link
is shared across the whole website through an auditable, zero-value event in the existing
Cloudflare D1 ledger and a Discord notice. **Unlink** removes a mapping, separating the
display and member totals again. Do not merge two different people with similar names.

Aliases never modify historical receipts, crew payments, bank movements, stock,
Discord notifications, or original reporter identities. No new database tables are required;
**deploy the updated Cloudflare Worker** for defaults and editable aliases to work.
The site currently has no login or role verification, so only trusted members should
be allowed to manage the alias page.

## Overview dashboard: Molly stock and rotating crew earnings (December 2026)

The Overview shows **Molly pills in stock** (produced minus sold or taken out) alongside the main bank indicators.

A **Crew Earnings • Member Spotlight** rotates through members with production wages OR Molly sales recorded every 5.5 seconds. Its **Total generated** combines wages earned plus the value of Molly sales that member logged/made, with clearly separate **wages paid**, **wages still owed**, **Molly sale money received by the group**, and **Molly sale money still owed to the group**. Group sales are not personal wages. Use the previous/next arrows to switch manually; it stops auto-rotating while hovered/focused or when reduced-motion mode is enabled.

Wages are attributed to the **payee on a production or Coke Run report**. Molly sale revenue is attributed to the RP member entered under **Who made this sale** on Buy Molly (falling back to the reporting member for older sale records and legacy Molly stock sales). The buyer's spending is **not** credited as earnings to the buyer. This is a lifetime aggregation across all current `mo_events` records; reimbursements and manual bank entries are excluded. Statuses come from the original receipts. Confirming a wage payout updates only the wage paid/owed split; confirming a Molly purchase updates only the sale received/owed split. Neither confirmation increases the total generated or changes the bank twice. Deleted test reports are excluded. Different capitalization of the same RP name is grouped together.

**Deploy the latest Cloudflare Worker** to enable the member list, then refresh the GitHub Pages site. Until the Worker is updated, the spotlight shows a setup message instead of inaccurate totals. Existing D1 stock and bank records are preserved; no schema changes are necessary.

## Coke bags used for Molly (December 2026)

**1 Coke bag makes 10 Molly pills.** Each Molly batch now requires exactly one Coke bag and posts a negative Coke stock movement; two batches require two bags. The server rejects an incorrect Coke quantity so the stock estimate cannot be understated by changing a recipe field.

The **Overview**, **Coke Run**, and **Stock Inventory** pages show both estimated Coke bags **from the bricks in the chest** and estimated bags **remaining after recorded usage**, plus Coke bags consumed by Molly. If Coke is used before bags from handed-in bricks have been physically counted, the negative counted balance is applied against the unconfirmed 9–12-bags-per-brick range rather than shown as negative physical stock. An over-usage warning appears when usage exceeds even the high estimate. Confirming a brick run later replaces its estimate with its counted bags, and prior Molly use is still deducted once.

Deploy the updated Cloudflare Worker in addition to the GitHub Pages site. No D1 schema changes or bank changes are required.

## Coke bricks kept in the chest: live estimates (December 2026)

**How it works now:** a Coke runner brings a brick back and leaves it in the chest. Recording the brick (either through Coke Run or the existing `ing:brick` inventory record) immediately counts it as **9–12 estimated Coke bags**. For example, the 8 existing bricks in the chest represent **72–96 estimated bags in stock**. You do NOT need a special historical reconciliation button.

- **Coke Run → Record bricks left in chest:** increases `ing:brick` chest inventory and creates one **$500 crew wage owed**, not yet paid. Powdered Milk remains a separate ingredient. If no exact bags are entered, confirmed bag stock is not increased.
- **Stock Inventory:** shows bricks in chest, gross Coke bag estimate, **estimated remaining bags after usage**, counted bags (if any), and usage for Molly. 1 Coke bag produces 10 Molly; one bag is deducted per Molly production batch. The estimate is a range, not a guaranteed count.
- **Optional actual count:** after bricks are converted to bags, `Confirm bags` replaces the corresponding brick estimate with actual Coke bag stock. The original brick is removed from chest inventory; no extra wage or bank movement occurs. Deleting the run safely reverses its stock effect.
- **Older Coke Run records:** uncounted runs created before the chest update can contribute estimates without automatically converting or changing old D1 records. Existing stock entries are preserved. Historical overlap may require checking report history to avoid duplicates.

**Current historical warning:** 8 bricks = 72–96 bag estimate, but the user reported a net Coke usage deficit of 221 bags. The estimated remaining bags may therefore correctly show 0–0, with 125–149 bags of older usage still unaccounted for. The site shows the gross estimate separately so the bricks never seem missing.

Update the **Cloudflare Worker** using `worker/midnight-order-worker.mjs` in addition to the GitHub Pages website. **No new D1 table or reset is needed.** Do not click historical reconciliation for these 8 chest bricks once the new Worker is in place.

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
