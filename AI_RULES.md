# Tech Stack & Rules

## Tech stack

- **React 19 and React DOM** render the single-page app. `src/main.tsx` mounts `src/App.tsx`, which switches between Chat, My health, and Admin using React state.
- **TypeScript** is used for app code. Shared health and medication types live in `src/types/health.ts`.
- **Vite and `@vitejs/plugin-react`** handle development and build the static SPA into `dist/`. The repository tracks `bun.lock`.
- **Tailwind CSS 4 and `@tailwindcss/vite`** handle styling. Semantic colors and theme variables are defined in `src/index.css`.
- **PocketBase** provides authentication and remote data storage through the `pocketbase` SDK, configured via `import.meta.env.VITE_PB_URL`. Do not replace PocketBase with Supabase or local-only storage. `useCareData` manages local persistence and the offline sync queue.
- **Lucide React** provides icons; **Sonner** provides toast notifications.
- **Recharts** renders health trends through `src/components/ClinicalCharts.tsx`.
- **`vite-plugin-pwa` and Workbox** handle the installable app manifest, service worker, and app-shell caching.

## UX priority

- Keep Chat as the primary view: a simple, high-contrast guided conversation designed for an older adult. Use text of at least 18 px and tap targets of at least 56 × 56 px in this view.
- Keep clinical charts aligned with AHA/ACC guidance and place them, along with inventory management, under **My health** rather than in the primary chat view.

## Library and implementation rules

- **UI, state, and navigation:** Use React components in `src/components/` and React hooks for state. Keep screen switching in `src/App.tsx` and shared care-data changes in `src/hooks/useCareData.ts`. Do not add a router, global state library, or UI kit unless the feature requires it and the user approves.
- **Styling:** Use Tailwind utilities and existing semantic tokens such as `bg-surface` and `text-on-surface`. Add reusable theme values in `src/index.css` rather than hardcoding colors in individual components.
- **Icons, notifications, and charts:** Use named imports from `lucide-react` for icons, Sonner's `toast` with the existing app-level `Toaster` for transient feedback, and Recharts for charts. Reuse `ClinicalCharts` and the existing clinical formatters before creating new chart code. Keep form validation messages inline when the user needs them to correct a field.
- **Authentication, persistence, and sync:** Use the existing PocketBase client in `src/lib/pocketbase.ts` and route UI mutations through `useCareData` so offline changes can use the existing sync queue. Keep `pb_schema.json` and `src/data/pbSchema.ts` aligned when changing collections. Enforce access in PocketBase collection rules, not UI role checks or local storage. Treat `VITE_*` values as public.
- **Offline and PWA:** Use `vite-plugin-pwa` for manifest and service-worker changes and `src/hooks/usePWAInstall.ts` for installation and connectivity behavior. Do not cache authenticated API responses or health records in the service worker.
- **Chat and clinical logic:** Keep the chat's guided entry flows deterministic and reuse `src/utils/clinical.ts` for assessments and formatting. The presence of `@google/genai`, `express`, or `dotenv` in `package.json` does not mean the app uses Gemini or an Express server. Do not introduce an external AI integration, send health data to third-party services, or add a backend without explicit approval.
- **Dependencies:** Prefer the libraries above or built-in browser APIs. Do not add overlapping libraries for routing, styling, charts, icons, notifications, or persistence.
