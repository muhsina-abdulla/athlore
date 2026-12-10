# Feature map and manual test plan

The single place that says what each feature is, where its code lives and how to check it by hand on the Android emulator. Keep it updated when a feature ships (add the screen, the feature entry and its test cases in the same change).

Written from the code as of 2026-12-10. Product intent is in [vision.md](vision.md) and [requirements.md](requirements.md); the stack and data flow are in [architecture.md](architecture.md); the AI and planner plan is in [ai-and-planning.md](ai-and-planning.md).

## 0. How to run the tests by hand

- Emulator: `~/Library/Android/sdk/emulator/emulator -avd Medium_Phone_API_37.0 -gpu swiftshader_indirect`
- App: `npx expo start --localhost`, then open in Expo Go on the emulator.
- Three modes change what you can test:
  - **Local only**: comment out the Supabase key in `.env`. No sign-in screen, no sync, no profile Sign out. Use this for most journal tests.
  - **Signed in**: with the key set, sign in with Google. Sync, the History sync banner, Sign out and the Ask chat need this.
  - **Offline**: turn on airplane mode in the emulator (extended controls or quick settings).
- Font scale: Android Settings > Display > Font size > Largest (1.3x or more) for the "font scale" tests.
- The Ask chat answers only after the `ask` Edge Function is deployed (docs/ai-and-planning.md); until then expect "The AI is not set up yet" or "provider unavailable" notices.

Data safety column in the test tables:
- **local** = writes nothing that syncs (drafts, plans, ask chat, photo, or read-only).
- **SYNCS** = writes a session, goal, milestone, limitation, coach, category, session type or custom exercise that goes to Supabase when signed in. Use throwaway data and delete it afterwards. Never use real health notes in test entries.
- **SYNCS (delete)** = removes or soft-deletes synced data.

The 67 migrated legacy sessions are real data. Do not edit or delete them during testing; use new sessions.

## 1. Screen map

All routes live in `src/app/`. The root layout `src/app/_layout.tsx` guards them: signed in or local-only shows the tabs and pushed screens; signed out with Supabase configured shows only `sign-in`.

| Route | File | How to reach it | Main code |
| --- | --- | --- | --- |
| Sign in | `sign-in.tsx` | Launch while signed out with a Supabase key set | `src/auth/store.ts`, `src/components/BrandMark.tsx`, `GoogleLogo.tsx` |
| Auth callback | `auth-callback.tsx` | Automatic: Google returns to `athlore://auth-callback` (or `exp://127.0.0.1/--/auth-callback` in Expo Go) | `src/auth/store.ts` (`completeSignIn`), `src/auth/redirect.ts` |
| Home (tab) | `(tabs)/index.tsx` | Launch, tap Home | `src/components/SessionCard.tsx`, `WeekDots.tsx`, `features/goals/queries.ts`, `features/plans/` |
| History (tab) | `(tabs)/history.tsx` | Tap History | `features/sessions/HistoryList.tsx`, `DraftList.tsx`, `historyFilter.ts`, `CategoryFilterSheet.tsx`, `DateRangeSheet.tsx`, `components/SyncSummary.tsx` |
| Log session | `log.tsx` | Tap the raised green + in the tab bar; Home "Log a session"; Resume draft | `features/sessions/SessionEditor.tsx`, `useDraftAutosave.ts`, `repo.ts`, `formState.ts` |
| Progress (tab) | `(tabs)/progress.tsx` | Tap Progress; three sections via the segmented control | `components/Segmented.tsx` |
| Progress > Overview | (section) | Progress > Overview | `features/analytics/OverviewSection.tsx`, `stats.ts`, `ConsistencyGrid.tsx`, `DurationChart.tsx`, `ExerciseList.tsx` |
| Progress > Goals | (section) | Progress > Goals; Home "Next milestone" card | `features/goals/GoalsSection.tsx`, `GoalPath.tsx`, `GoalSheet.tsx`, `MilestoneSheet.tsx`, `MilestoneDetailSheet.tsx`, `LinkSessionsSheet.tsx`, `evaluator.ts` |
| Progress > Body | (section) | Progress > Body | `features/body/BodySection.tsx`, `LimitationSheet.tsx` |
| Ask (tab) | `(tabs)/ask.tsx` | Tap Ask (lifting bot icon) | `features/plans/PlansSection.tsx`, `components/LiftingBotIcon.tsx` |
| Ask chat | `ask-chat.tsx` | Ask > "Ask about your training" | `features/ask/` (`loop.ts`, `tools.ts`, `answer.ts`, `client.ts`, `repo.ts`, `status.ts`), `supabase/functions/ask/` |
| Before class | `brief.tsx` | Ask > "Your notes for the next class"; Home "Before class" card | `features/brief/queries.ts` |
| Plan | `plan/[id].tsx` | Ask > Plans > a plan; Ask > New plan; Home "Today's plan" card | `features/plans/` (`PlanBlockCard.tsx`, `PlanSheet.tsx`, `FinishSheet.tsx`, `planToDraft.ts`, `finish.ts`, `repo.ts`) |
| Session detail / edit | `session/[id].tsx` | History row; Home "Last session"; brief entry; ask citation; plan "Logged. Open the session" | `features/sessions/queries.ts`, `SessionEditor.tsx`, `ExerciseTable.tsx` |
| Exercise detail | `exercise/[id].tsx` | Progress > Overview > Exercises (expand) > an exercise | `features/analytics/exerciseHistory.ts` |
| Recently deleted | `deleted.tsx` | History > "Deleted · N" chip (only shown when N > 0) | `features/sessions/purge.ts`, `repo.ts` |
| Profile | `profile.tsx` | Avatar at top right of any tab screen | `features/profile/photo.ts`, `src/auth/store.ts` |

Shared sheets and pieces: `components/BottomSheet.tsx`, `DatePickerSheet.tsx` (Monday first), `ConfirmDialog.tsx` (replaces system alerts), `KeyboardScrollView.tsx`, `TextField.tsx`, `CollapsibleRow.tsx`, `TabBar.tsx` (custom, do not replace), `ui.tsx` (Txt, Card, Chip, Button, Stars, ProgressBar, Avatar, Icon, SectionTitle, SyncBadge, TabScreen, StackScreen). Tokens: `src/theme/tokens.ts`.

## 2. Features by area

Format: what it does. Code. Data (local or synced). Rules it must respect.

