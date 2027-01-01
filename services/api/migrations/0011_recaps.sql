-- Year recaps (RC-7).
--
-- One written recap per account, topic and year; the server's own table, never
-- written into the state document. Only accepted recaps are rows: a topic still
-- waiting or being written is derived from the feed profile and the live job.

CREATE TABLE recaps (
  id          TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  topic_id    TEXT NOT NULL,
  topic_title TEXT NOT NULL,
  angle       TEXT NOT NULL,           -- news | learning | both
  year        INTEGER NOT NULL,
  title       TEXT NOT NULL,
  gist        TEXT NOT NULL,
  article     TEXT NOT NULL,           -- JSON ArticleBlock[]
  timeline    TEXT NOT NULL DEFAULT '[]', -- JSON RecapMonth[]
  sources     TEXT NOT NULL DEFAULT '[]', -- JSON RecapSource[]
  job_id      TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE UNIQUE INDEX recaps_once ON recaps(account_id, topic_id, year);
