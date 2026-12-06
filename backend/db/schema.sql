CREATE SCHEMA IF NOT EXISTS findit_upload;

CREATE TABLE IF NOT EXISTS findit_upload.categories (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE
);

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

CREATE TABLE IF NOT EXISTS findit_upload.item_images (
  item_id uuid PRIMARY KEY REFERENCES findit_upload.items(id) ON DELETE CASCADE,
  image_url text NOT NULL UNIQUE
);