### 2.1 Home
- **Greeting, date, avatar**: time-of-day greeting; avatar opens Profile. Code: `(tabs)/index.tsx`, `components/ui.tsx` (TabScreen, Avatar). Data: reads only. Rules: none.
- **Resume draft banner**: "N drafts saved on this phone, Resume"; resumes the newest draft (new session to Log, edit draft to the session screen). Code: `index.tsx`, `features/sessions/resume.ts`. Data: local read. Rules: drafts survive restarts.
- **Today's plan card**: shows the open plan for today with "N of M done"; "Finish" appears once something is ticked. Code: `index.tsx` (TodaysPlan), `features/plans/`. Data: local. Rules: planning supports the athlete, never replaces coaches.
- **Empty state**: "Log your first session" when no sessions and no drafts. Code: `index.tsx`, `components/EmptyState.tsx`.
- **This week**: sessions vs training days and weekday dots (Monday first). Code: `index.tsx`, `WeekDots.tsx`, `lib/dates.ts`. Data: read. Rules: sessions and training days are different numbers; uses training date.
- **Before class card**: opens the brief (only when there is at least one session). Code: `index.tsx`.
- **Next milestone**: first unfinished milestone of the first goal that has one, with percent bar (measurable) or "Skill milestone" text; tapping opens Progress > Goals. Code: `index.tsx`, `features/goals/queries.ts`.
- **Last session**: the newest session card, "See all" opens History. Code: `components/SessionCard.tsx`.

### 2.2 Log session and drafts
- **Log form**: date (own calendar sheet, no future days, default today), category chips (defaults + Other), training focus, duration chips (1, 1.5, 2, 2.5, 3 hr, Other minutes), session type chips (multi-select, Other), seven optional detail sections plus Exercises. Code: `log.tsx`, `features/sessions/SessionEditor.tsx`, `detailSections.ts`, `formState.ts`, `components/DatePickerSheet.tsx`. Data: draft local, saved session SYNCS. Rules: only date and category are required; training date separate from created/submitted; category required but not a fixed enum; several session types; exercise detail optional.
- **Other category / session type sheet**: pick, add, remove custom entries; a custom chip only shows while selected; a custom entry used by a non-deleted session cannot be removed; removal is a soft delete. Code: `OtherOptionsSheet.tsx`, `repo.ts`. Data: SYNCS (lookups).
- **Draft autosave**: saves while typing, "Draft saved" indicator, survives restart. Code: `useDraftAutosave.ts`, `repo.ts` (`getDraft`, `deleteDraft`). Data: local only. Rules: drafts survive restarts, offline and failed syncs; submitted only when the server confirms (the session stays "waiting to sync" until then).
- **Delete draft**: trash icon in the Log header with a confirm. Code: `log.tsx`. Data: local.
- **Save session / Add another session today**: saves, then closes or resets the form for another session on the same date. Code: `log.tsx` (`save`), `repo.ts` (`saveSession`). Data: SYNCS. Rules: client-generated id so retries never duplicate; save is all-or-nothing.
- **Keyboard toolbar**: Next/Done bar steps through open detail sections. Code: `DetailToolbar.tsx`, `KeyboardScrollView.tsx`.
- **Rating and mood**: 5 stars with half steps stored 1-10; mood 1-5 (Rough to Great). Code: `Stars` in `ui.tsx`, `MoodPicker.tsx`. Rules: rating 1-10; new moods use `mood_scale`, legacy text stays in `mood_text`, never derived from each other.
- **Coach picker**: see 2.9.

### 2.3 Exercises (inside Log and Edit)
- **Exercise picker**: master list (45 by muscle group), search, recently used, add custom. Code: `ExercisePickerSheet.tsx`, `src/db/defaultExercises.ts`. Data: custom exercises SYNC.
- **Set table**: per exercise, kind (reps and weight, added load, bodyweight, time, distance), set rows, "x" count for identical sets, Top set marker (one per exercise, not on a repeated row), notes, "+ Add set" copies the previous set. Code: `ExercisesEditor.tsx`, `ExerciseTable.tsx`, `formState.ts`. Data: SYNCS with the session. Rules: optional, never slows logging; repeated rows saved as one row per set and folded back when opened.

### 2.4 History, search and filters
- **Month cards**: one card per month, one line per session, day on the left, sync badge per row. Code: `HistoryList.tsx`, `(tabs)/history.tsx`. Data: read.
- **Drafts list**: drafts (new and unsaved edits) above the list, each with a delete. Hidden while searching or filtering. Code: `DraftList.tsx`.
- **Search**: every typed word must appear somewhere in a session (focus, techniques, self-assessment, coach feedback, injury, proud of, to improve, mood text, category, session type, exercise name); `%` and `_` literal; deleted sessions never match; 250 ms debounce. Code: `historyFilter.ts`, `components/SearchField.tsx`.
- **Category filter** (multi) and **Date range** (presets: this week, last 7 days, this month, last month, last 3 months; custom from/to, inclusive, training date). Code: `CategoryFilterSheet.tsx`, `DateRangeSheet.tsx`, `historyFilter.ts`. "Clear all", "N sessions found", empty-result state.
- **Sync summary banner**: see 2.12. **Deleted chip**: see 2.6.
- **Legacy sessions**: 67 migrated sessions have no category; saving an edit needs a category first.

### 2.5 Session detail, edit, delete
- **Read view**: title, long date, "Recorded at HH:MM" (created time, separate from training date), sync badge, chips, text blocks, injury card in red tint, coach feedback signed with coach name, rating and mood (legacy mood text verbatim), exercise tables. Code: `session/[id].tsx`, `detailSections.ts`. Data: read. Rules: show recorded values exactly.
- **Edit**: pencil in header opens the log form (close icon header), Save changes, autosaves an edit draft; "Continue editing" card appears when an unsaved edit draft exists. Code: `session/[id].tsx`, `useDraftAutosave.ts`. Data: SYNCS.
- **Delete**: Delete session in edit mode with confirm; soft delete. Code: `repo.ts` (`deleteSession`). Data: SYNCS (delete).

### 2.6 Recently deleted (recycle bin)
- Lists soft-deleted sessions with "Deleted ..., removed in N days"; **Restore** (also restores a category or type removed meanwhile); **Empty** removes everything for good after confirm, from phone and server; refuses and says why when signed out (with server configured) or when the server call fails; 90-day automatic purge at app start. Code: `deleted.tsx`, `features/sessions/purge.ts`, `repo.ts`. Data: SYNCS (delete / restore). Rules: deleted sessions are hidden from history and analytics.

