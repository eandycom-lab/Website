-- Hilfreich-Zähler (D1-Datenbank „sysai-helpful-db“, Pages-Binding HELPFUL_DB)
-- Anlegen: npx wrangler d1 execute sysai-helpful-db --remote --file=migrations/helpful/0001_helpful.sql

CREATE TABLE IF NOT EXISTS helpful_counts (
  slug  TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0)
);

-- Ein Eintrag pro „Hilfreich“-Klick. Das Token ist eine zufällige UUID,
-- die nur im localStorage des Besuchers liegt. Keine IP, keine Kennung.
-- Nur wer das Token kennt, kann seinen eigenen Klick zurücknehmen.
CREATE TABLE IF NOT EXISTS helpful_votes (
  token      TEXT PRIMARY KEY,
  slug       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
