-- A job claimed by the coworker is leased, not heartbeated.
--
-- The cron runner proves it is alive every half minute while it waits on the
-- model. The coworker is a Claude session elsewhere that calls back only when
-- it has something to say, so its claim carries an explicit deadline instead:
-- until lease_until the job is its own; after it, the job goes back to the
-- queue like any job whose runner died.

ALTER TABLE jobs ADD COLUMN lease_until TEXT;
