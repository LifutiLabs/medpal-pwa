# Pocket ID and PocketBase setup

1. Set `VITE_PB_URL` to your public PocketBase HTTPS origin (example: `https://pb.example.com`). Optionally set `VITE_CURRENCY_SYMBOL` for purchase display. These variables are public. With no PocketBase URL, MedPal Logger offers a local demo with synthetic fixtures from the welcome screen.
2. In Pocket ID, create a confidential OIDC client and restrict it to the intended care team. Set the redirect to `<PocketBase origin>/api/oauth2-redirect`. Enable PKCE if applicable. Get the authorization, token, and userinfo endpoints from your provider’s `/.well-known/openid-configuration`.
3. Back up PocketBase. In the existing `users` auth collection, enable the first **OpenID Connect** provider (`oidc`) and set the client ID, secret, and endpoint URLs. Use `openid profile email` if the configuration exposes a scope field. Store the secret only in PocketBase. Ensure your proxy supports `/api/realtime` for the SDK login popup. Disable password and other providers if Pocket ID is the only intended sign-in method.
4. Add a single-value **select** field named `role` on `users` with choices `admin`, `editor`, and `viewer`. Do not set a default role. Keep `users` create, update, and manage rules locked to PocketBase superusers; never let an account assign or alter its own role. Provision accounts using confirmed identity-provider email addresses, preserve existing record IDs, confirm `verified` is true, and assign roles manually (for example, `admin@example.com`, `editor@example.com`, and `viewer@example.com`). Set the auth rule to `verified = true && role != ""` after provisioning, and invalidate old sessions during cutover.
5. Apply the five API rules for each collection from [pb_schema.json](pb_schema.json), including to existing deployments. Do not replace live collections or import sample records. The historical purchase amount field retains its legacy database name for compatibility; its value is a raw amount, not a currency conversion.

All approved users share the same care workspace. Viewers read stats, inventory, and printable reports. Editors additionally log readings and purchases and update stock. Admins also manage the regimen and remove records. Use separate databases for unrelated patients. Sign out on shared devices; this offline-capable app retains a local cache, so use trusted devices and remove site data before sharing or retiring a device.

Before upgrading an existing deployment, sync or export any unsynced records from the old app. The new cache is scoped to the configured PocketBase URL and does not automatically load the old unscoped browser cache.

Test in a standalone browser tab: sign in with each role, then verify that an account with no role cannot access records, an editor can save a reading, a viewer cannot write through the API, and only an admin can remove records. Try printing a report from the viewer account. Test both sign-in and API rules before exposing an existing deployment to users.

## Public release checklist

Sanitizing the working tree does not erase older commits, forks, deployment data, or local browser caches. Before making a previously private repository public, publish from a clean sanitized snapshot or coordinate an authorized history cleanup, verify the published refs and attachments, and rotate any credentials that were ever committed.
