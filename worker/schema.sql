-- Midnight Order RP — D1 SQLite schema. Run in Cloudflare D1 > Console.
-- All data is self-reported. No login or password is required.
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('production','withdrawal','payment')),
  product TEXT NOT NULL CHECK(product IN ('meth','weed','molly')),
  actor TEXT NOT NULL,
  action TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 0,
  movement INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'na',
  related_id TEXT,
  amount_paid_cents INTEGER,
  details_json TEXT NOT NULL,
  discord_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_reports_created ON reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_product ON reports(product, type);
CREATE INDEX IF NOT EXISTS idx_reports_payment ON reports(type,action,payment_status);
CREATE INDEX IF NOT EXISTS idx_reports_related ON reports(related_id);

-- MIDNIGHT ORDER V2: additive finance and stock ledger.
-- SAFE: retains all original `reports` and all other existing D1 tables.
CREATE TABLE IF NOT EXISTS mo_events (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('production','supplies','molly_buy','withdrawal','payment','bank','stock')),
  product TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL,
  action TEXT NOT NULL DEFAULT '',
  quantity REAL NOT NULL DEFAULT 0,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  bank_delta_cents INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'na' CHECK(payment_status IN ('na','pending','unpaid','paid')),
  related_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  discord_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_mo_events_date ON mo_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mo_events_related ON mo_events(related_id);
CREATE INDEX IF NOT EXISTS idx_mo_events_kind_status ON mo_events(kind,payment_status);

CREATE TABLE IF NOT EXISTS mo_stock_moves (
  event_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  delta REAL NOT NULL,
  PRIMARY KEY(event_id,sku),
  FOREIGN KEY(event_id) REFERENCES mo_events(id)
);
CREATE INDEX IF NOT EXISTS idx_mo_stock_sku ON mo_stock_moves(sku);

-- D collection check-ins and one-shot five-hour Discord reminder.
-- Independent table; does not change or delete existing stock / bank records.
CREATE TABLE IF NOT EXISTS mo_d_collections (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  collected_at TEXT NOT NULL,
  due_at TEXT NOT NULL,
  reminded_at TEXT,
  reminder_claimed_at TEXT,
  discord_status TEXT NOT NULL DEFAULT 'pending'
);
CREATE INDEX IF NOT EXISTS idx_mo_d_collections_recent ON mo_d_collections(collected_at DESC, id DESC);

-- Inventory alert checkpoint: prevents duplicate Discord warnings for the same low items.
-- Also created automatically by the Worker when first checking alerts, so old D1
-- databases do NOT need to be reset or manually migrated.
CREATE TABLE IF NOT EXISTS mo_inventory_alert_state (
  id INTEGER PRIMARY KEY CHECK(id=1),
  signature TEXT NOT NULL DEFAULT '[]',
  checked_at TEXT,
  posted_at TEXT
);

-- Cached full website state. The Worker also creates this table lazily for
-- existing databases; this is safe to include when setting up a fresh D1 DB.
-- One cached JSON row replaces repeated scans of the full stock/payment/earnings ledger.
CREATE TABLE IF NOT EXISTS mo_state_snapshot (
  id INTEGER PRIMARY KEY CHECK(id=1),
  payload TEXT,
  updated_at TEXT
);

-- Shared roleplay personnel dossiers (text and small compressed photos).
-- Also created lazily by the Worker for existing D1 databases.
-- Completely separate from money and stock; no report history is modified.
CREATE TABLE IF NOT EXISTS mo_family_dossiers (
  id TEXT PRIMARY KEY,
  description TEXT NOT NULL DEFAULT '',
  history TEXT NOT NULL DEFAULT '',
  photo TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT ''
);

