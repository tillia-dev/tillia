-- How many Tillia servers asked for the latest version, per day and version.
-- A total and nothing else: no row is about one request.
CREATE TABLE update_checks (
	day TEXT NOT NULL,
	version TEXT NOT NULL,
	checks INTEGER NOT NULL,
	PRIMARY KEY (day, version)
);
