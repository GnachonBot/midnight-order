# Midnight Order RP — Molly Sales, Coke Pay & D Collection Reminders


## 19 December 2026 — Family Shop Armour Plates ($900 each)

**Armour Plates** are now available in **Family Shop → ARMOUR** at **$900 each** (fixed server-side price, 90,000 cents). Other prices remain unchanged: Molly $100, joints $10, other medical supplies $50, bandages free.

Their shared shop stock is tracked as `gear:armour_plate`, separate from the **Iron Armoury custody and repair ledger**. Before the first sale, open **Stock inventory → Family Shop • Armour Plates Stock** and add or set the correct number of plates on hand. Each completed shop sale removes the chosen quantity in one transaction. A paid sale credits the dollar joint bank, while unpaid/pending sales stay on Payments as amounts owed to the group. A free bandage in the same cart does not increase the total. Overselling and duplicate sale requests are rejected.

The updated shop checks `/api/v2/shop-catalog` for `priceRulesVersion: armour-plates-900-v1` and verifies all server-side prices before enabling checkout. **Deploy the latest [Cloudflare Worker](worker/midnight-order-worker.mjs)** to the existing Worker; GitHub Pages alone only publishes the new interface. Retain the `DB` binding and existing secrets and cron. No D1 schema reset, new database or migration is required for this additional stock SKU.



## 18 December 2026 — Family heist shares and Rick's Iron Armoury

**Megan's heists now start with a separate 20% family cut of cash and
20% family cut of Delirium.** The family portion is shown prominently above
the crew sliders. Crew members split the remaining 80% of each currency
by default; family percentages are adjustable if an RP job uses different
terms. The family + crew total must equal 100% for each currency.
A completed operation may legitimately earn **$0 cash, 0 D, or both**.
A zero-earnings operation is still sealed in the heist archive with
zero-valued payouts and no currency or bank movements.

**Only the family's actual Delirium payout is credited to IronCloud.**
Crew Delirium payouts are allocation statements and do not enter the
family vault or trigger transfers to registered member wallets.
Dollar payouts, including the family dollar cut, remain informational;
the existing USD bank does not change when a heist completes.
Family D is credited once using the heist reference and cent/whole-unit
largest-remainder apportionment. If its rounded family D allocation is 0,
IronCloud receives no transaction.

**Historical completed heists are not rewritten.** Pre-upgrade records
are marked as legacy and display the original crew splits and the original
whole-take Delirium credit made by the old Worker. The new default 20% does
not retroactively debit or credit any legacy record. If a historic
IronCloud balance needs correcting, do it explicitly in the existing
IronCloud checkout/adjustment ledger, with a documented RP reason.
Existing saved *planning* heists retain their old split until edited;
a new plan begins with the 20% default.

**Rick's Iron Armoury** is a purple-black RP vault in the Command Centre
and linked from Rick's personnel dossier. It tracks in-game weapons,
body armour, ammunition, repair items, attachments/modifications and
other equipment. Characters can create custom category folders and
equipment types, add multiple attachment names, edit equipment notes,
set locations/serial tags, and record exact shared stock counts.

Open a piece of equipment to **Clock Out** a quantity to an RP character.
The Out on Loan section records *who*, *what*, *how many*, *when*, and
*who issued it*. The **Clock In** action supports partial returns,
tracks the person checking items back in, and prevents returning more
than is outstanding. The **Repair Bay** reserves equipment while a
repair job is open, records the issue and repair resolution, and returns
the quantity to available stock when closed. The Vault Audit records
new equipment, stock changes, each checkout, each return, and repairs.
Only physically available equipment can be issued or removed from stock.
All records are shared in D1; names are self-reported roleplay
identities, **not authenticated permission controls**. The Armoury
does not move any USD bank money, Delirium or consumable stock.

### Cloudflare Worker deployment

