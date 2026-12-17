# MedPal Logger

*by LifutiLabs*

A mobile-first, offline-capable Progressive Web App (PWA) for logging daily health vitals, managing medication schedules, tracking cabinet inventory, and generating printable doctor reports.

## Key Features

- **Conversational Logging:** Step-by-step chat flows for vitals, medication doses, and pharmacy restocks.
- **Offline-First PWA:** Uses `vite-plugin-pwa` (Workbox) to precache the app shell and queue new entries locally when offline, syncing automatically once connectivity returns.
- **Role-Based Access Control (RBAC):**
  - `admin` - Full access across Chat, My health, and Admin Console (edit/delete records, manage stock, configure regimen).
  - `editor` - Daily logging access (Chat and My health; can log readings and purchases and update stock, without delete or admin controls).
  - `viewer` - Read-only caregiver access (opens directly to My health, charts, inventory levels, and printable doctor reports). An admin can open **temporary logging access** for viewers (1 hour, until tonight or 7 days), enforced by the server.
- **Live sync:** changes from other phones, or made directly in PocketBase, appear within seconds via realtime updates. Failed uploads retry calmly (every 30 seconds) instead of looping.
- **Self-updating:** installed apps pick up new deploys by themselves when opened (see [Updates](#updates-no-tech-support-needed)).
- **Medicine change log:** every dose, strength or status change is recorded with who and when.
- **Personal settings:** each person's greeting name (defaults to their first name from sign-in), text size, colours and currency symbol (default **K**).
- **Mobile-First Reporting:** Responsive Recharts visualizations and stacked mobile cards that convert cleanly to desktop tables and a single-column printable Doctor Summary.

## Accessibility & Senior-Friendly Design

MedPal is built for older adults and their caregivers, so ease of use comes before density. The approaches below follow published guidance on designing for older users (Nielsen Norman Group, Smashing Magazine, Bentley UX Center, and recent HCI research on mobile apps for seniors).

### Reading comfort
- **Large base text:** 18 px body text, with larger sizes for values and headings. Nothing important goes below 16 px.
- **User-adjustable text size:** **Settings → Text size** offers Normal (18 px), Large (20 px) and Extra large (22 px). Sizes are set in `rem`, so the whole interface scales, and the choice is remembered on the device.
- **High contrast:** semantic colour tokens in `src/index.css` keep text and controls legible in every theme, including Dark.
- **Plain language:** labels such as "Top number / Bottom number", "In target / A little high", and "Synced" avoid medical and technical jargon. Clinical detail goes to the caregiver admin and the printed doctor report.

### Touch & motor
- **Big tap targets:** 56 px minimum for primary actions (above Apple's 44 px floor), with clear spacing between neighbouring buttons to avoid mis-taps.
- **No hidden gestures:** everything works with simple taps, without swipes, long-presses or drag-and-drop.
- **Labelled icons:** header and navigation icons always show a text label ("Past chats", "Settings", "My health").
- **Numeric keypads:** number fields open the phone's number pad (`inputMode`), and the right field is focused automatically.

### A familiar, guided chat
- **Familiar messaging layout:** speech bubbles with times inside, a small tick on saved entries, and Today/Yesterday dividers. The colours come from MedPal's own theme palette.
- **Shortcuts only, no typing needed:** everything starts from large shortcut buttons at the bottom of the chat (Blood pressure, Blood sugar, Weight, Bought meds, New chat). Each flow asks one question at a time, and its answer buttons replace the shortcuts until it is done.
- **Always an exit:** every step has a visible **Cancel**, and the time defaults to "now" with an optional "Change time".
- **Caring replies:** after each entry the chat thanks and encourages the person instead of comparing numbers with targets. Gentle safety guidance appears only for readings that need it.
- **Safe resets:** the "New chat" shortcut asks before it does anything, keeps the old conversation in Past chats, and never deletes logged readings.

### Simple navigation & dashboard
- **Two tabs only:** Chat · My health. Less frequent screens (Past chats, Settings, Caregiver admin) open from labelled header buttons and return with a back arrow.
- **Glanceable status:** My health shows the latest reading per measure with a coloured status pill that also has a **text** label, so meaning never depends on colour alone.
- **Progressive disclosure:** targets, regimen editing, exports and full record tables live in the **Caregiver admin**, keeping daily screens uncluttered.
- **Reassuring feedback:** save confirmations appear in the chat and as toasts. Sync status uses plain words (**Synced**, **Syncing…**, **Waiting to sync**, **Offline · will sync later**), and entries are kept on the phone while offline.
- **Settings, in plain sections:** Text size · Colours · Your name · Currency · Sync (with **Sync now**) · App not working right? (**Refresh the app**, app version) · Account.

### Caregiver admin (kept separate from the daily screens)
- **Medicines:** each medicine has a big **Taking** switch, its strength, what it's for, doses as Morning / Noon / Evening steppers (half tablets allowed) or "only when needed", stock left with days of supply, and an optional **photo** of the pack. Stopped medicines move to "Not taking" with their history kept.
- **Photos for recognition:** pack photos appear on the **Bought meds** buttons and in My health, so the right medicine can be picked by sight. Photos are resized on the phone (~20–40 KB) and stored in the `medications.photo` field.
- **Records:** 30-day averages, charts, all readings (with confirm-before-remove) and purchases.
- **Setup:** sample data switch, temporary viewer access, the doctor's targets, backup/export and sync. (Each person sets their own greeting name in Settings → Your name; it defaults to their first name from sign-in.)

### Medicines, change log, sample data & access
- **Real medicines live only in PocketBase.** No real health data is kept in this repository. For a first-time setup, `scripts/import-medicines.mjs` loads a medicine list from a private JSON file kept *outside* the repo (see the script header).
- **Change log:** every change to a medicine (strength, morning/noon/evening dose, taking or not, instructions, photo, count corrections, additions) is written to the `medication_changes` collection with who made it and when. It appears under each medicine's **Edit → Change history** and in **Records → Medicine changes**. Entries can't be edited or deleted from the app.
- **Sample data (admins only):** made-up medicines (fictional names, icons instead of photos), readings and purchases in `src/data/demoData.ts`. An admin switches them on or off under **Caregiver admin → Setup → Sample data**. The patient and other users never see them. Samples are never uploaded, can't be edited, are left out of exports, and are dated so the newest sample reading is "yesterday".
- **Temporary access for viewers:** **Caregiver admin → Setup → Let viewers log entries** opens logging to viewers for 1 hour, until tonight or for 7 days, then it closes by itself. It's stored in the `app_settings` collection and enforced by the PocketBase API rules, not just hidden in the app.
- **Live updates:** the app listens to PocketBase realtime events, so changes from another phone, or made directly in the PocketBase dashboard, show up within a second or two. It also refreshes when the app is brought back to the screen, and every 2 minutes while it is open.
- **Friendly confirmations:** starting a new chat, deleting a past chat, removing a reading and restoring a backup use a calm in-app sheet instead of the browser's confirm box.

### Why no SpO₂?
SpO₂ is blood-oxygen saturation, measured with a fingertip pulse oximeter (it shines red and infrared light through the finger and compares how much each is absorbed). The app never calculated it; there was only an unused target setting. No oximeter is part of this care plan, so it was removed to keep things simple. It can be added as a shortcut later if a doctor asks for it.

### Assistive technology
- Semantic landmarks (`header`, `main`, `nav`), `aria-current` on the active tab, and `aria-pressed` on toggles.
- The conversation is a `role="log"` region, so screen readers announce new messages.
- Visible 3 px focus outlines for keyboard and switch users.
- `prefers-reduced-motion` turns off animations and transitions.
- A print stylesheet produces a clean single-column doctor summary.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Recharts
- **PWA / Offline Sync:** `vite-plugin-pwa` (Workbox) + `localStorage` sync queue
- **Backend:** PocketBase (`v0.43.1+`)
- **Authentication:** OIDC / OAuth2 SSO (e.g., Pocket ID)
- **Deployment:** Coolify (or any static host paired with a PocketBase instance)

## Self-Hosting Setup

1. **PocketBase Backend:** Deploy PocketBase `v0.43.1+`, set **Settings -> Application -> Application URL**, make sure `users` has a `Select` field named `role` (`admin`, `editor`, `viewer`), and configure OIDC (see `POCKET_ID_SETUP.md`). Then create the collections in one of two ways:
   - **Migration (recommended):** copy **all** files from `pb_migrations/` into the server's `pb_migrations/` folder and restart PocketBase. They create only what is missing: the collections and `role` field, the medicine `photo` field, the `medication_changes` log and the `app_settings` collection with the temporary viewer-access rules.
   - **Dashboard import:** **Settings -> Import collections -> Load from JSON file** -> `pb_schema.json`. **Tick "Merge"** before reviewing, otherwise PocketBase deletes every collection that is not in the file (including `users`). Re-import after updating MedPal whenever `pb_schema.json` changes.
2. **Environment Variable:** Copy `.env.example` to `.env.local` (or set it in Coolify):
   `VITE_PB_URL=https://pb.example.com`
3. **Build & Deploy:** Build with `pnpm build` and serve `dist` over HTTPS.

## Updates (no tech support needed)

Installed apps update themselves:
- Each build publishes `/version.json` with a build id. When MedPal is opened, brought back to the screen or reconnects, it compares that with its own build id. If a newer version is live it shows "Updating MedPal…", clears the offline copy and reloads.
- It only does this at open/resume, never while someone is entering a reading, and it tries once per version so a broken deploy can't cause a reload loop. Entries on the device (including unsynced ones) are kept.
- The service worker also checks for updates at the same moments, and the page pauses its automatic updater if it reloads 4+ times in 20 seconds.
- Manual fallbacks: Settings → **Refresh the app** (shows the app version), or open the address with `?refresh` in a browser.

**Deploying:** serve `version.json`, `index.html` and `sw.js` without long-lived caching (the defaults of most static hosts, including Coolify's, are fine). Hashed files in `assets/` can be cached forever.

## Local Development

`pnpm install && pnpm dev`

## Medical disclaimer

MedPal is a personal logging and reminder tool. It is not a medical device, does not diagnose or treat any condition, and is not a substitute for advice from a doctor, nurse or pharmacist. In an emergency, contact your local emergency services.

## Privacy

No real health data belongs in this repository. Real medicines, readings and photos live only in your own PocketBase instance. Built-in sample data is made up.

## License

MIT, see [LICENSE](LICENSE).
