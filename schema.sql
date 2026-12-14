CREATE TABLE IF NOT EXISTS bookings(
 ref TEXT PRIMARY KEY, name TEXT, phone TEXT, email TEXT, equipment TEXT, specific TEXT,
 fault TEXT, community TEXT, address TEXT, pref_date TEXT, pref_time TEXT, contact_ok INTEGER DEFAULT 0,
 status INTEGER DEFAULT 0, notes TEXT DEFAULT '', created TEXT, ip TEXT);
CREATE INDEX IF NOT EXISTS idx_created ON bookings(created);
