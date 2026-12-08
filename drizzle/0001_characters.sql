CREATE TABLE IF NOT EXISTS maple_characters (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE,
  PRIMARY KEY (owner, id),
  UNIQUE (owner, name)
);