The new website files deploy via GitHub Pages, but **saving either
family-share heists or Armoury records requires redeploying the updated
[Worker](worker/midnight-order-worker.mjs) to the existing
`icy-rose-receipts` Cloudflare Worker**. Preserve the D1 binding named
`DB`, Discord webhook configuration, allowed origin and cron triggers.
The new tables `mo_armoury_categories`, `mo_armoury_items`,
`mo_armoury_loans`, `mo_armoury_repairs`, `mo_armoury_events`
are created automatically; existing heists receive two additive family-cut
columns and one save token used to prevent duplicate Delirium credits if
multiple members finish the same heist simultaneously.
**Never reset your D1 database.**
The `/api/v2/megan-heists` response now advertises
`familyCutRulesVersion: family-20-v1`, and
`/api/v2/armoury` advertises `armouryVersion: vault-v1`.
The frontend blocks editing on old Worker builds to avoid lost
family shares or equipment records.



## IronCloud Delirium and the combined Family Shop — 17 December 2026

**Rick’s IronCloud** appears in the left command menu and Rick’s family dossier.
It is a hacker-styled RP currency dashboard with a **shared Delirium treasury
balance**, a timestamped signed audit ledger, a **member-submitted in-game wallet
number directory**, the **five-hour Collect D** workflow, 800-D Coke Run
payment claims, and Rick’s custom checkout panel. Wallet references are
public, self-reported RP identifiers; never submit private keys or real
financial access credentials.

Megan’s Heist Ledger now has **two separate percentage sliders per crew
member**, one for dollar cash and one for Delirium. Each set of cuts must
total exactly 100%. When the final Delirium income is entered and the heist
is sealed, the **family's Delirium share alone** is credited once to the
shared IronCloud treasury (for new heists); the per-member cuts remain
transparent payout allocations.
No automatic transfer to individual wallets occurs. Dollar heist payouts
remain informational and do not alter the dollar bank.

Collecting D from **IronCloud → Collect D** now accepts a whole-number amount.
The old standalone collection tab has been retired. This credits the
Delirium vault and starts the same existing five-hour Discord reminder.
If no currency was earned, enter **0 D** for reminder-only collection.
The same collection reference cannot credit Delirium twice.

On Coke Run, the optional **REQUEST 800 DELIRIUM** checkbox creates an
**UNPAID claim** for the named runner alongside the existing $500 dollar
wage owed. Go to **IronCloud → Coke Payouts**, select **Mark Paid**, and
confirm. Only then is 800 D subtracted from the Delirium treasury. If
the balance is insufficient, payment is rejected without changing anything.
Paid claims and Delirium-credited D collections are protected from deletion
so currency balances cannot silently drift.

**Rick’s Custom Checkout** deducts any whole-number Delirium price after
confirmation and records its item description, recipient, author and
timestamp. The vault also provides an optional documented **opening-balance
credit** for existing RP holdings. Transactions cannot overdraw the ledger.
All Delirium records remain entirely separate from dollar money and stock.

**Midnight Order Family Shop** is one storefront for **Molly Pills**, **all six
Tink Medical Bay supplies**, and **all five Ice/Frost joint varieties**.
Molly costs **$100 per pill**, every joint costs **$10 per item**,
bandages are **free**, and the other five medical supplies are **$50 each**. Each receipt can include multiple items.
Unpaid is the default; choose Paid only after cash was already received.
The backend checks actual existing stock, removes items once, posts Discord
receipts, and credits the existing dollar bank only for confirmed-paid
purchases. Older receipts and legacy Molly-sale amounts are not repriced.
Tiff’s Alchemist Chamber remains the *production* page.

### Activating the new backend

GitHub Pages publishes the website automatically. The updated source in
[`worker/midnight-order-worker.mjs`](worker/midnight-order-worker.mjs) must
still be deployed to the **existing Cloudflare Worker** for IronCloud,
Delirium heist credits, Coke claims, and the family shop to accept shared
records. Preserve the same `DB` D1 binding, `ALLOWED_ORIGIN` variable,
Discord webhook secret and Cron trigger. The Worker uses
`CREATE TABLE IF NOT EXISTS` and one additive `delirium_amount` column
on existing heists. **Do not delete or reset D1.** The
[`worker/schema.sql`](worker/schema.sql) file also documents a fresh install.

Confirm the Worker’s `/api/health` flags include
`ironCloud: true` and `familyShop: true`. If the old Worker is live,
the new interface may be visible, but saving new records will fail clearly
rather than creating false balances.



