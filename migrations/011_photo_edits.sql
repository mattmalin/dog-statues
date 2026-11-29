ALTER TABLE dog_statues.media_assets ADD web_edit_id UNIQUEIDENTIFIER NULL, instagram_edit_id UNIQUEIDENTIFIER NULL,
  edit_revision INT NOT NULL CONSTRAINT DF_media_edit_revision DEFAULT 0;
CREATE TABLE dog_statues.photo_edits (
  id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
  photo_id UNIQUEIDENTIFIER NOT NULL REFERENCES dog_statues.media_assets(id),
  settings NVARCHAR(MAX) NOT NULL,
  width INT NOT NULL,
  height INT NOT NULL,
  created_at VARCHAR(24) NOT NULL
);
CREATE INDEX photo_edits_photo ON dog_statues.photo_edits (photo_id);
IF DATABASE_PRINCIPAL_ID('dogatlas-runtime') IS NOT NULL
  GRANT SELECT, INSERT, UPDATE, DELETE ON dog_statues.photo_edits TO [dogatlas-runtime];
