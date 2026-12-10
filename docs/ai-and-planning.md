# Ask, plans and programs: approved plan

Approved on 2026-11-29. Steps 1 (restructure without AI) and 2 (plans without AI) are done; step 3 (AI foundation) is built and waiting for the owner to deploy it (steps below); step 4 is next. Step 2 opens the Log screen with the draft rather than a separate quick-finish sheet; programs are not built yet.

## Step 3 status: AI foundation (built, not deployed)
Built: the `ask` Edge Function (`supabase/functions/ask/`), the `ai_usage` migration, the client and tool loop (`src/features/ask/`), the local `ask_messages` table and the chat screen `src/app/ask-chat.tsx`. The Ask tab does not link to it yet: add an entry point to `/ask-chat`. Action cards are step 4.

Groq facts used:
- API: OpenAI-compatible, `https://api.groq.com/openai/v1/chat/completions`. Models `openai/gpt-oss-120b`, fallback `openai/gpt-oss-20b`; both support tool calling and JSON mode.
- Structured outputs cannot be combined with tool use or streaming, so the tool loop runs first and the final answer is a separate JSON-mode call (skipped when the model already answered in the right format).
- Services Agreement section 4.2 forbids training on inputs and outputs. Zero Data Retention is enabled by the owner.
- Free limits: 30 req/min, 1,000 req/day, 8,000 tokens/min, 200,000 tokens/day per organisation.
- `note` is a fourth block label, used only for short declines and clarifications that claim nothing about the records.

Deploy steps (owner):
1. `npx supabase login`, then `npx supabase link --project-ref <ref>` (the ref is in the Supabase dashboard URL).
2. Run `supabase/migrations/20261210000100_ai_usage.sql` in the SQL editor.
3. `npx supabase secrets set GROQ_API_KEY=<paste key here>` (never paste it in chat or a file).
4. `npx supabase functions deploy ask` (JWT verification stays on, the default).
5. Rebuild the app (a normal EAS build; no new native code) and open `/ask-chat`.
Not verified without the key and a deploy: the real Groq responses (429 body wording, `retry-after` header), the Deno type-check (Deno was not installed), and the Supabase wiring in `index.ts`.

## Context
Progress today shows goals with a winding milestone map. Insights shows statistics only, with no AI. Both screens are marked `// TODO(design)`.

The goal is to make Athlore useful between sessions:
- ask about past training, answered from recorded data;
- get smart session and week plans that respect injuries;
- tick plans off;
- turn a finished plan into a log entry with almost no typing.

This is roadmap Phases 5 and 6. The fixed rules:
- AI is a separate layer, and the app works without it.
- Everything is labelled **recorded**, **analysis** or **suggestion**.
- Nothing is claimed unless it is in the records.
- Planning supports the athlete and doesn't replace coaches.

**Guiding principle: minimal effort for the athlete.** If logging is tiring, people stop. Every feature should remove typing and taps: pre-fill from what is already known, offer one-tap choices, and put AI output in drafts to confirm, never forms to retype. **Typing always remains possible:** every pre-filled or one-tap field can be edited or written by hand, for athletes who want to write in detail.

**Decided:**
- AI is free only, through **Groq**, and any relevant field may be sent.
- Tabs can be restructured. The AI tab is called **Ask**.
- New data is stored on the phone first, with sync later.

---

## Step 0: Record the principle
- **CLAUDE.md:** add a "Minimal-effort principle" section under Design rules:
  > Athlore only works if logging stays effortless. When designing or brainstorming any feature, minimise the athlete's typing and taps: pre-fill from existing data, one-tap defaults, AI output lands as an editable draft to confirm, never a blank form. Count the taps for the main path and say how a design reduces them. The quick path never replaces the detailed one: every field stays editable and free typing is always available for athletes who want to write more.
- **docs/vision.md:** add the same idea as a product principle.

The user asked for CLAUDE.md or a skill. CLAUDE.md is always loaded, so it applies to every brainstorm. A skill is only loaded when it triggers.

---

## Layout
- **Home:** greeting, then
  - **Today's plan** (checklist progress, and Finish when done);
  - draft banner;
  - this week;
  - next milestone;
  - last session.