## Megan Heist Ledger, Ana's Garage Atlas, and Tink's joint cabinet — 17 December 2026

The **Megan's Heist Ledger** navigation and her family dossier now open a
purple-and-gold planning space. Choose a GTA / RP operation, enter as many crew
names as needed (up to 80 per shared record), and set a **whole-number percentage
cut for each member** with a slider. The total must be exactly 100%. Save the
heist as **Planning**, then enter the exact gross income and select
**Complete & split**. The Worker computes cent-perfect allocations using the
largest fractional remainder and seals the completed record to protect payouts
from accidental changes. A plan may be revised or deleted while planning.

**Bank accounting rule:** Completing a heist records payout *allocations*
only. It does **not** deposit the heist take, create a payable balance, mark
any member as paid, deduct joint-bank money, or send a Discord receipt. Actual
cash transfers must be recorded separately in the site's existing bank/payment
workflows so no money is counted twice.

**Ana's Garage Atlas** is a separate purple GTA V map, accessible through the
menu and Ana's dossier. Click **Place a pin**, choose the in-game location,
then add a clear pin name, the expected car/items, drop-off instructions,
approach/jump notes, rat/lookout warnings, a contact name and tags. Filter the
map by drop-off, pickup, jump, rat/lookout, workshop, storage, route or
crew-created categories. Records are shared, credited to the RP name entered
at the top, and guarded by revision numbers. This map does **not** modify
David's City Intelligence, finances or stock.

**Tink's Medical Bay** now displays the same five joint varieties used by
Ice and Frost's Greenhouse in a colour-matched Medicinal Joint Cabinet. These
are **read-only live joint stock counts** from the existing D1 ledger, not
duplicate inventory. Use the Greenhouse to roll/use joints or Stock Inventory
to correct exact counts. Tink's family dossier also shows her joint cabinet.

### Cloudflare deployment required for shared heists and garage pins

GitHub Pages automatically publishes the new website pages. To **enable saving**
heists and garage locations, copy the updated
[`worker/midnight-order-worker.mjs`](worker/midnight-order-worker.mjs) to the
existing Cloudflare Worker named **icy-rose-receipts** and deploy it, preserving
the existing D1 binding `DB`, webhook secret, allowed origin and cron.
The Worker adds `mo_megan_heists`, `mo_ana_garage` and
`mo_ana_garage_categories` automatically with `CREATE TABLE IF NOT EXISTS`.
Do **not** reset the existing D1 database or run `DROP TABLE`.
`worker/schema.sql` contains the full schema for fresh installations.

After deployment, the unauthenticated
`/api/health` endpoint advertises `meganHeists: true` and
`anaGarage: true`; the website can then read and save the new shared records.
Until then, the new pages are visible but display a Worker-update warning
and cannot save new shared records. All existing stock, bank and dossier
information is preserved.


## David's City Intelligence — map categories and full dossier directory (16 December 2026)

The **David’s City Intelligence** navigation now opens a viewport-sized scouting terminal.
**Place Pin On Map** is above the GTA V map; Pin Details opens the pin editor directly,
and **Map Category** creates reusable custom map categories. Pin records have a
separate **How did you find out? / Source of intel** field.

The **People / Gangs / Groups** tab has a searchable dossier index, type and category
filters, and full record files. Each dossier can be assigned **multiple custom
categories**, linked to multiple map pins and other dossiers, and supplied with up
to **four pictures** (HTTPS links or browser-compressed uploads), notes and external
HTTPS references. File detail panes and editors scroll internally where necessary,
rather than scrolling the main website. Only RP characters and fictional GTA V
information should be stored.

**Backend activation:** GitHub Pages publishes the interface automatically, but
**GitHub does not deploy the Cloudflare Worker**. Deploy the matching
[`worker/midnight-order-worker.mjs`](worker/midnight-order-worker.mjs) to the
existing **`icy-rose-receipts`** Cloudflare Worker before using the new editing
controls. Keep its existing D1 binding `DB`, `DISCORD_WEBHOOK_URL` secret,
`ALLOWED_ORIGIN` variable and Cron configuration. The Worker **automatically
creates `mo_david_categories` and adds optional columns to the original
`mo_david_pins` and `mo_david_people` tables**: no D1 deletion, reset or
manual data migration is needed. `worker/schema.sql` includes the new layout
for fresh installations.