-- Glitches Logistics: in-universe, shared job dossiers and storage kit manifests.
-- This table is also created lazily by the Worker for existing D1 databases.
-- No effect on bank, stock, or existing personnel dossiers.
CREATE TABLE IF NOT EXISTS mo_logistics_jobs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  objective TEXT NOT NULL DEFAULT '',
  places_json TEXT NOT NULL DEFAULT '[]',
  tools_json TEXT NOT NULL DEFAULT '[]',
  backpacks_json TEXT NOT NULL DEFAULT '[]',
  crew TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'planning',
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- David's City Intelligence: fictional GTA V map markers and crew-written people files.
-- Both tables are also created automatically by the Worker for existing D1 databases.
-- No bank or stock changes from intelligence records.
CREATE TABLE IF NOT EXISTS mo_david_pins (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  pos_x REAL NOT NULL,
  pos_y REAL NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  faction TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  source_info TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  confidence TEXT NOT NULL DEFAULT 'reported',
  marker_icon TEXT NOT NULL DEFAULT 'pin',
  marker_color TEXT NOT NULL DEFAULT '#4c9cad',
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mo_david_people (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  alias TEXT NOT NULL DEFAULT '',
  faction TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  last_seen TEXT NOT NULL DEFAULT '',
  linked_pins_json TEXT NOT NULL DEFAULT '[]',
  confidence TEXT NOT NULL DEFAULT 'reported',
  entity_type TEXT NOT NULL DEFAULT 'person',
  categories_json TEXT NOT NULL DEFAULT '[]',
  linked_records_json TEXT NOT NULL DEFAULT '[]',
  photos_json TEXT NOT NULL DEFAULT '[]',
  references_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Optional crew-created categories for GTA V map pins and personnel/group dossiers.
-- Existing installs create this table lazily; no database reset is needed.
CREATE TABLE IF NOT EXISTS mo_david_categories (
  id TEXT PRIMARY KEY,
  default_icon TEXT NOT NULL DEFAULT 'pin',
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);


-- Megan's RP heist planning and exact-split payout statements.
-- Does not alter cash until someone separately records a joint-bank transaction.
CREATE TABLE IF NOT EXISTS mo_megan_heists (
  id TEXT PRIMARY KEY,
  heist_type TEXT NOT NULL,
  title TEXT NOT NULL,
  participants_json TEXT NOT NULL,
  status TEXT NOT NULL,
  income_cents INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT NOT NULL DEFAULT '',
  delirium_amount INTEGER NOT NULL DEFAULT 0,
  family_cash_percent INTEGER NOT NULL DEFAULT -1,
  family_delirium_percent INTEGER NOT NULL DEFAULT -1,
  save_token TEXT NOT NULL DEFAULT ''
);

-- Ana's Garage: fictional GTA V locations; no relation to money/stock.
CREATE TABLE IF NOT EXISTS mo_ana_garage (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  pos_x REAL NOT NULL,
  pos_y REAL NOT NULL,
  expected TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  approach TEXT NOT NULL DEFAULT '',
  caution TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mo_ana_garage_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);


-- IronCloud: independent integer Delirium treasury, wallet directory and
-- unpaid Coke Run payout claims. No connection to the USD bank ledger.
CREATE TABLE IF NOT EXISTS mo_iron_events (
 id TEXT PRIMARY KEY,
 source_id TEXT NOT NULL UNIQUE,
 kind TEXT NOT NULL,
 delta INTEGER NOT NULL,
 person TEXT NOT NULL DEFAULT '',
 title TEXT NOT NULL,
 actor TEXT NOT NULL,
 notes TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mo_iron_events_date ON mo_iron_events(created_at DESC);
CREATE TABLE IF NOT EXISTS mo_iron_wallets (
 name_key TEXT PRIMARY KEY,
 member TEXT NOT NULL,
 wallet_number TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mo_iron_claims (
 run_id TEXT PRIMARY KEY,
 person TEXT NOT NULL,
 amount INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending',
 claimed_by TEXT NOT NULL,
 claimed_at TEXT NOT NULL,
 paid_by TEXT NOT NULL DEFAULT '',
 paid_at TEXT NOT NULL DEFAULT ''
);

-- Rick's Iron Armoury. Entries are fictional GTA roleplay equipment.
-- All stock/loans/repairs are in this independent ledger; no financial data.
CREATE TABLE IF NOT EXISTS mo_armoury_categories (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 created_by TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mo_armoury_items (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL,
 item_type TEXT NOT NULL,
 category TEXT NOT NULL,
 serial TEXT NOT NULL DEFAULT '',
 attachments_json TEXT NOT NULL DEFAULT '[]',
 item_condition TEXT NOT NULL DEFAULT 'ready',
 location TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '',
 stock_qty INTEGER NOT NULL DEFAULT 0,
 active INTEGER NOT NULL DEFAULT 1,
 revision INTEGER NOT NULL DEFAULT 1,
 last_action_id TEXT NOT NULL DEFAULT '',
 created_by TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mo_armoury_loans (
 id TEXT PRIMARY KEY,
 item_id TEXT NOT NULL,
 person TEXT NOT NULL,
 quantity INTEGER NOT NULL,
 returned INTEGER NOT NULL DEFAULT 0,
 purpose TEXT NOT NULL DEFAULT '',
 out_by TEXT NOT NULL,
 out_at TEXT NOT NULL,
 returned_by TEXT NOT NULL DEFAULT '',
 returned_at TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1,
 last_action_id TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS mo_armoury_repairs (
 id TEXT PRIMARY KEY,
 item_id TEXT NOT NULL,
 quantity INTEGER NOT NULL,
 problem TEXT NOT NULL,
 notes TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'open',
 started_by TEXT NOT NULL,
 started_at TEXT NOT NULL,
 finished_by TEXT NOT NULL DEFAULT '',
 finished_at TEXT NOT NULL DEFAULT '',
 resolution TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1,
 last_action_id TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS mo_armoury_events (
 id TEXT PRIMARY KEY,
 item_id TEXT NOT NULL,
 kind TEXT NOT NULL,
 quantity INTEGER NOT NULL,
 person TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 details TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL
);