### 2.7 Progress > Overview (analysis)
- Range toggle (Last 4 weeks, Last 12 weeks, All time); sessions, training days, hours; hours per week (per month for All time); Consistency calendar (12 weeks per page, arrows, Monday on top, darker green 1 session, brighter 2 or more, tap a day); collapsible By category, By session type, Self-rating, Exercises; plain-summary of duration trend vs the previous period. Code: `OverviewSection.tsx`, `stats.ts`, `durationTrend.ts`, `ConsistencyGrid.tsx`, `DurationChart.tsx`, `ShareRows.tsx`, `ExerciseList.tsx`, `components/CollapsibleRow.tsx`. Data: read. Rules: training date, sessions vs training days kept apart, labelled analysis, works without AI, legacy ratings keep original numbers, hours count only sessions with a duration.
- **Exercise detail**: personal best per kind and unit, small trend, recent sets; kg and lb never mixed. Code: `exercise/[id].tsx`, `exerciseHistory.ts`.

### 2.8 Progress > Goals and milestones
- **Goals**: create, rename, delete; goal chips; progress bar "N of M milestones"; finished goals move to a collapsed "Completed goals" list. Code: `GoalsSection.tsx`, `GoalSheet.tsx`. Data: SYNCS.
- **Milestone path**: winding map (`GoalPath.tsx`). **Measurable** milestone (count sessions, training days or hours; optional category; optional start date; target) completes by itself and stays completed (`evaluator.ts`, mounted in `_layout.tsx`); **skill** milestone completed by hand ("Mark as complete" / "Reopen"). Code: `MilestoneSheet.tsx`, `MilestoneDetailSheet.tsx`, `criteria.ts`, `milestoneStats.ts`. Data: SYNCS. Rules: automatic vs manual as stated in CLAUDE.md.
- **Link sessions** to a milestone (optional), linked count, how long a finished milestone took, a pace estimate only with enough recent data. Code: `LinkSessionsSheet.tsx`, `milestoneStats.ts`. Data: SYNCS.

### 2.9 Coaches
- Searchable coach sheet in the Coach feedback section: most used first, several allowed, add new from search text, remove with confirm. Stored comma separated in `sessions.coach_name`. Code: `features/coaches/CoachPicker.tsx`, `data.ts`, `names.ts`. Data: SYNCS (coaches table plus names already in sessions).

### 2.10 Progress > Body (limitations)
- Current limitations only (area chips + free text, spare muscle groups, movements to avoid, note, since date); "It's better: end it today" / "It's back: mark as current"; ended ones under "Past · N". Injury history is not listed here. Code: `features/body/`. Data: SYNCS. Rules: deliberately minimal; limitations also show in the brief.

### 2.11 Plans (Ask tab), Ask tab, Ask chat, Before-class brief
- **Ask tab**: card to the chat, Plans (Today, Upcoming, Earlier not done, Done last 5), Before class card. Code: `(tabs)/ask.tsx`, `PlansSection.tsx`.
- **Plans**: day (future allowed), optional title/category/duration, typed blocks (Warm-up, Strength, Technique, Drill, Conditioning, Mobility, Rehab, Sparring, Cool-down, Note) of tick-able lines, exercise lines from the exercise list with sets, reps, load, kg/lb; reorder arrows; ticking saves at once. Code: `plan/[id].tsx`, `features/plans/`. Data: **local only** (not synced or backed up).
- **Finish training**: checked items only become a normal draft via `planToDraft`; sheet asks rating and mood and category if missing; Save session (via `saveSession`, marks the plan done and links the session) or Edit full log (opens the draft in Log). Deleting the draft clears the link. Code: `finish.ts`, `FinishSheet.tsx`, `planToDraft.ts`. Data: draft local, saved session SYNCS.
- **Ask chat**: the model asks for tools that run on local SQLite; answer blocks labelled Recorded, Analysis, Suggestion with "Session N" citations; suggested questions; "Clear chat"; status line (limit, busy, offline). Code: `ask-chat.tsx`, `features/ask/`. Data: chat local (`ask_messages`); sends question text and tool results to the Edge Function, so use no real health notes while testing. Rules: AI is a separate layer; never claims anything not in the records; labelled.
- **Before-class brief**: per trained category (chips, most recent first): latest 3 coach feedback, to-improve and techniques entries quoted verbatim, "Working around" current limitations, "RECORDED" label. Code: `brief.tsx`, `features/brief/queries.ts`. Data: read. Rules: quoted only, nothing generated.

### 2.12 Profile, sign in/out, sync
- **Sign in**: "Continue with Google" (only when Supabase is configured and signed out). Expo Go opens the system browser and needs `--localhost`. Code: `sign-in.tsx`, `src/auth/`.
- **Profile**: name, email, photo (pick from gallery, square crop, copied into app storage, per account, not synced; falls back to Google picture then initials), Sign out with confirm (local scope, works offline, deletes nothing, message counts unsynced sessions). Code: `profile.tsx`, `features/profile/photo.ts`. Data: local.
- **Sync engine**: outbox, push lookups then sessions/goals/limitations/coaches, pull; never overwrites an unsent local edit; offline or signed out leaves everything queued. Code: `src/sync/` (`engine.ts`, `worker.ts`, `remote.ts`, `supabaseRemote.ts`, `enqueue.ts`, `friendlyError.ts`, `status.ts`). Data: SYNCS.
- **History banner** (`components/SyncSummary.tsx`, signed in only): "All sessions synced / Last synced HH:MM", "N sessions waiting to sync", "Syncing", "Offline, N waiting", failure texts counting sessions and other changes (goals, limitations, coaches), "Sync now" / "Retry all". Per-row SyncBadge in lists.

## 3. Test cases

IDs are stable; add new ones at the end of an area. "Preconditions" are noted in steps when they matter.

### 3.1 App shell and navigation (NAV)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| NAV-01 | Launch the app (local-only mode) | Splash then Home with greeting and date; no sign-in screen; no spinner flash (background colour only) | local |
| NAV-02 | Tap each tab: Home, History, Progress, Ask | Each opens with a fade; active tab is green; tab bar has raised green + in the centre | local |
| NAV-03 | Tap the + button | Log session slides up from the bottom | local |
| NAV-04 | From Home tap a session card, then Android back | Slides in from the right; back returns to Home with scroll kept | local |
| NAV-05 | Open Log, press Android back with an empty form | Returns without error; no draft is left in History | local |
| NAV-06 | Tap the avatar on each of the four tabs | Profile opens each time; back returns to the same tab | local |
| NAV-07 | Rotate or background and reopen the app on a pushed screen | Screen state is restored or the app returns to a valid screen, no crash | local |
| NAV-08 | Signed-out with key set: launch | Only the sign-in screen is reachable; back does not reveal tabs | local |
| NAV-09 | Set font size to largest (1.3x+), visit all four tabs | No clipped text; tab labels readable; nothing hidden under the tab bar | local |
| NAV-10 | Visual: all tab screens | Title large on the left, avatar right, 20 px side margin, sentence-case labels, no exclamation marks | local |