- **History:** unchanged.
- **Log:** unchanged, but it can open pre-filled from a plan or a draft.
- **Progress:** a segmented control with three sections.
  - **Overview:** today's Insights stats, plus a calendar heatmap and a duration trend.
  - **Goals:** today's goals and milestone path.
  - **Body:** active limitations and rehab plans only. Kept minimal (no injury history list) and to be rethought.
- **Ask** (replaces Insights):
  - the chat at the top;
  - **Plans** (today, upcoming and done);
  - the weekly review card;
  - an AI status line, such as "AI available", "Daily limit reached, resets 05:30" or "Offline".

---

## Ask: the chat
- **Grounded answers:** the model fetches data through tools and answers with labelled blocks (Recorded, Analysis or Suggestion). Every Recorded claim cites sessions, and a tap opens the session.
- **Suggested chips:** "What did I learn in grappling last month?", "What does coach X keep telling me?", "Plan my next session", "Plan my week".
- **Scope:**
  - Allowed topics: the athlete's training, MMA and martial arts, fitness, strength and conditioning, recovery, sleep, general nutrition for training, the mental side of sport, and the app itself.
  - Anything else gets a short, friendly decline with a suggestion to ask about training instead. There is no lecture, and the request uses no tools and few tokens.
  - Enforcement is the system prompt, plus a check in the Edge Function that refuses very long or obviously unrelated requests before calling the model. That also protects the free quota.
  - Health questions get general information only, with no diagnosis. Red flags, such as sharp pain, numbness, swelling or a head injury, get "see a doctor or physio".
- **Actions need approval:** the chat can propose changes, which appear as action cards with **Approve**, **Edit** and **Dismiss**:
  - create or update a plan;
  - add a goal with milestones;
  - add a milestone to a goal;
  - add, update or clear a limitation;
  - start a rehab plan.

  Nothing is written until the athlete approves. Approved changes show as a short line in the chat, such as "Added goal: Blue belt by June", with a link.

## One flexible plan model
Every kind of plan uses the same structure, so it can be one thing or a mix:
- strength and conditioning;
- rehab;
- technique and drill practice;
- mobility;
- a week of training;
- a **personal pursuit** such as "first strict pull-up" or "10 pull-ups".

Plans have four levels:

| Level | What it is | Examples |
|---|---|---|
| **Program** (optional) | A multi-day or multi-week container with an optional target and stages | "Pull-up journey", "Left shoulder rehab", "Week of 1 Dec" |
| **Plan** | One session on one day: what is ticked off and turned into a log | "Tuesday: pull strength + guard drills" |
| **Block** | A typed section of a plan | warm-up, strength, technique, drill, conditioning, mobility, rehab, sparring, cool-down, note |
| **Item** | One thing to do, with a typed target | an exercise (sets × reps × load, time or distance), a technique or drill (rounds × minutes, reps per side), or a note |

- **Mixing:** one plan can mix blocks, for example a warm-up, the current rehab stage, guard drills and pull-up progressions. Blocks can come from different programs, so the athlete has one checklist per day.
- **Programs and progression:** a program has stages, and each stage has a rule for moving on:
  - **Rehab:** the pain gate (pain 2/10 or less during the session and the next day).
  - **Pursuit:** passing a test, such as "3 × 5 negatives with control" before moving to band-assisted reps.
  - **Others:** a number of completed sessions, or by hand.

  A rehab plan, a week plan and a pull-up journey are all programs with different rules.
- **Goals:** a program can link to a goal. For example, the pursuit "10 pull-ups" can feed a skill milestone, and passing the final test offers to mark that milestone complete.
- **Who makes plans:** any plan or program can be made by AI, by hand or from a physio. A physio plan is locked against AI changes.

## Plans and chat together
- A plan is an app object, not a chat message. The chat only proposes and changes plans.
- From the chat, a proposed plan shows as a card with **Save**, **Change** or **Dismiss**. Saving puts it in Plans and, if it's for today, on Home.
- From a plan, **Ask to change** opens the chat about that plan, for example "swap sparring for drilling, my shoulder hurts". The AI returns the changed plan with the differences marked, and the athlete approves them.
- Manual editing is always available: tap an item to edit it, add or delete items, reorder them, and change the date or duration.
- **Week plan inputs:** a quick form with one-tap chips for:
  - days available;
  - session length;
  - focus or "you decide";
  - classes already booked, such as "Tue and Thu grappling class".

  Free text is optional. The athlete can refine it in the chat, such as "move legs to Friday" or "make Wednesday easier", and the plan updates after approval.

