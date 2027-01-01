-- Notes, term explainers and the lead story of the morning edition (NT-3, ED-2).
--
-- Rows stored before keep the defaults: no note, no terms, not the lead.

ALTER TABLE feed_items ADD COLUMN note TEXT NOT NULL DEFAULT '';
ALTER TABLE feed_items ADD COLUMN terms TEXT NOT NULL DEFAULT '[]'; -- JSON FeedTerm[]
ALTER TABLE feed_items ADD COLUMN lead INTEGER NOT NULL DEFAULT 0;