To avoid dropping image evidence or custom classifications, the frontend will
show a Worker-update warning and prevent advanced dossier edits until the API
exposes its `categories` collection. Health diagnostics will advertise
`davidIntelDossiers: true` after the new Worker deployment. Intelligence
records never update the joint bank, stock or Discord receipts.


**Existing website:** https://gnachonbot.github.io/midnight-order/

## D1 dashboard snapshot — no manual migration needed

The updated Worker creates a small `mo_state_snapshot` table automatically
the first time the dashboard is opened. It stores one prebuilt JSON copy of
the full dashboard. Repeated refreshes then read **one D1 row**, instead of
recalculating stock, bank totals, payment history, Coke estimates and member
earnings from the entire ledger. Successful website changes invalidate the
snapshot so the next read rebuilds it. A five-minute expiry catches direct
database edits as a fallback.

**Do not delete or reset the existing D1 database.** No manual SQL step is
needed for an existing installation. The table is included in `worker/schema.sql`
for new installations.

## Cloudflare free-tier saver: five-minute website refresh and ten-minute Cron

If your account is approaching the daily Cloudflare Workers or D1 quotas:

1. Deploy the latest Worker code to `icy-rose-receipts`, keeping your D1 binding `DB` and Discord secret.
2. Open Cloudflare → Workers & Pages → `icy-rose-receipts` → Settings → Triggers → Cron Triggers.
3. **Replace** the old every-minute `* * * * *` trigger with **`*/10 * * * *`** (every ten minutes). Do not keep both schedules.
4. The Worker also avoids database work on 9 out of 10 minute-based invocations if the previous trigger hasn't been updated yet. This does **not** eliminate those invocations: changing the Cron schedule in Cloudflare is still essential to reduce Worker requests.
5. The website automatically checks stock and bank every **5 minutes** only while visible. It only refreshes on returning to the tab if the cached data is at least 5 minutes old. The new **Refresh** button triggers an on-demand read, and any saved stock/payment transaction still writes and reloads immediately.
6. The scheduled ingredient check now reads only stock and legacy Coke brick counts, not the full bank/payment/member earnings history. Stock-change alerts are still checked immediately after stock edits; the ten-minute Cron gives a backup check when the website is closed.

Expect scheduled stock warnings and D-collection reminders to be up to around ten minutes later than with the minute-by-minute schedule. These changes reduce usage but **cannot guarantee staying under a limit** if many people or other apps heavily use the same Cloudflare account.

## Current update: Coke bricks in the chest become estimated bag stock

A Coke runner brings a brick back and leaves it in the chest. Record each new run in **Coke Run → Record bricks left in chest**. The Worker adds those bricks to the `ing:brick` chest inventory and immediately counts each one as **9–12 estimated Coke bags** on the Overview, Coke Run and Stock Inventory pages. **1 brick = 9–12**, **5 bricks = 45–60**, **8 bricks = 72–96**.

**The 8 bricks already recorded in Stock Inventory** are automatically included in the bag estimate. Do not create an extra Coke Run or reconcile them again: that could duplicate an old crew wage or count a brick twice. Newly reported Coke runs add their bricks into the same chest stock; each run continues to owe the runner **$500**, not deducted from the joint bank until marked paid.

When a member makes **10 Molly**, the ledger consumes **1 Coke bag**. The site shows both the gross estimated Coke bags from chest bricks and the bags estimated left after recorded use. If older Molly consumption is missing matching Coke supply records, the left-over estimate can be **0** even though bricks are physically present; the gross estimate stays visible, and the historical shortfall warning explains the mismatch. Do not silently reset the old ledger.

If bricks are actually turned into counted Coke bags later, **Coke Run → Confirm bags** replaces that run's brick estimate with the actual counted bags. The run's brick leaves the chest inventory, the counted bags are added once, and **there is no second $500 crew wage**.

