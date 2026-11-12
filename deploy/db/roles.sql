-- Runs once, when the database is first created (mounted into the supabase/postgres init scripts).
-- Each login role gets its own password, read from the container environment (/etc/vetotrivia/db.env).
\set pgpass `echo "$POSTGRES_PASSWORD"`
\set authpass `echo "$AUTH_DB_PASSWORD"`
ALTER USER postgres WITH PASSWORD :'pgpass';
ALTER USER supabase_auth_admin WITH PASSWORD :'authpass';
