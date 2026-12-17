# FiqhGPT — setup, keys and training guide

This is the complete operating manual for the app: what to configure, where each
key goes, how the answers are produced, and how to "train" it by adding kithabs.

---

## 1. What the app is made of

| Part | What it does |
| --- | --- |
| Chat screen (`/`) | Fatwa / Faraid / Zakat modes, school selector, temporary or saved chats |
| Auth screen (`/auth`) | Email + password sign-up with email verification, Google sign-in |
| Library (`/library`) | Public list of the reference books currently indexed |
| Admin (`/admin`) | Upload kithabs, index them, edit zakat rates, add administrators |
| Backend (Supabase) | Postgres + auth + row-level security + `pgvector` search |
| File storage (Cloudinary) | Keeps the original uploaded PDF/EPUB/DOCX/TXT of every kithab |
| AI | OpenRouter and/or Google Gemini (up to 5 keys with automatic failover) for answers, embeddings, OCR, vision, and voice dictation |

Nothing about the answers is hardcoded: every reply is generated from the
passages of the books you upload, plus the deterministic Faraid and Zakat
calculators.

---

## 2. The backend (database + auth)

The backend is Supabase (Postgres + Auth + Edge Functions + Row-Level Security). It contains:

- `profiles` — one row per user, filled automatically on sign-up
- `user_roles` + `has_role()` — roles are stored in their own table (never on the
  profile), so admin rights cannot be escalated from the browser
- `admin_emails` — the list of addresses that become admin on sign-in
- `conversations`, `messages` — saved chats, readable only by their owner
- `books`, `book_passages` — the kithabs and their searchable passages
- `zakat_settings` — nisab and rate values used by the calculator
- `usage_events` — a light log of what was asked, for the admin screen

Row-level security is on for every table, so a signed-in user can only ever see
their own chats, and only admins can write to the library.

### Email verification

Email sign-up requires 6-digit OTP verification. A new user receives a 6-digit
verification code sent from `shafiefiqhiuac@gmail.com` via the `signup-otp`
Supabase Edge Function (configured with Gmail SMTP in `public.app_settings`)
and enters the code on `/auth` to confirm their email and sign in.

### 2a. The database script (`supabase/schema.sql`) — run it on any backend

`supabase/schema.sql` is the **one file that builds the whole database**. Open the
SQL editor of your backend, paste the file, press run. That is the entire setup.

It is written to be **re-runnable**: run it once, twice or ten times, on an empty
project or on a project that already has half of it — it never errors and never
destroys data. That is what "migratable" means here, and it is achieved like this:

| Object | How it is made safe |
| --- | --- |
| Extensions (`vector`, `pg_trgm`) | Created only if absent. Hosted backends already have them and often refuse a second `CREATE EXTENSION`, so the check comes first. |
| The `extensions` schema | Created only if absent — asking for it again is what caused the old *permission denied for database postgres* error. |
| The `app_role` list | Created inside a check, because `CREATE TYPE` has no `IF NOT EXISTS`. |
| Tables | `CREATE TABLE IF NOT EXISTS` — existing tables and their rows are left exactly as they are. |
| Indexes | `CREATE INDEX IF NOT EXISTS`. |
| Functions | `CREATE OR REPLACE FUNCTION` — always ends on the current version. |
| Triggers | Dropped by name if present, then created, because `CREATE TRIGGER` has no `IF NOT EXISTS`. Dropping a trigger touches no data. |
| The sign-up trigger on `auth.users` | Same, but wrapped so that a role which is not allowed to change auth tables prints a notice instead of stopping the run. |
| Access rules (policies) | Each one is dropped by name and recreated, so re-running refreshes them rather than failing with *policy already exists*. |
| `GRANT`s | Repeating a grant is harmless, so they simply run again. |
| Live-update feed | A loop adds each table to `supabase_realtime` **only if it is not already listed** — a plain `ALTER PUBLICATION … ADD TABLE` fails the second time. |
| Starting zakat rows | `ON CONFLICT (key) DO NOTHING`, so your edited gold and silver prices are never overwritten. |

