CREATE TABLE IF NOT EXISTS bang_na_opportunity (
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    source_url TEXT NOT NULL PRIMARY KEY
) STRICT;

-- Category membership lets the app filter entries without adding fields to the source record.
CREATE TABLE IF NOT EXISTS bang_na_opportunity_category (
    source_url TEXT NOT NULL PRIMARY KEY REFERENCES bang_na_opportunity(source_url) ON DELETE CASCADE,
    category TEXT NOT NULL
) STRICT;