## Smart planner
The planner builds a **planning brief** on the phone with plain code, then asks the model to plan from it. The brief is the same whether or not the athlete typed anything, so open requests are as informed as directed ones. The athlete sees it as "What I considered".

**1. Planning brief** (`src/features/plans/brief.ts`):

| Signal | Source | Used for |
|---|---|---|
| Active limitations and program stages | `limitations`, `programs` (rehab and pursuit stages) | Hard rules: movements and muscle groups to avoid, and the allowed rehab load |
| Recent injury mentions | `injuryNotes` from the last ~21 days, verbatim | Asked about first, not assumed |
| Recent load | the last 7 to 14 days per category, session type and exercise `muscleGroup`, plus total hours | Rest a muscle group trained within ~48 hours; keep the week balanced |
| Fatigue | recent ratings, `moodScale` and days in a row trained | Lighter plan or recovery |
| Improvement points | recent `toImprove` and `selfAssessment` | What to work on |
| Coach feedback | recent `coachFeedback`, with coach and date | What to work on, cited |
| Not trained lately | days since each category and technique | What to revisit |
| Goals | each goal's next milestone | Steer toward the target |
| Exercise history | last top sets per exercise | Realistic loads and progressive overload, such as "60 kg × 5 last time, try 62.5 kg × 5" |

The brief stays compact (about 3k tokens or less). The model fetches full sessions only when needed, which keeps requests inside Groq's free per-minute limits.

**2. Check before planning:**
- A recently mentioned injury that isn't saved as a limitation gets one tap-to-answer question: "You noted knee discomfort on 20 Nov. Still an issue?" The answers are:
  - **Yes**: save it as a limitation and offer a rehab plan;
  - **Mild**: plan around it;
  - **Gone**.
- A request that conflicts with the data gets a warning, then the athlete chooses. For example, "legs tomorrow" after heavy legs yesterday.

**3. Decide focus:**
- **Directed** ("legs tomorrow"): the request sets the focus. The brief shapes volume, exercise choice, load and safe substitutes.
- **Open** (no input): the model ranks two or three candidate focuses and gives a reason for each, then picks one. The athlete can tap another candidate to re-plan.

**4. Generate and validate:**
- The model returns the plan JSON. Each item has its reason and the session ids it relied on.
- The app then checks the plan:
  - every exercise is in the exercise list;
  - nothing loads an excluded muscle group;
  - the total time fits;
  - cited sessions exist.
- A failed check triggers one retry, then the plan shows with a warning.

**5. Explain:** "Why this plan" lists the signals used, with labels and taps to open the cited sessions. Injury swaps are named, such as "Swapped overhead press for landmine press (left shoulder)".

**Week plans** use the same brief. They spread focuses across days, keep hard days apart, fit around booked classes and leave at least one rest day.

## Rehab and progression plans
- **Starting one:** the athlete starts a rehab plan from the injury check-in or the Body section.
- **What it is:** a multi-week, staged return-to-training plan for one limitation. For example:
  - mobility and isometrics;
  - light loading;
  - progressive loading;
  - sport-specific work;
  - full return.
- **How it advances:** each stage has exercises with gradually increasing load or volume. Moving on is **pain-gated**: a 0 to 10 pain rating, asked as one tap when a rehab session is finished. The plan moves to the next stage only if pain stays at 2 or below during the session and the next day. Otherwise it repeats or steps back.
- **During rehab:** the planner automatically adds the current stage's exercises to normal session plans as a short block.
- **A physio's plan:** if a physio gave one, the athlete can enter it manually as a rehab plan. It's labelled "From physio" and the AI doesn't change it.
- **Safety:** every rehab plan shows: "General return-to-training guidance, not a diagnosis. If pain is sharp, worsening, or you have numbness or swelling, stop and see a physio or doctor."

