import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from '@/db/schema';
import { isQaMode } from '@/lib/qaMode';

// enableChangeListener lets useLiveQuery re-render screens when rows change.
// QA mode uses its own file, so testing never touches the athlete's real records.
const sqlite = openDatabaseSync(isQaMode ? 'athlore-qa.db' : 'athlore.db', {
  enableChangeListener: true,
});

// WAL for speed; foreign keys are off by default in SQLite.
sqlite.execSync('PRAGMA journal_mode = WAL;');
sqlite.execSync('PRAGMA foreign_keys = ON;');

export const db = drizzle(sqlite, { schema });
export type Db = typeof db;