### 3.2 Home (HOME)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| HOME-01 | Fresh install, no sessions or drafts: open Home | Empty state "Log your first session" and a green "Log a session" button; no week or milestone cards | local |
| HOME-02 | Tap "Log a session" | Log screen opens | local |
| HOME-03 | Save one session dated today, return to Home | This week shows 1 session, 1 training day; today's dot filled; Last session card shows it | SYNCS |
| HOME-04 | Save a second session today | 2 sessions, 1 training day (singular "training day"); week dots unchanged | SYNCS |
| HOME-05 | Save a session dated earlier this week | Dot for that weekday filled; weeks start on Monday | SYNCS |
| HOME-06 | Start a draft in Log, leave | Banner "1 draft saved on this phone  Resume" appears | local |
| HOME-07 | Create a second draft | Banner says "2 drafts"; Resume opens the newest | local |
| HOME-08 | Tap Resume on an edit draft (unsaved edit to a session) | Opens that session's screen, not Log | local |
| HOME-09 | Create a goal with a measurable milestone, return to Home | "Next milestone" card with goal name, title and percent bar | SYNCS |
| HOME-10 | Create a goal with only a skill milestone | Card shows "Skill milestone. Mark it done when you have it." and no percent | SYNCS |
| HOME-11 | Tap the Next milestone card or its "Progress" action | Progress opens on the Goals section | local |
| HOME-12 | Tap "Before class" card (needs at least one session) | Brief opens | local |
| HOME-13 | Tap Last session card, then "See all" | Session detail opens; "See all" opens History | local |
| HOME-14 | Plan for today with 0 ticked lines | "Today's plan" card shows title and "0 of N done" and a chevron | local |
| HOME-15 | Tick a line in today's plan, return to Home | "Finish" in green replaces the chevron; tapping Finish opens the Finish training sheet | local |
| HOME-16 | Visual | Exactly one filled green button at most (empty state); cards use `space.md` gaps; no hard-coded colours | local |

### 3.3 Log session and drafts (LOG)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| LOG-01 | Open Log | Date shows today; no category selected; footer says "Choose a category to save." and Save session is disabled | local |
| LOG-02 | Tap Grappling, then Save session | Session saved, screen closes, appears in History and Home | SYNCS |
| LOG-03 | Tap the date row | Own calendar sheet (not the system dialog), Monday first, future days disabled | local |
| LOG-04 | Pick a past date and save | History shows it on that date, sorted by training date not creation time; detail shows "Recorded at" now | SYNCS |
| LOG-05 | Tap Other under Category, type "Wrestling", add | New category selected, chip shown while selected; sheet closes | SYNCS |
| LOG-06 | Select another category | "Wrestling" chip disappears from the row; it is listed inside Other | local |
| LOG-07 | Save a session using "Wrestling", then try removing it in the Other sheet | Removal is refused (still used by a session) | SYNCS |
| LOG-08 | Add a custom category you have not used, remove it | Removed from Other list | SYNCS (delete) |
| LOG-09 | Type training focus with 300 characters | Field grows; no clipping; keyboard stays below field | local |
| LOG-10 | Tap duration presets 1 hr then 2 hr; tap 2 hr again | Selection moves, tapping the selected one clears it; total line updates | local |
| LOG-11 | Tap duration Other, type 75 | Minutes field appears; total shows 1 h 15 min (or equivalent); preset chips deselect | local |
| LOG-12 | Type non-digits in the minutes field | Only digits kept; empty clears the duration | local |
| LOG-13 | Select two session types (Technique Drill, Sparring) | Both stay selected (check marks); both shown in detail after save | SYNCS |
| LOG-14 | Session type Other: add "Pads" | Added and selected; chip only while selected | SYNCS |
| LOG-15 | Open the Techniques learned section | Main card folds into a one-line summary (category, duration, types, date); text box focused | local |
| LOG-16 | Tap the summary line | Basics card reopens | local |
| LOG-17 | In a detail section tap keyboard-bar Next repeatedly | Steps through sections in order; last shows Done; Done only hides the keyboard (section stays open, scroll position kept) | local |
| LOG-18 | Press Enter in Training focus (return key "next") | Techniques section opens | local |
| LOG-19 | Write 2000+ characters with line breaks in Self-assessment | Scrolls with the text; focused line stays above the keyboard; saved verbatim | SYNCS |
| LOG-20 | Rating and mood: tap the left half then right half of star 3 | Rating 5 then 6; caption "N out of 10"; tapping again can change it | local |
| LOG-21 | Pick a mood (Okay) | Selected; preview in collapsed section reads "6/10 · Okay" style | local |
| LOG-22 | Injury or discomfort section | Header and tone use red; text saved; shows as a red card in detail | SYNCS |
| LOG-23 | Collapse a section with text | Preview shows the first non-empty line | local |
| LOG-24 | Type something, wait 2 seconds | "Draft saved" with green dot appears in the header with a trash icon | local |
| LOG-25 | Type, then close the app from recents, reopen | Home banner "1 draft saved"; Resume restores every field, including exercises | local |
| LOG-26 | Type with airplane mode on, save session, restart the app | Session is in History with "Waiting to sync"; nothing lost | local until online, then SYNCS (the badge only shows when sync is configured) |
| LOG-27 | Tap trash in Log header | "Delete this draft?" confirm; Delete removes the draft and returns; Cancel keeps it | local |
| LOG-28 | Delete draft, then wait | Draft does not reappear (autosave stopped) | local |
| LOG-29 | Save session with "+ Add another session today" | Notice "Session saved. Ready for the next one."; form resets keeping the same date; first session is in History | SYNCS |
| LOG-30 | Double-tap Save session quickly | Only one session created (button loading, idempotent id) | SYNCS |
| LOG-31 | Resume a draft whose category was removed meanwhile | Category cleared, Save disabled until chosen; no crash | local |
| LOG-32 | Open the keyboard in Coach feedback with font size 1.3x | Field stays visible above the keyboard; toolbar usable | local |
| LOG-33 | Visual: Log screen | One green filled button (Save session); "+ Add another" is quiet; sentence case; no hard-coded sizes visible as misalignment | local |
| LOG-34 | Quick path tap count: category + Save | Two taps for a saved session (category, Save session) | SYNCS |
| LOG-35 | Android back with a draft in progress | Returns; draft kept and listed in History and Home | local |

