CREATE TABLE dog_statues.statue_potential_links (
  statue_id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY REFERENCES dog_statues.statues(id) ON DELETE CASCADE,
  potential_id UNIQUEIDENTIFIER NOT NULL REFERENCES dog_statues.potential_statues(id) ON DELETE CASCADE,
  updated_at VARCHAR(24) NOT NULL
);
CREATE INDEX potential_links_potential ON dog_statues.statue_potential_links (potential_id);
IF DATABASE_PRINCIPAL_ID('dogatlas-runtime') IS NOT NULL
  GRANT SELECT, INSERT, UPDATE, DELETE ON dog_statues.statue_potential_links TO [dogatlas-runtime];