**Deploy:** GitHub Pages publishes updates from `site/` automatically. You must also copy the latest `worker/midnight-order-worker.mjs` into the **existing Cloudflare Worker** and deploy it. Keep the same D1 `DB` binding, `ALLOWED_ORIGIN`, Discord webhook secret and Cron Trigger. No new SQL schema or database reset is needed.

## V6 update: Clear Paid / Not Paid and correct member balances

In **Payments / Who is Paid?**, three plain-English lists show:

- **WE NEED TO PAY MEMBERS:** supplies reimbursements and Meth, Molly or Coke wages still unpaid. Member RP name is bold, and the bank is **NOT** reduced until money is confirmed sent.
- **MEMBERS NEED TO PAY US:** Molly purchases and any other unpaid member sales. Buyer RP name is bold; bank money is **NOT** added until money is confirmed received.
- **ALREADY PAID / COMPLETED:** receipts with Paid status, showing the member's RP name, amount, who confirmed payment, and when. They disappear from the unpaid lists.

**To pay a receipt:** click **Confirm payment** beside that person's name, check the exact amount, direction, current bank balance and projected bank balance, then choose **Paid** only AFTER the RP money has actually been sent or received. The Worker updates the original receipt status and applies a single bank adjustment.

**If a receipt was accidentally marked Paid:** select it again, choose **Not Paid**, and confirm the correction. The original bank effect is reversed and the person's name returns to the appropriate unpaid list. Reconfirming an already-Paid receipt does not change the bank again.

- **Buy Ingredients:** the form now includes **Who should we reimburse?** to identify the RP member who needs payment; defaults to the reporting RP name.
- **Production and Coke Run:** use **Who should be paid?** to name the person owed the wage; defaults to the reporting RP name.
- **Buy Molly:** enter the buyer's RP name (required). Paid means money RECEIVED into the bank; Not Paid means the buyer still owes the group.
- **Overview, Joint Bank, History and Collect D:** member RP names are shown in bold with much clearer statuses and outstanding totals.
- **No SQL changes required:** update the website from GitHub and deploy the current `worker/midnight-order-worker.mjs` code to the existing Cloudflare Worker. The website requires Worker API version **6**. Keep the existing `DB` binding, `ALLOWED_ORIGIN`, webhook secret and D reminder Cron Trigger.

**Important:** The website logs what people report; it does not send money to the actual in-game bank. Anyone with the URL can enter an RP name and mark a payment as sent or received. Check the Discord payment receipts against your actual in-game transactions.

## V5 update: Delete test reports

In **Full Report Log**, use the red **Delete** button beside a new or older report. Enter a reason (e.g. **Test order**) and type **DELETE** to confirm.

- Removes the selected report and any of its linked payment confirmations from the active history.
- Automatically recomputes the RP bank and stock totals from the remaining records, so test transactions no longer affect the figures.
- Keeps a zero-value **Deleted report** audit entry showing the RP name, reason, deleted reference, original details and any linked payments. This sends one deletion message to the existing Discord webhook. The earlier Discord messages remain in Discord.
- Payment confirmation entries are deleted together with their original report; deleting an audit entry is blocked.
- Also supports deleting earlier legacy reports and D-collection test records. Removing a D collection updates the saved reminder timer.
- **No SQL migration is needed.** The existing D1 tables remain intact. Deploy the updated `worker/midnight-order-worker.mjs` to Cloudflare and refresh the GitHub Pages site. The site requires Worker API version **5** to enable new report actions.

**Important:** There are still no passwords. Anyone with access to the site can delete a report under a typed RP name. For real group transactions, use caution and review the Discord deletion receipts.

## V4 update: Buy Molly, Coke Run and exact bank balance

The website changes are ready on GitHub. **You must deploy the current `worker/midnight-order-worker.mjs` to your existing Cloudflare Worker** for the new Coke Run and bank adjustment to work. The website checks for Worker version 4 to avoid posting the wrong kind of receipt.

