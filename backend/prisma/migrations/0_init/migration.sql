CREATE SCHEMA IF NOT EXISTS findit_upload;

CREATE TABLE IF NOT EXISTS findit_upload.categories (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE
);
CREATE UNIQUE INDEX IF NOT EXISTS categories_name_lower_key
  ON findit_upload.categories (lower(name));

-- Barang temuan (tabel induk).
CREATE TABLE IF NOT EXISTS findit_upload.items (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category_id integer NOT NULL REFERENCES findit_upload.categories(id),
  found_location text NOT NULL,
  floor smallint CHECK (floor BETWEEN 1 AND 11),
  found_at date NOT NULL,
  status text NOT NULL DEFAULT 'AVAILABLE',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE findit_upload.items
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Status barang dibatasi di level database. Status klaim ada di tabel claims.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'items_status_check') THEN
    ALTER TABLE findit_upload.items ADD CONSTRAINT items_status_check
      CHECK (status IN ('AVAILABLE', 'CLAIM_PENDING', 'APPROVED_FOR_PICKUP', 'RETURNED', 'ARCHIVED'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS items_catalog_order_idx
  ON findit_upload.items (found_at DESC, created_at DESC, id);
CREATE INDEX IF NOT EXISTS items_status_idx ON findit_upload.items (status);
CREATE INDEX IF NOT EXISTS items_category_idx ON findit_upload.items (category_id);
CREATE INDEX IF NOT EXISTS items_floor_idx ON findit_upload.items (floor);

-- Foto katalog (maksimal satu per barang). Barang hasil import CSV boleh tanpa baris di sini.
CREATE TABLE IF NOT EXISTS findit_upload.item_images (
  item_id uuid PRIMARY KEY REFERENCES findit_upload.items(id) ON DELETE CASCADE,
  image_url text NOT NULL UNIQUE
);

-- Tag/alias pencarian, misalnya "botol minum" untuk barang bernama "Tumbler".
CREATE TABLE IF NOT EXISTS findit_upload.tags (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK (name = lower(btrim(name)) AND name <> '')
);

-- Tabel penghubung many-to-many: satu barang punya banyak tag, satu tag dipakai banyak barang.
CREATE TABLE IF NOT EXISTS findit_upload.item_tags (
  item_id uuid NOT NULL REFERENCES findit_upload.items(id) ON DELETE CASCADE,
  tag_id integer NOT NULL REFERENCES findit_upload.tags(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, tag_id)
);
CREATE INDEX IF NOT EXISTS item_tags_tag_idx ON findit_upload.item_tags (tag_id);

-- Klaim barang. Status klaim terpisah dari status barang. Belum ada endpoint (fitur lanjutan).
CREATE TABLE IF NOT EXISTS findit_upload.claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES findit_upload.items(id),
  claimant_name text NOT NULL,
  claimant_contact text NOT NULL,
  proof_description text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'NEED_INFO', 'APPROVED', 'REJECTED')),
  admin_note text,
  reviewed_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX IF NOT EXISTS claims_item_idx ON findit_upload.claims (item_id);
-- Satu barang hanya boleh punya satu klaim yang disetujui (mencegah persetujuan ganda).
CREATE UNIQUE INDEX IF NOT EXISTS claims_one_approved_per_item
  ON findit_upload.claims (item_id) WHERE status = 'APPROVED';

-- Catatan aktivitas admin; ditulis dalam transaksi yang sama dengan perubahan datanya.
CREATE TABLE IF NOT EXISTS findit_upload.activity_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_logs_entity_idx
  ON findit_upload.activity_logs (entity_type, entity_id, created_at DESC);
