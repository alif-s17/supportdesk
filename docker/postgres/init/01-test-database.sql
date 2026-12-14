-- Runs once, when the Postgres container initializes an empty data volume.
-- The main database is created by POSTGRES_DB; this adds a database for the
-- opt-in integration suite (npm run test:db).
CREATE DATABASE supportdesk_test;
