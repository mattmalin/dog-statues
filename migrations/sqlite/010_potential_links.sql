CREATE TABLE statue_potential_links (
  statue_id TEXT PRIMARY KEY REFERENCES statues(id) ON DELETE CASCADE,
  potential_id TEXT NOT NULL REFERENCES potential_statues(id) ON DELETE CASCADE,
  updated_at TEXT NOT NULL
);
CREATE INDEX potential_links_potential ON statue_potential_links (potential_id);