The file is ordered deliberately, and the order matters:

1. **Extensions** — `vector` for meaning-based search over Arabic passages,
   `pg_trgm` for word search.
2. **The `app_role` list** (`admin`, `user`).
3. **Helper functions** — `has_role()`, `touch_updated_at()`, `normalize_arabic()`.
   They come **before** the access rules, because a rule that calls a function
   which does not exist yet fails immediately.
4. **Tables** — the eleven tables listed above.
5. **Indexes**, then **triggers**, including the one that gives every new sign-up
   a profile and the `user` role (and `admin` when the address is in `admin_emails`).
6. **Permissions (`GRANT`)** — required *in addition to* the access rules. Without
   a grant the app cannot reach the table even when the rule allows it; that is the
   usual cause of a sudden "permission denied for table …".
7. **Access rules (RLS)** — on for every table: a person sees only their own chats;
   the kithab list and zakat rates are readable by everyone; only an admin can add,
   index or remove a kithab, change a rate, or manage council questions; the
   questions log is admin-only. `app_settings` (your saved API key) deliberately
   has **no** rule at all, so only the server can read it.
8. **`match_book_passages()`** — the hybrid Arabic search, filtered by school and topic.
9. **The live-update feed** and finally the **starting zakat values**.

Errors you may have seen before, and why they are gone:

| Message | Cause | Now |
| --- | --- | --- |
| `permission denied for database postgres` | `CREATE SCHEMA extensions` on a hosted backend | skipped when the schema exists |
| `extension "vector" already exists` | re-running the extension line | skipped when installed |
| `type "app_role" already exists` | `CREATE TYPE` cannot be repeated | guarded by a check |
| `relation "…" already exists` | plain `CREATE TABLE` | `IF NOT EXISTS` |
| `policy "…" already exists` | plain `CREATE POLICY` | dropped first, then recreated |
| `trigger "…" already exists` | plain `CREATE TRIGGER` | dropped first, then recreated |
| `relation "…" is already member of publication` | `ALTER PUBLICATION … ADD TABLE` twice | added only when missing |
| `function public.has_role(uuid, app_role) does not exist` | a rule created before its function | functions now come first |
| `duplicate key value violates unique constraint "zakat_settings_pkey"` | re-inserting the starting rows | `ON CONFLICT DO NOTHING` |

Making yourself the administrator is the commented block at the very bottom of the
file: put your address in, run those two statements, sign out and sign in again.

Changing the database later: ask for the change in chat. A new migration file is
written under `drizzle/migrations/` and applied to the backend (one backend serves
both the preview and the published app), and `supabase/schema.sql` is updated so it
stays a complete picture. Never edit a migration that has already run — a
correction is always a new file. The TypeScript types in
`src/integrations/supabase/types.ts` are regenerated automatically; do not edit them.

Also useful:

- Deleting data or dropping a column asks for an explicit yes before it runs.
- Seed rows belong in the script, not in application code.
- If a query fails with a permission error, the fix is a missing `GRANT`.

### 2b. Live updates (no refresh needed)

The backend streams changes to the open page, so screens update by themselves:

- the chat list in the sidebar, when a chat is created, renamed or deleted
- an open saved chat, when a new message is stored (also from another device)
- the admin library, while a kithab is being indexed — status and progress move
  on their own
- the library figures, zakat rates and recent questions on the admin screen

This works because those tables are part of the live-update feed (added by a
migration with `ALTER PUBLICATION supabase_realtime ADD TABLE …` and
`REPLICA IDENTITY FULL`) and each screen subscribes through the small
`useRealtime` helper in `src/hooks/useRealtime.ts`. The subscription is created
when a screen opens and closed when it leaves, so nothing piles up. Access rules
still apply to the stream: you only ever receive rows you are allowed to read.
If you add a new table later and want it live, it must be added to the feed in
its migration.

---


## 3. Keys — what to add and where

All keys live in the project's **secret store** (Project Settings → Secrets, or
just ask in chat and a secure form opens). They are only ever read by
server-side code — never shipped to the browser, never written into a file.