- **Buy Molly:** A member buys Molly from the group. Select **Paid** (credits the joint bank immediately) or **Not Paid** (money owed to the group). Shared Molly stock decreases. The reporting history still identifies these as sales. No price changes: $100 per pill.
- **Coke Run:** Enter the amount of Coke returned. One Coke Run earns **$500 in pending crew pay** and adds the entered Coke to finished stock. There are no ingredient cost fields on the Coke Run form.
- **Powdered Milk:** Stays at **$15** in **Stock Inventory** and **Buy Ingredients** (alongside collected Brick at $0), but is **not automatically consumed** by Coke Run. Adjust ingredient stock separately when necessary.
- **Stock Out / Sell:** Hidden from navigation and unavailable from the page selector. Historical records and backend data stay preserved.
- **Set Exact Bank Balance:** Open **Joint Bank**, choose **Set exact bank balance**, enter the final total and a reason. A confirmation shows the old, new and difference. The Worker records only the adjustment, posts the receipt to Discord, and preserves all old transactions. A stale page is rejected; refresh and retry.
- **Existing D collection reminders:** Unchanged. Keep the current D1 tables, Discord webhook and Cron Trigger. **No additional SQL is needed for V4** if the preceding version was already set up.

**Security:** No login is used. Anyone with access to the website can submit an exact balance adjustment under a typed RP name. Check the Discord change log against your in-game bank.


This update reuses the **same Cloudflare Worker**, **same D1 database**, **same Discord webhook secret**, and **same GitHub Pages repository**. No login is introduced.

## Important — GitHub Pages alone is not enough

The website can be published from GitHub, but the new forms only post after you update the Cloudflare Worker and add three D1 tables (including D collection history). The website will say **CLOUDFLARE UPDATE NEEDED** until then. This prevents a new receipt from accidentally going to the old API.

### Step 1. Run the additional D1 SQL (safe for old records)

