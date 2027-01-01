-- The feed (FD-1..FD-5).
--
-- The app owns the interests: it sends a profile derived from its topic tree,
-- because the server never reads the state document. The server owns what it
-- produces: the runs and the items the coworker brought. Nothing here is ever
-- written into the state document.

CREATE TABLE feed_profiles (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,            -- JSON FeedProfile
  updated_at TEXT NOT NULL
);

CREATE TABLE feed_runs (
  id          TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  job_id      TEXT NOT NULL,
  window_from TEXT NOT NULL,
  window_to   TEXT NOT NULL,
  status      TEXT NOT NULL,           -- queued | done | failed
  news_count  INTEGER NOT NULL DEFAULT 0,
  learning_count INTEGER NOT NULL DEFAULT 0,
  gaps        TEXT NOT NULL DEFAULT '[]',
  created_at  TEXT NOT NULL,
  finished_at TEXT
);

CREATE INDEX feed_runs_by_account ON feed_runs(account_id, created_at);

CREATE TABLE feed_items (
  id           TEXT PRIMARY KEY,
  account_id   TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  run_id       TEXT NOT NULL,
  kind         TEXT NOT NULL,          -- news | learning
  topic_id     TEXT NOT NULL,
  topic_title  TEXT NOT NULL,
  title        TEXT NOT NULL,
  url          TEXT NOT NULL,
  url_key      TEXT NOT NULL,
  source_title TEXT NOT NULL,
  published_at TEXT,
  gist         TEXT NOT NULL,
  article      TEXT NOT NULL,          -- JSON ArticleBlock[]
  format       TEXT,                   -- article | compilation, learning only
  concepts     TEXT NOT NULL DEFAULT '[]',
  builds_on    TEXT NOT NULL DEFAULT '[]',
  sources      TEXT NOT NULL DEFAULT '[]',
  image_url    TEXT,
  added_at     TEXT NOT NULL
);

CREATE INDEX feed_items_by_account ON feed_items(account_id, added_at);
-- A page is shown to an account once; a compilation has no url and no key.
CREATE UNIQUE INDEX feed_items_url_once ON feed_items(account_id, url_key) WHERE url_key <> '';
