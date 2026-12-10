// Testing on a device or emulator: start Expo with EXPO_PUBLIC_QA_MODE=1
// (`EXPO_PUBLIC_QA_MODE=1 npx expo start --localhost --clear`). The app then uses a separate
// database file (athlore-qa.db) and has no Supabase client, so nothing created while testing
// can sync to the real account or mix with the real records. Never set it for a build.
export const isQaMode = process.env.EXPO_PUBLIC_QA_MODE === '1';