The same progression logic (progressive overload from exercise history) applies to strength blocks in normal plans.

## Plan to log: tick off, then confirm
- Ticking items during training saves each tick at once, so it survives app restarts.
- **Finish training** on the plan, or on the Home card, creates a **draft session** pre-filled with:
  - the training date (today) and the plan's category;
  - a focus taken from the plan title;
  - session types, inferred from the checked blocks (drilling, sparring and so on);
  - duration: the planned time, or the time from first to last tick if shorter;
  - exercises and sets from the **checked** items only, with planned loads the athlete can adjust;
  - techniques from the **checked** technique items.
- A **quick-finish sheet** then asks for rating and mood (one tap each), plus optional injury, coach feedback and proud-of fields. Voice input comes later. **Save** submits it.
- **It stays a draft until confirmed**, never submitted automatically. That keeps "recorded" true: unchecked items are left out, and the athlete confirms what happened. If they close the app, the draft is on Home as usual.
- The plan is marked done and linked to the session (`loggedSessionId`).

Best case: tick during class, tap Finish, choose stars and mood, tap Save. That is about 4 taps after training.

## AI availability
- The Edge Function returns a typed status:
  - `ok`
  - `offline`
  - `not_signed_in`
  - `daily_limit` (with a reset time from Groq's rate-limit headers)
  - `busy` (per-minute limit; retry in N seconds)
  - `provider_down`
  - `blocked_off_topic`
- The Ask tab status line and each AI button reflect it:
  - "Daily AI limit reached, resets at 05:30";
  - "AI busy, try again in 20 s";
  - "AI is offline right now".
- When the limit is low, the app also says how much is left today.
- Plans, checklists, Finish training, Progress and the before-class brief keep working without AI. Manual plan editing does too.

## Accounts: one Groq account for now
- **For now:** the user creates a new Groq account just for Athlore (setup steps below). Its API key is stored as a Supabase secret and used only inside the Edge Function. With one athlete, the free allowance is enough.
- **Identity:** the existing Google sign-in identifies the athlete. The function checks it and keeps a per-user daily count, so the same code works when there are more users.
- **Scaling later** (not built now): a shared free key won't cover many users. The options are:
  - a paid key with per-user limits;
  - "bring your own key", where each athlete links their own Groq (or other provider) key in Settings and the function uses it.

  The Edge Function will read the key from one place, so adding either later doesn't change the app.
- **Personal AI subscriptions:** ChatGPT, Claude and Gemini consumer subscriptions can't currently be used by other apps through a login. I can't say if or when that will change, so the plan doesn't depend on it.
- **Name check:** the provider is **Groq** (groq.com, with a q). xAI's chatbot is **Grok** (with a k), a different company with different terms.

## Usage budget for one athlete
**Groq free limits** for `openai/gpt-oss-120b`, as reported for late November 2026 by third-party sources:
- 30 requests per minute;
- 1,000 requests per day;
- **8,000 tokens per minute**;
- **200,000 tokens per day**.

The same limits are reported for `gpt-oss-20b`. Llama models reportedly left the free tier. These must be checked on the console's Limits page at setup, along with whether limits are per model or shared.

**Estimated cost per action** (input plus output):

| Action | Model calls | Tokens (approx.) |
|---|---|---|
| Ask a question | 2 (question, then one tool lookup) | 6k to 9k |
| Off-topic decline | 0 to 1 | under 1k |
| Session plan (brief included up front) | 1 to 2, plus one retry if validation fails | 8k to 14k |
| "Ask to change" a plan | 1 | 4k to 6k |
| Week plan | 2 | 12k to 18k |
| Weekly review | 1 to 2 | 6k to 10k |

**What a day allows:** 200k tokens covers about 20 to 30 questions, or about 15 session plans. A heavy day of 10 questions, 3 plans, 2 changes and a weekly review is about 140k. That's comfortably inside the limit for one person, and requests per day are not a constraint.

**The real constraint is 8,000 tokens per minute.** One question can approach it, so the design keeps each call small:
- a short system prompt and compact tool definitions (about 1.5k together);
- tool results capped at about 1.5k: excerpts, not whole sessions;
- the planning brief capped at about 3k;
- output capped per action, for example 800 tokens for answers and 1.5k for plans.

If Groq returns 429, the function waits for its `retry-after` and retries once. If it's still busy, the app shows "AI busy, try again in N s".

**Tracking:**
- The function records tokens used per day from each response's `usage` field, in `ai_usage`.
- The Ask tab shows today's use, such as "62k of 200k used today".
- At 90% it warns. At the limit it shows "Daily AI limit reached, resets at 05:30" (midnight UTC is 05:30 in India).
- The per-user cap equals the full daily limit while there is one user.

**Fallback:** if the 120b model's limit is reached and limits are per model, switch to `gpt-oss-20b` for the rest of the day. It is smaller, so answers may be weaker, and the app labels it "Using lighter model".

If the free allowance proves tight in practice, Groq's Developer tier (adding a card, pay per use) raises limits about tenfold. That needs the user's decision and is not part of this plan.

## Setup the user does (before step 3)
1. **Create the account:** go to https://console.groq.com, sign up for a new account for Athlore, and verify the email.
2. **Data settings:** in **Settings → Data Controls**, turn on **Zero Data Retention** if it's offered. Keep a screenshot of the training and retention terms shown.
3. **Create a key:** go to **API Keys → Create API Key** and name it `athlore-edge`. Copy it. **Don't paste it into this chat** or any file in the project.
4. **Install and link the Supabase CLI** in the project folder:
   ```bash
   npx supabase login
   npx supabase link --project-ref gopygrjvfztjhuxuvcyj
   ```
5. **Store the key** as a secret (this keeps it off the phone and out of git):
   ```bash
   npx supabase secrets set GROQ_API_KEY=<paste key here>
   ```
6. **Tell me when it's done.** I'll then check Groq's terms page with you, pick the model and deploy the function.

## Before-class brief and weekly review
- **Before-class brief (no AI):** pick a category to see the last coach feedback, open "to improve" items, techniques last trained, and any limitations. All of it is recorded data. It is reachable from Home and Ask.
- **Weekly review (AI):** generated once per week when Ask is opened. It covers what went well, recurring issues and one suggestion, all cited. It is stored in `weekly_reviews`.

## Later ideas (not in this version)
- **Voice logging:** speak after class and AI fills the form as a draft. Groq offers free Whisper speech-to-text, so this suits the minimal-effort principle and should come first after this plan.
- **Repeat last session and smart defaults:** the Log form pre-fills from the usual class on this weekday.
- **A post-class reminder notification** at the usual class end time.
- **Technique library, personal records and recurring themes.**
- **Sync** for goals, plans, limitations and rehab plans. Until then these are not backed up, and the docs say so.

---

## Architecture
- **Edge Function** `supabase/functions/ask/index.ts`:
  - checks the Supabase sign-in;
  - applies the per-user daily limit (a small `ai_usage` table in Supabase with user and day);
  - runs the scope pre-check;
  - calls Groq through the OpenAI-compatible API;
  - maps errors to the typed statuses;
  - logs no training text.
- **Groq checks before first use:**
  - confirm its terms say API data isn't used for training;
  - turn on Zero Data Retention;
  - choose a free model with tool calling.

  If the terms fail, stop and ask. Cloudflare Workers AI is the fallback, a config change.
- **Tools run on the phone** against SQLite, so they include unsynced sessions and local goals.
  - Read tools:
    - `search_sessions`, reusing `buildHistoryWhere` in `src/features/sessions/historyFilter.ts`;
    - `get_sessions`;
    - `get_stats`, reusing `computeStats` in `src/features/analytics/stats.ts`;
    - `get_exercise_history`;
    - `get_goals`, reusing `src/features/goals/queries.ts`;
    - `get_limitations`;
    - `list_exercises`.
  - Proposal tools (these only create action cards): `propose_plan`, `propose_plan_change`, `propose_goal`, `propose_milestone`, `propose_limitation`, `propose_rehab_plan`.
  - Approved actions call the existing repositories (`src/features/goals/repo.ts`) or new ones.
- **Local tables** (one new Drizzle migration):
  - `limitations`: `area`, `muscleGroups` json, `avoid`, `note`, `since`, `until?`, `active`.
  - `programs`: `title`, `kind` (`week|rehab|pursuit|sc|technique|custom`), `target?`, `goalId?`, `milestoneId?`, `limitationId?`, `source` (`ai|manual|physio`), `startedAt`, `endedAt?`, `currentStage`.
  - `program_stages`: `programId`, `position`, `title`, `advanceRule` json (`pain_gate`, `test`, `sessions_completed` or `manual`), `template` json (blocks to add to day plans).
  - `plans`: `title`, `plannedDate`, `categoryId?`, `durationMinutes?`, `programId?`, `source`, `doneAt?`, `loggedSessionId?`.
  - `plan_blocks`: `planId`, `position`, `type`, `title`, `programId?` (where the block came from).
  - `plan_items`: `blockId`, `position`, `itemType` (`exercise|technique|drill|note|test`), `text`, `exerciseId?`, `target` json, `reason?`, `sessionIds` json, `checkedAt?`, `result` json (for test items, such as reps achieved).
  - `pain_checks`, `ask_messages` and `weekly_reviews`.
- **Plan to draft:** `planToDraft(plan)` in `src/features/plans/` builds the same draft shape that `src/features/sessions/formState.ts` and `useDraftAutosave.ts` use, so the Log screen and draft recovery work unchanged.

## Build order
1. **Step 0 and restructure (no AI):**
   - write the principle into CLAUDE.md and vision.md;
   - Progress sections (Overview, Goals, Body with limitations);
   - the before-class brief;
   - Insights becomes Ask, with plans and a status line.
2. **Plans without AI:**
   - manual plans and the checklist;
   - Finish training, then draft, then the quick-finish sheet;
   - the Home "Today's plan" card.
3. **AI foundation:**
   - Groq checks;
   - the Edge Function and usage limits;
   - the tool loop;
   - the chat with labels, citations, scope and statuses.
4. **Smart planner:**
   - the brief and its tests;
   - the injury check-in and conflict warnings;
   - directed and open plans, validation, and "Why this plan";
   - "Ask to change";
   - action cards for goals and milestones.
5. **Programs:** week plans, rehab (pain gate) and personal pursuits (test-gated stages linked to goals), with program blocks merged into day plans.
6. **Weekly review.** Then the later ideas, starting with voice logging.

## Files touched (representative)
- `src/app/(tabs)/progress.tsx`; `insights.tsx` is renamed to `ask.tsx`, with the label updated in `src/app/(tabs)/_layout.tsx` and `src/components/TabBar.tsx`.
- `src/app/(tabs)/index.tsx` (Today's plan card) and a new `src/app/plan/[id].tsx`.
- New feature folders: `src/features/ask/`, `src/features/plans/` and `src/features/body/`.
- `src/db/schema.ts` plus a migration.
- `supabase/functions/ask/index.ts` plus an `ai_usage` migration.
- Docs: CLAUDE.md, vision.md, roadmap.md, and architecture.md's "AI layer".

## Verification
- `npx tsc --noEmit` and `npx expo lint` after each step.
- Unit tests, on fixture data rather than real entries, for:
  - the brief (load, recency, fatigue);
  - plan validation;
  - `planToDraft`, which includes only checked items;
  - pain-gate stage changes.
- Emulator checks (`npx expo start --localhost`):
  1. Ask about a known session: the answer cites it.
  2. An off-topic question, such as a recipe for cake: short decline.
  3. Shoulder limitation, then "plan push day": no shoulder-loading exercises, swaps named.
  4. "Legs tomorrow" after heavy legs: a warning, then a lighter plan.
  5. An open "Plan my next session": the focus traces to cited improvement points.
  6. A recent knee note: check-in, then "Yes", then a rehab plan offered.
  7. Chat proposes a goal: nothing is saved until Approve.
  8. Tick 3 of 5 items, then Finish: the draft has only those 3, and rating plus Save logs it.
  9. Simulate `daily_limit`: the status line shows the reset time, and plans still work.
  10. Airplane mode: Ask shows "Offline", and the checklist and Finish still work.
- The Edge Function refuses requests without a sign-in and applies the per-user limit.
