// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_long_the_phantom.sql';
import m0001 from './0001_small_magus.sql';
import m0002 from './0002_rename_session_type_tables.sql';
import m0003 from './0003_clean_the_leader.sql';
import m0004 from './0004_goals_and_milestones.sql';
import m0005 from './0005_limitations.sql';
import m0006 from './0006_coaches.sql';
import m0007 from './0007_plans.sql';
import m0008 from './0008_ask_messages.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006,
m0007,
m0008
    }
  }
  