### 3.4 Exercises (EXR)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| EXR-01 | Open Exercises section, tap "Add an exercise" | Picker sheet with search, Recent (if any) and groups by muscle group | local |
| EXR-02 | Search "pull" | List narrows case-insensitively, including Assisted pull-up | local |
| EXR-03 | Pick "Back squat" (or any) | Exercise card with set table; first set present or Add set available | local |
| EXR-04 | Search a name that does not exist | "Add \"name\" as a custom exercise" with muscle group chips and an Add button | local |
| EXR-05 | Add a custom exercise, save session | Exercise appears in the picker later (under its group or Other) | SYNCS |
| EXR-06 | Add a custom exercise whose name already exists | Existing exercise is used, no duplicate | SYNCS |
| EXR-07 | Enter reps 8 and weight 60, tap "+ Add set" | New set pre-filled with 8 and 60, both editable | local |
| EXR-08 | Change kind to Added load, Bodyweight, Time, Distance in turn | Column header changes; values kept where they make sense; no crash | local |
| EXR-09 | Mark set 2 as Top set, then set 3 | Only one Top set per exercise | local |
| EXR-10 | Set the "x" count of a row to 3 | Saved as 3 sets; reopening the session folds back to one row with x3 | SYNCS |
| EXR-11 | Set count > 1 on the Top set | Top marker is cleared (a repeated row cannot be top) | local |
| EXR-12 | Enter count 999 | Capped at the maximum | local |
| EXR-13 | Add notes to an exercise, save, reopen | Notes shown in read view | SYNCS |
| EXR-14 | Remove a set and remove the whole exercise | Removed; accessibility labels "Remove set N", "Remove <name>" exist | local |
| EXR-15 | Use kg and decimal weight 52.5 | Stored and shown as 52.5 | SYNCS |
| EXR-16 | Save a session with 6 exercises | Quick to scroll; detail shows one table per exercise | SYNCS |
| EXR-17 | Reopen the picker after using an exercise | Used exercise appears under Recent | local |
| EXR-18 | Save a session with no exercises | Saves fine; exercise section collapsed preview empty | SYNCS |

### 3.5 History, search and filters (HIS)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| HIS-01 | Fresh install, open History | Empty state "Your sessions will appear here, grouped by training day." with Log a session button | local |
| HIS-02 | With sessions, open History | One card per month, quiet month label, a line per session with day number and weekday | local |
| HIS-03 | Two sessions on one day | Both listed under that day; sorted by training date descending | local |
| HIS-04 | Tap a session row | Session detail opens | local |
| HIS-05 | Type a word that is only in coach feedback | Matching session shows; list updates about 250 ms after typing stops | local |
| HIS-06 | Type two words found in different fields of one session | That session matches (every word must appear somewhere) | local |
| HIS-07 | Search "%" and "_" | Searched literally, no everything-matches | local |
| HIS-08 | Search an exercise name used in a session | Session found | local |
| HIS-09 | Search text that is only in a deleted session | No match | local |
| HIS-10 | Search with no results | "No sessions match these filters." and Clear filters button | local |
| HIS-11 | Open the Category chip, select two categories | Chip shows "Category · 2"; list shows either; "N sessions found" caption | local |
| HIS-12 | Open Date chip, pick preset "Last 7 days" | Chip shows range; list limited by training date, inclusive | local |
| HIS-13 | Date sheet: set From only, then To only, then both | Each works; From after To is handled without crash | local |
| HIS-14 | Combine search + category + date | All narrow together; "Clear all" resets everything | local |
| HIS-15 | With a draft present, start filtering | Drafts hide while a filter or search is active; reappear when cleared | local |
| HIS-16 | Delete a draft from History (trash) | Confirm "Delete this draft?"; draft removed. For an edit draft the confirm says "Discard unsaved changes?" | local |
| HIS-17 | Resume a draft from the list | Opens Log (new) or the session (edit) | local |
| HIS-18 | Legacy session row without category | Shown without category; opens fine | local |
| HIS-19 | Scroll a list of 60+ sessions | Smooth, no duplicated rows | local |
| HIS-20 | Font size 1.3x | Rows and chips wrap, no clipping; Deleted chip reachable without scrolling | local |
| HIS-21 | Visual | Single card per month with thin dividers; no big bold date headings | local |

### 3.6 Session detail, edit and delete (SES)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| SES-01 | Open a fully filled session | Title (focus or category), long date, "Recorded at HH:MM", sync badge, chips, only non-empty blocks | local |
| SES-02 | Open a session with only category | Minimal view, no empty blocks | local |
| SES-03 | Session with injury note | Red-tinted card with warning icon, note in normal text colour | local |
| SES-04 | Session with coach feedback and coach name | Feedback in full with "- Name" right aligned; with a name only: "Coach: Name" | local |
| SES-05 | New session with mood scale and rating | Stars, "N out of 10", mood label | local |
| SES-06 | Legacy session with mood text | Mood text shown verbatim; no star mood label | local |
| SES-07 | Training date and Recorded at differ | Both shown separately and correctly | local |
| SES-08 | Tap the pencil | Header becomes "Edit session" with close icon; form prefilled including exercises | local |
| SES-09 | Edit the focus, tap Save changes | Back to read view with the change; sync badge shows waiting | SYNCS |
| SES-10 | Edit then leave (back) without saving | "Continue editing" card appears on the read view; opening it restores the edit; History lists an "Unsaved changes" draft | local |
| SES-11 | Save changes on a legacy session without a category | Save disabled until a category is chosen | local |
| SES-12 | Change category to another and save | Detail and History update | SYNCS |
| SES-13 | Delete session, Cancel | Nothing happens | local |
| SES-14 | Delete session, confirm | Returns; session gone from History and Home; Deleted chip count increases | SYNCS (delete) |
| SES-15 | Open a session id that does not exist (stale deep link / deleted elsewhere) | "This session can't be found. It may have been deleted." | local |
| SES-16 | Edit offline, then go online | Badge moves from waiting to synced | SYNCS |
| SES-17 | Keyboard open in an edit with the toolbar | Next/Done bar works; fields visible above keyboard | local |

### 3.7 Recently deleted (DEL)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| DEL-01 | No deleted sessions | Deleted chip is not shown in History | local |
| DEL-02 | Delete one session, tap "Deleted · 1" | List with title, date, "Deleted today, removed in 90 days" | SYNCS (delete) |
| DEL-03 | Tap Restore | Session leaves the bin and returns to History exactly as it was (exercises, sets, notes) | SYNCS |
| DEL-04 | Delete a session whose custom category was then removed; restore it | Category returns with the session | SYNCS |
| DEL-05 | Deleted sessions in analytics and search | Not counted in Overview, brief or search | local |
| DEL-06 | Tap Empty, Cancel | Nothing removed | local |
| DEL-07 | Tap Empty, confirm, signed in and online | All removed for good; empty state "Nothing has been deleted."; chip disappears | SYNCS (delete) |
| DEL-08 | Empty while offline (signed in) | Nothing removed; red line "Couldn't reach the server, so nothing was removed..." | local |
| DEL-09 | Empty while signed out with server configured | Red line "Sign in first, so the sessions are removed from your account too." | local |
| DEL-10 | Empty in local-only mode | Removes from the phone | local |
| DEL-11 | Set a session's deletion date older than 90 days in a scratch DB, restart | Purged at app start, no crash (verify through unit tests for `daysUntilPurge`) | SYNCS (delete) |
| DEL-12 | Header "Empty" red text | Only shown when the list is not empty | local |

