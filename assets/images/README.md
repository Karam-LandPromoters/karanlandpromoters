# Karam Land Promoters — individual Substation access

The Land Sub Station page lists eight projects without asking for a password on page load. Each project has its own password. A successful password unlocks only that project's details and photo for a 15-minute session.

## Security model

- The public `list` action returns only the eight project IDs and names.
- Each password is stored as a per-project PBKDF2-HMAC-SHA-256 hash in `substation_projects.password_hash`.
- Password verification happens only in the Supabase Edge Function.
- Session tokens are HMAC-signed and bound to one project ID. A token for Project 01 cannot read Project 02.
- Confidential project details are returned only by the authenticated `project` action.
- Original images remain in the private `substation-photos` bucket. The function issues 60-second signed image URLs only after project-specific authentication.
- Login attempts are rate-limited by a keyed IP fingerprint.

## 1. Configure the public website

Set `url` and `anonKey` in `js/supabase-config.js`:

- `url`: `https://<project-ref>.supabase.co`
- `anonKey`: the Supabase project's publishable/anon key. This key is public; never use the service-role key here.

## 2. Link and deploy the existing Supabase project

From the repository root in PowerShell:

```powershell
supabase login
supabase link --project-ref <existing-project-ref>
supabase db push
```

The original migration creates the eight sample projects, RLS, rate limiting, and private image bucket. The additional migration `20261125113000_individual_substation_passwords.sql` adds one password hash column. Existing projects remain locked until each individual password is set.

Before deploying, inspect existing `storage.objects` policies for broad policies that might conflict with the restrictive policy added for `substation-photos`.

## 3. Configure Edge Function secrets

Set these secrets in Supabase Dashboard → Edge Functions → Secrets, or with `supabase secrets set`:

- `SUBSTATION_SESSION_SECRET`: random secret with at least 32 characters.
- `ALLOWED_ORIGIN`: `https://karamlandpromoters.in` (exact production origin, no trailing slash).
- `SUPABASE_URL`: existing project URL if not already supplied by the runtime.
- `SUPABASE_SERVICE_ROLE_KEY`: service-role key if not already supplied by the runtime. Server-side only; never put it in website JavaScript.

There is no longer a global `SUBSTATION_PASSWORD_HASH` secret. Password hashes are stored separately for each project in the database.

Deploy the function:

```powershell
supabase functions deploy substation-portal --project-ref <existing-project-ref> --no-verify-jwt
```

JWT verification is disabled at the gateway because the function validates its own short-lived client HMAC sessions. Admin actions independently validate a Supabase Auth access token and require `app_metadata.role` to equal `substation_admin`.

## 4. Set eight individual passwords

Create or designate a Supabase Auth administrator and set its **app_metadata** role to `substation_admin` (do not use user-editable `user_metadata`). Obtain that administrator's Supabase Auth access token. For each of the eight project IDs, call the deployed function with:

```json
{
  "action": "admin-set-password",
  "project_id": "<the-project-uuid>",
  "password": "<a-unique-password-of-at-least-12-characters>"
}
```

Send the request to `https://<project-ref>.supabase.co/functions/v1/substation-portal` using headers `Content-Type: application/json`, `apikey: <publishable-or-anon-key>`, and `Authorization: Bearer <administrator-access-token>`. The function hashes the password server-side and stores only the hash. Do not put client passwords in HTML, JavaScript, Git, or chat. Give each client only the password for their relevant Substation.

The current website ZIP does not contain the real eight project passwords, approved land details, or project photographs. Those must be supplied and uploaded by the company administrator.

## 5. Add project details and photos

Use the existing admin actions with the Supabase Auth administrator token:

- `admin-update` to update project details.
- `admin-upload-url` to get a short-lived upload URL.
- `admin-set-image` to attach the uploaded photo to its project.
- `admin-set-password` to create or change that project's individual password.

The source currently includes admin API actions but does not include a visual admin dashboard. Original photos must be uploaded to the private `substation-photos` bucket, not a public bucket.

## 6. Verify before production

1. Open `land-substation.html`: no password modal should appear on page load.
2. Confirm exactly eight project cards are shown, with preview photos/details locked.
3. Set a different password for each project.
4. Unlock Project 01 and confirm only Project 01 opens.
5. Try Project 01's password on Project 02 and confirm it fails.
6. Confirm a Project 01 session cannot request Project 02's data by changing the project ID.
7. Confirm an unauthenticated request cannot retrieve project details or private photos.
8. Confirm a wrong password returns 401 and rate limiting returns 429.
9. Confirm refresh/page close returns the UI to the locked state.
10. Test desktop, tablet, mobile, and all existing site navigation.
