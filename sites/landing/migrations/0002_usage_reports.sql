-- The daily usage reports of installs whose owner said yes
-- (packages/api/src/lib/usage-report.ts). Every column is listed in
-- sites/docs/operations.mdx. Deleting a host deletes all of it.

-- An install. `id` is a hash of a random ID it made for itself.
CREATE TABLE hosts (
	id TEXT PRIMARY KEY,
	cpu TEXT NOT NULL,
	first_day TEXT NOT NULL,
	last_day TEXT NOT NULL
);
CREATE INDEX idx_hosts_last_day ON hosts (last_day);

-- One row per install and day. Features are 0 or 1: in use or not.
CREATE TABLE host_usage (
	host TEXT NOT NULL REFERENCES hosts (id) ON DELETE CASCADE,
	day TEXT NOT NULL,
	members TEXT NOT NULL,
	documents INTEGER NOT NULL,
	mcp INTEGER NOT NULL,
	sync_alerts INTEGER NOT NULL,
	new_design INTEGER NOT NULL,
	PRIMARY KEY (host, day)
);
CREATE INDEX idx_host_usage_day ON host_usage (day);

-- The version an install was on, from the day it was first reported there.
CREATE TABLE host_updates (
	host TEXT NOT NULL REFERENCES hosts (id) ON DELETE CASCADE,
	day TEXT NOT NULL,
	version TEXT NOT NULL,
	PRIMARY KEY (host, day)
);

-- Which integrations an install has connected, and the last day it did.
CREATE TABLE host_integrations (
	host TEXT NOT NULL REFERENCES hosts (id) ON DELETE CASCADE,
	vendor TEXT NOT NULL,
	first_day TEXT NOT NULL,
	last_day TEXT NOT NULL,
	PRIMARY KEY (host, vendor)
);