### 3.8 Progress > Overview (OVR)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| OVR-01 | No sessions, Progress > Overview | "Your overview will appear once you have logged a few sessions." | local |
| OVR-02 | With sessions | Range toggle (default Last 12 weeks); sessions, training days, hours | local |
| OVR-03 | Two sessions on one day | Sessions = 2, training days = 1 | local |
| OVR-04 | Switch to Last 4 weeks, All time | Numbers change; chart switches to "Hours per month" for All time | local |
| OVR-05 | Range with no sessions | "No sessions in this period. Try a longer range." | local |
| OVR-06 | Some sessions without duration | Note "Hours count the X of Y sessions that have a duration." | local |
| OVR-07 | No session has a duration | Hours shows a dash; no chart | local |
| OVR-08 | Hours per week chart | Quiet bars with hours above each; plain summary compares with the previous period | local |
| OVR-09 | Consistency grid | Column per week, Monday on top; 1 session darker green, 2+ brighter; tap a day shows it | local |
| OVR-10 | Tap the earlier-weeks arrow repeatedly, then later | Pages 12 weeks at a time; stops at current week; no sideways scroll | local |
| OVR-11 | Expand By category / By session type | Shares with counts; type note "counts under each of them" | local |
| OVR-12 | Self-rating row | Average out of 10, rated count, per-month list when more than one month; note about legacy ratings | local |
| OVR-13 | No ratings | Self-rating row not shown | local |
| OVR-14 | Exercises row, expand | List of exercises with summary; tap one | local |
| OVR-15 | Exercise detail | Personal best per kind and unit, trend, recent sets by date; "No sets logged for this exercise yet." for none | local |
| OVR-16 | Log an exercise in kg and another in lb | Never mixed in bests | SYNCS |
| OVR-17 | Delete a session, reopen Overview | Numbers drop; deleted sessions excluded | SYNCS (delete) |
| OVR-18 | Visual | Labelled as analysis ("Worked out from the sessions you logged, by training date."); no AI wording; collapsed rows by default | local |
| OVR-19 | Font size 1.3x | Stats row and chart readable, no overlap | local |

### 3.9 Progress > Goals and milestones (GOL)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| GOL-01 | No goals | Empty state "Set your first goal" with green "Create a goal" | local |
| GOL-02 | Create a goal "Test goal" | Sheet closes; goal chip selected; "No milestones yet"; "Add the first step on this path." and green Add milestone | SYNCS |
| GOL-03 | Create a goal with an empty title | Create goal disabled | local |
| GOL-04 | Add a skill milestone | Appears on the path as an unfinished node | SYNCS |
| GOL-05 | Add a measurable milestone: 3 sessions, any category, all history | Node shows progress; percent matches logged sessions | SYNCS |
| GOL-06 | Log sessions until the target is reached | Milestone completes by itself (detail says "completed automatically"); stays completed if a session is later deleted | SYNCS |
| GOL-07 | Measurable with hours metric and a category | Counts only that category's hours | SYNCS |
| GOL-08 | Measurable "From <date>" | Counts only sessions on or after that date | SYNCS |
| GOL-09 | Training days vs sessions metric | Two sessions on one day count as one training day | SYNCS |
| GOL-10 | Target field with 0, empty or text | Add milestone disabled or invalid handled; no crash | local |
| GOL-11 | Open a skill milestone, tap "Mark as complete" | Completed, shows "marked done by you" and date; goal bar updates | SYNCS |
| GOL-12 | Tap "Reopen milestone" | Back to unfinished | SYNCS |
| GOL-13 | Open a measurable milestone | No manual complete button for an unfinished measurable one; shows "Reach ..." and progress | local |
| GOL-14 | Link sessions to a milestone, Save (N) | Linked sessions listed in detail with count; open one navigates to it | SYNCS |
| GOL-15 | Finished milestone detail | Shows how long it took; pace estimate only with enough recent data | local |
| GOL-16 | Edit milestone title and target | Updates on the path; completed state kept | SYNCS |
| GOL-17 | Delete milestone, Cancel then confirm | Removed from the path after confirm | SYNCS (delete) |
| GOL-18 | Complete every milestone of a goal | Goal moves to "Completed goals" (collapsed, "Show 1"); opening it shows its path | SYNCS |
| GOL-19 | Edit goal title; delete goal (confirm) | Title changes; goal and milestones removed | SYNCS (delete) |
| GOL-20 | Several goals | Goal chips scroll horizontally; "New goal" chip last | SYNCS |
| GOL-21 | Visual | Winding map path, one green primary button per screen (Add milestone switches to secondary once milestones exist) | local |
| GOL-22 | Open Progress from the Home card | Goals section selected even when another section was open before | local |

### 3.10 Progress > Body (BOD)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| BOD-01 | No limitations | "Nothing to work around right now." and Add limitation | local |
| BOD-02 | Add limitation: area chip Shoulder, spare Chest, avoid text, since date | Card with "Since <date>", "Spare: ...", "Avoid: ..." | SYNCS |
| BOD-03 | Save with an empty area | Save disabled | local |
| BOD-04 | Type a custom area "Left shoulder" | Accepted | SYNCS |
| BOD-05 | Change the since date | Calendar sheet "Since" opens, saved | SYNCS |
| BOD-06 | Edit a limitation, "It's better: end it today" | Moves to "Past · 1" (collapsed) with an end date | SYNCS |
| BOD-07 | Open a past one, "It's back: mark as current" | Returns to current list | SYNCS |
| BOD-08 | Delete limitation (confirm) | Removed | SYNCS (delete) |
| BOD-09 | Current limitation shows in the brief | "Working around" appears in Before class | SYNCS |
| BOD-10 | Check injury history is not listed here | Only limitations are shown; session injury notes stay in History | local |