1. Open Cloudflare Dashboard → **Workers & Pages** → **D1 SQL Database** → the same database connected to `icy-rose-receipts` as binding `DB`.
2. Click **Console**.
3. Open [`worker/schema.sql`](https://github.com/GnachonBot/midnight-order/blob/main/worker/schema.sql) from GitHub.
4. Copy and run the full SQL script. It uses `CREATE TABLE IF NOT EXISTS` and does **not delete** your old `reports` or any earlier tables. It adds `mo_events`, `mo_stock_moves`, and `mo_d_collections`.
5. Run it once. Running again is safe.

### Step 2. Deploy your updated Worker

1. Open Cloudflare Dashboard → **Workers & Pages** → your existing **`icy-rose-receipts`** Worker → **Edit code**.
2. Back up the current Worker code, then replace **all** of it with the latest [`worker/midnight-order-worker.mjs`](https://github.com/GnachonBot/midnight-order/blob/main/worker/midnight-order-worker.mjs).
3. Click **Deploy**. The Worker URL is unchanged.
4. Keep these existing settings: secret `DISCORD_WEBHOOK_URL`, D1 binding named `DB`, and variable `ALLOWED_ORIGIN` = `https://gnachonbot.github.io` (no `/midnight-order/` path). The Discord webhook URL must **not** go in the public website files.
5. Refresh https://gnachonbot.github.io/midnight-order/ with **Ctrl + Shift + R**. The status should say **LIVE LEDGER CONNECTED**.

### Step 3. Enable the automatic five-hour Discord reminder

1. In Cloudflare Dashboard, open **Workers & Pages → `icy-rose-receipts` → Settings → Triggers → Cron Triggers**.
2. **Use a single Cron Trigger** with expression `*/10 * * * *` (every 10 minutes, UTC). Replace/remove the previous `* * * * *` trigger rather than keeping both. Save it.
3. Leave the Worker code's `scheduled()` handler in place. Cloudflare checks the D-collection deadline; when the **latest** collection is five hours old, it posts the reminder **once** in the same Discord channel.
4. Cron changes can take up to **15 minutes** to propagate. The reminder may arrive **up to around 10 minutes after** its 5-hour deadline. The website **does not have to stay open**.
5. The **Collect D** page immediately posts a separate message when someone clicks **D Collected**, including the RP name, collection time and next due time. Collecting D again resets the five-hour clock.

If the website still says **CLOUDFLARE UPDATE NEEDED**, check that the new `mo_d_collections` table was created in the same D1 database bound as `DB`, and deploy the latest Worker.

### Step 4. Enter opening figures once

1. On **Joint Bank**, enter the current in-game shared bank amount as a single deposit with reason `Opening balance`. The website starts its **new bank ledger** at $0; it deliberately does not guess an amount from historic records.
2. On **Stock Inventory**, use **Stock correction / opening stock** to enter ingredients and products already held that predate these purchase receipts.
3. After that, let receipt and batch reports update balances automatically.

### How to use it

- **Buy ingredients**: Each item and actual price, quantity, buyer name. Choose *Needs reimbursement* if the person personally paid; choose *Bank already paid* only when group funds were actually used. Items enter stock immediately. Discord receives a receipt. The ledger debits only after marked paid.
- **Meth**: 3 Preservative at $40, 3 Bulk Gelatin at $36, 5 Caffeine Pills at $20, 1 Baggie at $30, 1 Vacuum Seal at $30 = **$388 materials** for 12 bags. Reporting the batch consumes stock, adds 12 bags and creates **$100 wages owed**.
- **Weed**: 5 Water at $10 and 5 Plant Nutrition at $25 = **$175 materials**. Enter the output amount manually until confirmed.
- **Coke**: Powdered Milk is **$15**. The collected Brick defaults to **$0**. Coke batch output is entered manually. Each **Coke run report earns a flat $500** in crew pay (owed until paid); multiple batches entered in one Coke run still earn $500 for that report.
- **Molly**: 1 Meth Bag + 1 Pill Bottle at $8 + 1 Coke = 10 pills. Reporting a batch consumes components, adds 10 pills and creates **$100 Molly production pay owed**. The internal Meth Bag and Coke ingredient valuations default to **$0** until actual transfer values are known.
- **Sell Molly $100**: A **member buys from the group**, paying **$100 per pill**. The sale **removes** Molly pills from group stock. A *Paid* sale **adds money to the joint bank** immediately; *Pending* or *Unpaid* are tracked as money owed **to the group** and can be confirmed later. Previously recorded buy-in events remain historically unchanged.
- **Stock out / Sell**: Deduct recorded product stock. A *pending* sale is listed as owed to the family; *paid* updates the recorded joint bank.
- **Pay / Confirm**: Enter a reference from a purchase, wages, Molly member sale or another sale. Confirm paid or not paid. The difference is recorded **only once**, so double-confirming does not double charge the bank. Each confirmation posts to Discord.
- **Joint bank**: Shows settled balance, income, spending, owed payouts and expected income. Reports are recorded in Cloudflare D1 and now refresh every 5 minutes while the page is visible. Use the **Refresh** button at the top for an immediate read; saving a report still refreshes immediately.
- **Collect D**: Press **D Collected** only after collecting in RP. Discord gets an immediate message and, after five hours, one scheduled follow-up. Collection history also appears in the report log. The website currently tracks one shared D-collection clock, not independent clocks for named servers.
- **Full report log**: Shows all new events and earlier Midnight Order reports. Earlier reports remain in reported product stock but **do not retrospectively change the new bank balance**.

### Editing prices and recipes

Update `site/config.js` in GitHub for the *website defaults*. For changes to fixed output and group payout rules, also update the Worker constants (`MO2_FIXED_YIELD`, `MO2_WAGES`, `MO2_MOLLY_BUY_CENTS`) so server-side validation and bank amounts stay aligned. Unknown prices default to **$0**; Powdered Milk is **$15** and the Coke Brick defaults to **$0**. Weed and Coke output quantities remain editable. The rate of **$100 per Molly pill** is a SALE price to a member, not a buy-in cost.

### Safety and accuracy

This is a **GTA RP bookkeeping system**. It does not connect to an in-game bank or perform money transfers; it keeps self-reported records only. Without passwords, anyone with the URL can enter a name, adjust recorded money, and confirm a payment. Check all receipts in Discord and limit access to your group. Browser Origin restrictions alone do not authenticate a player. An unsuccessful Discord send can still leave the record saved in D1; check the website's history before attempting a retry.
