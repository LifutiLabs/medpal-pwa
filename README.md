# MedPal Logger

**Version 1.0.0**

A senior-friendly, offline-capable PWA for logging blood pressure, blood sugar, weight and medicine purchases, with a caregiver admin and printable doctor reports. Backend: [PocketBase](https://pocketbase.io).

## Features

- **Chat logging with shortcuts:** Blood pressure, Blood sugar, Weight, Bought meds, New chat. One question at a time, caring replies, a "today so far" checklist, and a fresh chat every day (older ones stay in Past chats).
- **Health trends:** latest readings with plain status labels, charts, daily medicine plan, stock left, share a 7-day summary, print a 30-day doctor report.
- **Caregiver admin:** medicines (taking switch, Morning/Noon/Evening doses, photos, stock), a change log of every medicine edit, records, health targets and currency (shared by every phone), one CSV download with all data.
- **Roles:** `admin` (everything), `editor` (logging), `viewer` (read-only; an admin can open temporary logging access, enforced by the server).
- **Offline-first:** entries queue on the device and sync when online; realtime updates from other devices.
- **Self-updating:** installed apps update to the latest deploy when opened. Settings → Sync & updates → Refresh saves entries, pulls the latest data and reloads the newest version.
- **Sample data:** made-up data that admins can switch on for demos; never synced.
- **Personal settings (per phone):** text size, Light or Dark theme, your greeting name.

## Accessibility

Built for older adults: 18 px+ text with adjustable size, 56 px tap targets, no hidden gestures, labelled icons, plain language, colour never the only signal, screen-reader support (`role="log"` chat, landmarks, focus outlines), reduced-motion support.

## Setup

1. **PocketBase** (`v0.43.1+`): add a `role` select field (`admin`, `editor`, `viewer`) on `users` and configure sign-in (see [POCKET_ID_SETUP.md](POCKET_ID_SETUP.md)). Then create the collections, either:
   - copy all files in `pb_migrations/` to PocketBase's `pb_migrations/` folder and restart, or
   - **Settings → Import collections** → `pb_schema.json`, with **Merge** ticked (otherwise other collections, including `users`, are deleted).
2. **Configure:** `cp .env.example .env.local` and set `VITE_PB_URL`. Leave it empty for a local demo with sample data.
3. **Build:** `pnpm install && pnpm build`, then serve `dist/` over HTTPS. Don't cache `index.html`, `sw.js` or `version.json` long-term.

Development: `pnpm install && pnpm dev`

## Known limitations (v1)

- Chat conversations are stored on each phone, not per account; entries made in chat always sync.
- Duplicate protection is done by the app (look up before create); the collections have no unique indexes yet.

## Tech stack

React, TypeScript, Vite, Tailwind CSS, Recharts, vite-plugin-pwa (Workbox), PocketBase.

## Privacy

Health data lives only in your PocketBase instance. Never commit real data to this repository.

## Disclaimer

MedPal is a logging tool, not a medical device. It doesn't diagnose or treat anything and isn't a substitute for professional medical advice.

## License

[MIT](LICENSE)