### 3.11 Coaches (CCH)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| CCH-01 | Log > Coach feedback | Coach row ("Add coach" style) above the Feedback field; keyboard opens on Feedback | local |
| CCH-02 | Open the coach sheet; type a new name | "Add <name>" option appears | local |
| CCH-03 | Add a coach, Done | Name shown; saved with the session as `coach_name` | SYNCS |
| CCH-04 | Select two coaches | Both shown comma separated | SYNCS |
| CCH-05 | Open the sheet again | Coaches sorted by most used; names already in older sessions appear | local |
| CCH-06 | Search a partial name | Filters | local |
| CCH-07 | Remove a coach (confirm "Remove ..."?) | Removed from the list; old sessions keep their text | SYNCS (delete) |
| CCH-08 | Coach name with no feedback text | Detail shows "Coach: Name" | SYNCS |
| CCH-09 | Section preview collapsed | Shows name and first line of feedback | local |

### 3.12 Plans (PLN)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| PLN-01 | Ask tab with no plans | Plans section: one sentence and a secondary "New plan" button | local |
| PLN-02 | New plan, leave the title blank, create | Plan opens in edit mode with a fallback title (date or category based) | local |
| PLN-03 | Plan sheet: choose category, duration, future day | Future dates allowed (unlike Log); saved | local |
| PLN-04 | Add blocks Warm-up, Technique via chips; "More" for others | Blocks appear; More sheet lists the remaining types and closes on pick | local |
| PLN-05 | Add a line in a block | Line added, can be ticked | local |
| PLN-06 | Add an exercise line via Exercise button | Picker opens; line carries sets, reps, load and unit | local |
| PLN-07 | Switch an exercise line to lb | Unit remembered (last used for that exercise next time) | local |
| PLN-08 | Reorder blocks and lines with arrows; remove one | Order changes; first/last arrows disabled | local |
| PLN-09 | Tap pencil/check to switch edit and view; with keyboard open tap check | Exits editing on the first tap | local |
| PLN-10 | Tick lines in view mode | Progress bar and "N of M done" update at once; survive app restart | local |
| PLN-11 | Tick nothing | No Finish training button | local |
| PLN-12 | Tick a few, Finish training | Sheet: rating, mood, category chips when missing; "Save session" green; "Edit full log" quiet | local until saved |
| PLN-13 | Save session in the sheet | Session created from ticked lines only (planned duration or none; non-exercise ticks into Techniques learned prefixed with block name); plan marked done, shows "Logged. Open the session" | SYNCS |
| PLN-14 | Choose Edit full log | Draft opens in Log, plan shows "A draft of this training is waiting" | local |
| PLN-15 | Delete that draft | Plan note disappears; plan can be finished again | local |
| PLN-16 | Plan list groups | Today, Upcoming, "Earlier, not done", Done (last 5) with dates and counts | local |
| PLN-17 | Delete plan (confirm) | Back to Ask; plan gone | local |
| PLN-18 | Open a plan that was deleted | "This plan is no longer here." | local |
| PLN-19 | Finished plan | Edit pencil hidden; read only | local |
| PLN-20 | Add a current limitation (Body), then build a plan with an exercise that loads that area | Known gap: the plan screen does not warn or filter yet (see section 5); confirm nothing crashes | local |
| PLN-21 | Confirm plans are not synced: sign in on another device or check Supabase | Plans absent from the server (local only) | local |

### 3.13 Ask tab, Ask chat and brief (ASK)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| ASK-01 | Open Ask tab | Bot icon tab; cards: Ask about your training, Plans, Before class | local |
| ASK-02 | Open the chat with no history | Intro sentence and three suggested questions as chips; footer input and Send | local |
| ASK-03 | Send is empty | Send disabled | local |
| ASK-04 | AI not deployed: send a question | Reply note such as "The AI is not set up yet." or unavailable; question kept in the chat | local |
| ASK-05 | AI deployed, signed in: tap a suggested question | "Looking through your records..." then labelled answer blocks (Recorded, Analysis, Suggestion) | local (question text leaves the phone) |
| ASK-06 | Answer with citations | "Session N" chips open that session; blocks with none show "No session cited" when expected | local |
| ASK-07 | Ask something off topic | Polite decline text (training topics only) | local |
| ASK-08 | Very long question | "That is a long one..." message | local |
| ASK-09 | Offline | "You are offline. Ask again once you are connected." and status line "Offline" | local |
| ASK-10 | Signed out | "Sign in to use the AI." | local |
| ASK-11 | Reach the daily limit | Red status line "Daily limit reached, resets at HH:MM"; plans and history still work | local |
| ASK-12 | Busy response | Countdown "AI busy, try again in N s" then "You can ask again now" | local |
| ASK-13 | Two fast taps on Send | Only one request goes out | local |
| ASK-14 | Close and reopen the chat | History kept (local `ask_messages`) | local |
| ASK-15 | Clear chat | History removed; intro shown again | local |
| ASK-16 | Check rules in answers | No claims about techniques or coach advice that are not in the records; correlations phrased as patterns | local |
| ASK-17 | Status line on first open | Empty (no claim the AI is available before an answer) | local |
| ASK-18 | Brief with no sessions | Empty state "Log a session with a category and its notes will show up here before your next class." | local |
| ASK-19 | Brief with sessions | Category chips (most recently trained first), "RECORDED" label, sections Coach feedback, To improve, Recent techniques (max 3 each, verbatim, up to 6 lines) | local |
| ASK-20 | Brief category without feedback | Empty sentence per section | local |
| ASK-21 | Tap a brief entry | Opens the source session | local |
| ASK-22 | Current limitation exists | "Working around" card at top | local |
| ASK-23 | Footer keyboard | Input stays above keyboard; chat sticks to the bottom | local |