| Secret name | Where to get it | Used for |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | OpenRouter (`openrouter.ai/keys`) | Primary AI provider (chat, embeddings, OCR, vision, voice dictation) |
| `GEMINI_API_KEY` | Google AI Studio (`aistudio.google.com/apikey`) | Optional Gemini key / fallback |
| `OPENROUTER_CHAT_MODEL` / `GEMINI_CHAT_MODEL` | optional | Overrides the default model (`google/gemini-3.8-flash` / `gemini-2.5-flash`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard → Project Settings → API Keys | Server-side admin operations (`app_settings`, usage logs, account setup) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary dashboard → Product Environment | Archiving uploaded book files |
| `CLOUDINARY_API_KEY` | Cloudinary dashboard → API Keys | Signing uploads |
| `CLOUDINARY_API_SECRET` | Cloudinary dashboard → API Keys (reveal) | Signing uploads |

Notes:

- **No browser-restricted keys.** All AI and Cloudinary calls run on the server, so keys must not have HTTP-referrer restrictions.
- **5-key failover pool.** In **Admin & library → API keys**, you can save up to 5 OpenRouter and/or Google Gemini keys in priority order; if one hits a limit or fails, the server automatically fails over to the next key.
- **Cloudinary is optional.** Without it, books are still read, chunked and indexed — only the original file is not archived, and the admin screen says so.

### Making yourself the administrator

1. Sign up on `/auth` with the email you want to be the admin, and confirm it.
2. Tell me the address (or add it to `admin_emails`) — the first address has to
   be granted once from the backend; after that you can add any further
   administrators yourself on **Admin → Administrators**.
3. Reload; the sidebar then shows **Admin & library**.

---

## 4. Which file format to use for the kithabs

Accepted: **PDF**, **EPUB**, **DOCX**, **TXT** / **MD**, up to 25 MB per file.

Ranked by quality of the result:

1. **Plain text (`.txt`, UTF-8)** — best. No extraction loss, Arabic diacritics
   preserved, chapter headings kept exactly where you put them.
2. **DOCX** — very good; use real headings for chapters.
3. **Text-layer PDF** (typeset, selectable text) — good.
4. **Scanned PDF (images)** — *not usable*. There is no OCR in the app; run the
   scan through an Arabic OCR tool first (e.g. Tesseract with `ara`, or Google
   Document AI) and upload the resulting text.

Recommended text layout for the best citations:

```
# كتاب الطهارة
## باب المياه
[ص 12]
نص المسألة ...

## باب الوضوء
[ص 18]
نص المسألة ...
```

- Lines starting with `#` / `##` are treated as the chapter of the passages
  below them, and the chapter name is shown in the citation.
- `[ص 12]` or `[p. 12]` markers are picked up as the page label.
- Split very large works into one file per volume; each file becomes its own
  entry in the library.

Keep the Arabic as the original — do **not** translate before uploading. The
answers quote the Arabic and explain it in English.

---

## 5. Training the chatbot (adding kithabs)

"Training" here means building the reference index — the model itself is not
fine-tuned, which is what you want for fiqh, because every claim stays traceable
to a book.

1. Open **Admin & library → Add a kithab**.
2. Choose the file, give it a title (English and Arabic), the author, the
   **school** (Shafi'i, Hanafi, Maliki, Hanbali — or *General* for something
   school-neutral such as a Qur'an or hadith collection) and the **topic**
   (general, fatwa, faraid or zakat).
3. Press **Add kithab**. The text is extracted and cut into passages, and the
   original file goes to Cloudinary.
4. Go to the **Library** tab and press **Index now**. Each passage is embedded
   with Gemini; keep the page open while the progress bar runs. Large books can
   take several minutes — it is safe to press **Index now** again later to
   continue where it stopped.
5. Status `ready` means the book is live and can be quoted.

**Rebuild** clears a book's index (use it after changing the embedding model);
the trash icon deletes the book, its passages and its archived file.

### How much to upload

- One good matn plus its sharh per school already gives solid answers.
- For *General* fatwa mode, aim to have at least one book per school, otherwise
  the comparison will honestly report which schools it has no text for.
- Add a dedicated faraid book and a zakat book if you want detailed reasoning in
  those two modes; the arithmetic itself does not depend on them.

---

## 6. How an answer is produced

1. The question is normalised (Arabic alif/ya/hamza forms and diacritics are
   folded) and embedded.
2. Passages are retrieved with a hybrid search — vector similarity plus keyword
   matching — filtered by the selected school and topic.
3. In **General** fatwa mode the retrieval runs once per school, and the prompt
   asks for each school's position, where they agree, where they differ, and the
   stronger view with the reason.
4. In **Faraid** and **Zakat** the deterministic calculators run first (exact
   fractions, 'awl, radd, blocking rules; nisab, gold/silver, zakat al-fitr and
   kaffara), and their result is handed to the model as ground truth so the
   arithmetic can never drift.
5. The answer is written in English with the Arabic quotations kept in Arabic,
   followed by the list of sources (book, chapter, page) and a short note that
   this is study material, not a substitute for a qualified mufti.

If nothing relevant is found, the answer says so instead of inventing a ruling.

---

## 7. Zakat rates

**Admin → Zakat rates** holds the values the calculator uses: the gold and
silver nisab in grams, the current gold and silver price per gram, the 2.5 %
rate, and the zakat al-fitr amount per person. Update the metal prices
periodically — everything else follows from them.

---

## 8. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| "AI is not configured" | `GEMINI_API_KEY` missing — add it in Secrets |
| Answers say no reference was found | No indexed book matches that school/topic — upload one, or ask in General mode |
| Indexing stops with an error | Usually the Gemini quota; wait, then press **Index now** again |
| "No readable text was found" | Scanned PDF — OCR it first |
| Cloudinary warning on a book | Cloudinary keys missing or wrong; the book still works |
| Admin link missing | Your email is not in `admin_emails`, or you signed in before it was added — sign out and in again |
| Google sign-in error | The Google provider needs to be enabled for the backend |

---

## 9. Day-to-day checklist

- Add and index kithabs for every school you want covered.
- Refresh the gold/silver prices monthly.
- Read **Admin → Zakat rates → Recent questions** to see where the library is
  thin, and upload a book for that area.

## Fatwa council (human in the loop)

When no passage in the library settles a question, users open **Connect fatwa council**
(sidebar, just above *Reference books*), sign in and send their name, email, title and the
question. Each submission is stored in `public.council_requests` and the user follows its
status and the scholar's reply on the same page, updating live.

Administrators manage them in **Admin & library → Fatwa council** (the first tab): change the
status (waiting / with the council / answered / closed), write the reply, or delete the entry.

## API keys from the admin panel

**Admin & library → API keys** lets an administrator configure up to 5 API key slots (OpenRouter or Google Gemini), with optional custom model names and enable/disable toggles. Values are kept in `public.app_settings` (accessible only by the server service role) and shown masked afterwards. If Slot 1 fails or hits a rate/credit limit, FiqhGPT automatically fails over across Slots 2–5 and environment keys. Use **Test slot** or **Test failover chain** to verify your keys.

## Tips button

Next to the Fatwa / Faraid / Zakat switcher a **Tips** button opens guidance for the current
mode: how to phrase a fatwa question, the full table of Faraid heirs with their Arabic names
and portions, and the list of items zakat is due on with their nisab and rate.

## Travel distance (free OpenStreetMap + OSRM)

When a Mas'ala question mentions travel, a journey card appears in the chat asking for the
departure and arrival places. Distances are then included with the question so the answer can
compare them with the traveller's threshold (masafat al-qasr) of the school in use.

- The card offers three ways to fill it: search boxes with live place suggestions, **Use my
  location** (browser permission, used as the departure point), and **Paste a Google Maps route**
  (a full `/maps/dir/...` link or a shared `maps.app.goo.gl` link).
- Place search uses free OpenStreetMap Photon / Nominatim APIs, driving distance uses free OSRM
  routing, and a straight-line estimate is used when no road route exists (no paid Maps API key required).
