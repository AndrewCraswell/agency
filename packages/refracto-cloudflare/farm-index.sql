-- Dedicated farm database. The dashboard has a separate schema.
CREATE TABLE IF NOT EXISTS farm_images (
  project TEXT NOT NULL,
  hash TEXT NOT NULL,
  PRIMARY KEY (project,hash)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS farm_leases (
  project TEXT NOT NULL,
  owner TEXT NOT NULL,
  exclusive INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY (project,owner)
) WITHOUT ROWID;