### 3.14 Profile, sign in/out and sync (SYN)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| SYN-01 | Signed out (key set), tap Continue with Google | Browser opens; after approving, returns to the app and lands on Home (Expo Go needs `--localhost`) | local |
| SYN-02 | Cancel in the browser | Back on sign-in; no crash; error text only if one occurred | local |
| SYN-03 | Sign-in button while in progress | Shows loading, not tappable twice | local |
| SYN-04 | Open Profile signed in | Name, email, avatar (Google picture or initials), Sign out button (red, footer) | local |
| SYN-05 | Add photo | Gallery picker, square crop; avatar updates on Profile and on every tab | local |
| SYN-06 | Change photo / Remove | Updates; Remove returns to Google picture or initials | local |
| SYN-07 | Deny photo permission | Red message under the avatar | local |
| SYN-08 | Sign out with nothing unsent | Confirm "Your sessions stay on this phone..."; after confirm the sign-in screen appears | local |
| SYN-09 | Sign out with unsent sessions | Confirm counts them ("N sessions haven't synced yet...") | local |
| SYN-10 | Sign out while offline | Works (local scope) | local |
| SYN-11 | After sign out, sign in again | Previous sessions and drafts still present; outbox syncs | SYNCS |
| SYN-12 | Local-only mode, Profile | No Sign out button; name shows "Athlore" | local |
| SYN-13 | History banner signed in, all synced | "All sessions synced" and "Last synced HH:MM" with Sync now | SYNCS |
| SYN-14 | Save a session online | Briefly "Syncing", then synced; row badge clears | SYNCS |
| SYN-15 | Airplane mode, save a session | Banner "Offline · 1 session waiting to sync"; row "Waiting to sync" | local until online |
| SYN-16 | Turn airplane mode off | Auto syncs (or tap Sync now); banner returns to synced | SYNCS |
| SYN-17 | Force a failure (wrong key, or server paused) | Red banner "Couldn't sync 1 session", calm sentence, "Retry all"; no raw error or token text | SYNCS |
| SYN-18 | Failure for a goal/limitation/coach | Banner counts "N changes" | SYNCS |
| SYN-19 | Edit the same session offline on the phone and on the server (Supabase dashboard) then sync | Pull never overwrites the unsent local edit | SYNCS |
| SYN-20 | Retry the same push twice (kill app mid-sync) | No duplicate session on the server | SYNCS |
| SYN-21 | Reinstall app and sign in | Sessions, goals, limitations, coaches come back; plans and drafts do not | SYNCS |
| SYN-22 | Local-only mode History | No banner at all | local |
| SYN-23 | Metro log | `[sync]` and `[auth]` lines present; no access or refresh tokens printed | local |

### 3.15 Cross-cutting and visual (UI)

| ID | Steps | Expected | Data safety |
| --- | --- | --- | --- |
| UI-01 | Browse every screen | Dark only; background near `#14161A`; green only for primary action, selected chips, stars, progress | local |
| UI-02 | Look for more than one filled green button on a screen | None (Log: Save session; Goals: Create goal / Add milestone only when empty) | local |
| UI-03 | Look for destructive actions | Red only on delete, sync failures and injury | local |
| UI-04 | Read all labels | Sentence case, no exclamation marks, short | local |
| UI-05 | Icon-only buttons (edit, delete draft, close, arrows) | Have accessibility labels; touch target 44 px | local |
| UI-06 | System alerts | None used; confirmations use the app's dialog | local |
| UI-07 | Safe areas | Content clear of status bar and gesture bar on all screens, including sheets | local |
| UI-08 | Font size 1.3x on Log, History, Plan, Goals sheet | No clipping; text containers grow | local |
| UI-09 | Keyboard on every text field in sheets (goal, milestone, limitation, coach search, plan line) | Field scrolls above the keyboard | local |
| UI-10 | Back button on every sheet | Closes the sheet first, then the screen | local |
| UI-11 | Empty states on every screen | One quiet sentence plus at most one button; no illustrations | local |
| UI-12 | Search source code for hard-coded hex values or font sizes in `src/app` and `src/features` | None (tokens only); run `grep -rn "#[0-9A-Fa-f]\{6\}" src/app src/features` | local |
| UI-13 | Speed: tab switching and history with 67+ sessions | No visible lag | local |
| UI-14 | Long text (500+ chars) in every free text field | Wraps; no layout break in cards, brief or history search | SYNCS |
| UI-15 | Unicode / Malayalam in Latin script, emoji | Stored and shown verbatim | SYNCS |

## 4. Automated checks

| Command | What it covers |
| --- | --- |
| `npx tsc --noEmit` | TypeScript strict type-check of the whole app, including route params and Drizzle schema types. Run before any task is done. |
| `npx expo lint` | ESLint (`eslint-config-expo`, `eslint.config.js`): hooks rules, unused code, import problems. Run before any task is done. |
| `npm test` | Unit tests (vitest) for the pure logic that does not import React Native: historyFilter, stats and duration trend, criteria and milestone stats, plan to draft, sync engine against a pretend server, ask core and answer validation, purge days, dates, friendly sync errors. The script is being added by another change; if `npm test` is missing in your checkout, merge that first. |
| `npx expo-doctor` | Dependency and config health, run after SDK or package changes. |
| `npx drizzle-kit generate` | Regenerates local migrations after a schema change in `src/db/schema.ts` (not a test; check the diff). |
| `node scripts/gen-supabase-seed.mjs` | Regenerates the Supabase defaults migration after changing `src/db/defaults.ts`. |

Not covered by automation, so only by the manual cases above: all screens and navigation, keyboard behaviour, offline transitions on a device, Google sign-in, photo picking, the real Groq answers, and real Supabase round trips (goals, limitations and coaches were tested only against a local Postgres).

## 5. Gaps found while reading the code (not test failures, things to confirm)

- Profile does not contain a sync row (CLAUDE.md says it does); the only sync status UI is the banner at the top of History, shown only when signed in.
- Plans, blocks and items are local only: not synced or backed up, lost on reinstall.
- The Ask chat needs the `ask` Edge Function deployed and the Groq key set; no real call has been made yet. Until then every question returns a "not set up" or "unavailable" notice.
- Plan limitation awareness: Body limitations feed the brief but the plan screen does not use them yet (the Body section says "plans will respect it").
- Analytics assume kg although plan exercise lines and sets can be in lb (only the exercise detail screen separates units).
- Sign-in on a physical phone in Expo Go is unconfirmed; the emulator works with `--localhost`.
- `docs/roadmap.md` Phase 2 items are still unticked even though most are built.
- Several screens carry `TODO(design)` markers (Ask, Profile, Progress, Plan, Before class, Body, Ask chat) and were written without being seen on a device (plans especially).
- Photo picking needs a new EAS build for the installed APK (works in Expo Go).

## QA fixes (2026-12-11)

| ID | Do this | Expect | Syncs? |
|---|---|---|---|
| QAF-01 | With the keyboard open in a sheet (New goal, New milestone, coach "Add ..."), tap the primary button once | It acts on the first tap | local |
| QAF-02 | Run without a Supabase key | No "Waiting to sync" badges anywhere; Profile says "This phone only" | local |
| QAF-03 | Complete a goal's last milestone | One line "<goal> is complete. It's in Completed goals." for the rest of the visit | local |
| QAF-04 | Plan > Exercise line with an active knee limitation sparing Legs | Legs is listed last as "Legs · sparing for your knee"; still pickable | local |
| QAF-05 | Body card and brief, limitation since today | "Since today", "Last trained today." | local |
| QAF-06 | Before class for a category with no feedback, improve notes or techniques | Empty sections are hidden; if all empty, one line | local |
| QAF-07 | Profile signed in | Sync row: synced time or N changes waiting, with Sync now | SYNCS |
| QAF-08 | Session detail | Category, duration and types are one grey line, no chips | local |
| QAF-09 | Close the exercise picker, tap the header check at once | Done editing on the first tap | local |
