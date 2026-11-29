ALTER TABLE media_assets ADD COLUMN web_edit_id TEXT;
ALTER TABLE media_assets ADD COLUMN instagram_edit_id TEXT;
ALTER TABLE media_assets ADD COLUMN edit_revision INTEGER NOT NULL DEFAULT 0;
CREATE TABLE photo_edits (
  id TEXT PRIMARY KEY,
  photo_id TEXT NOT NULL REFERENCES media_assets(id),
  settings TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX photo_edits_photo ON photo_edits (photo_id);
