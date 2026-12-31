# Supabase setup

## Connect the site

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the project's API settings. The anon/publishable key is intended for browser use with row-level security; never put a service-role key in this site.
3. Run every SQL file in `supabase/migrations/` in filename order, once each in the Supabase SQL editor. This includes the profile cover-photo field, customer contact-message inbox, seasonal poster history/share permissions, memory-card uploads, staff member directory, owner knowledge assistant, owner-only poster gallery, photo-quality storage limit, and owner moderation tools.
4. In Authentication settings, enable Google OAuth and Phone/SMS, configure the Google OAuth client and an SMS provider, then allow the local URLs you use (for example, `http://localhost:5173/**`, `http://localhost:5174/**`, and their `127.0.0.1` equivalents) plus your production site's page URLs as redirect URLs. If Vite selects another port, add that exact origin and port too. In Google Cloud, add your Supabase project's `/auth/v1/callback` URL as an authorized redirect URI. Contact messages use Google's account selector and return to the page where the customer started sign-in.
5. Run `npm run dev` for local testing and `npm run build` for production output.

## New Year memory posters

The New Year memory-card creator uses the existing `20261225000000_christmas_gifts.sql` and `20261225000002_christmas_memory_cards.sql` schema (apply all migrations in filename order). Those migrations add the sender name, personal message, randomized layout, and photo paths, plus a public image bucket. Signed-in creators can upload up to six photos; anyone with a card link can view its poster and photos. The poster's download button prompts for sign-in and returns the visitor to the same poster; viewing an image in a browser cannot prevent screenshots or other browser-based saving.

The six-photo statement above is the schema's compatibility limit only: the website's current create form accepts up to three photos for a balanced layout. Older cards with up to six photos continue to work.

New memory cards retain source photos up to 2400px and 8 MB using high-quality JPEG encoding. The generated poster is stored and downloaded as a 2160×2700 PNG without re-encoding. Larger photo uploads use more of the project's storage quota.

The admin workspace's **Generated posters** tab is restricted to owner accounts and lists saved posters with the creator's account name and email. Poster images remain publicly viewable by anyone with their share link.

## Owner moderation tools

After applying `20261231000000_owner_member_moderation.sql`, deploy the `admin-member-action` Supabase Edge Function (`supabase functions deploy admin-member-action` after linking the Supabase CLI to this project). Its `verify_jwt` setting is `false` because the function verifies the caller's JWT and owner role itself; do not enable the gateway's legacy-secret-only verification. The function uses Supabase's server-side environment and service-role credentials; never copy a service-role key into the website or commit it to the repository.

Owners can manually promote or demote staff, add private member notes, revoke all of a member's sign-in sessions, temporarily suspend an account for 24 hours, 7 days, or 30 days, apply a reversible ban until manually restored, and permanently delete a member account. Every status change, role change, and session revocation requires a reason and is recorded in **Reports & history**. Revoking sessions removes them from Supabase Auth; protected site operations stop immediately and the member must sign in again. A suspension or ban also blocks protected database and storage operations, including requests made with an unexpired browser session; a suspended account regains access after its selected expiry. A ban remains in effect until an owner restores access.

Permanent deletion is owner-only, requires typing the member's exact email (or account ID when no email exists) and confirming a warning, restricts the account while cleanup runs, removes related database rows through the existing foreign-key cleanup, and deletes stored files before deleting the account. It cannot be undone. A minimal admin-audit entry is retained without the member's email so owners can see that deletion occurred. Owner accounts cannot be modified or deleted through these controls. If storage cleanup fails, deletion stops, the account remains restricted, and the error is shown so the owner can retry deletion or restore access.

Signed-in visitors can report a shared poster for inappropriate content, a privacy concern, or another reason. Owners review and dismiss reports in **Reports & history**. Removing a poster disables its share page and removes its saved poster and source photo files; if storage cleanup fails, the owner gallery offers a retry.

The owner-only **Site announcement and maintenance** controls can display a message across public pages or show a maintenance screen while keeping `admin.html` available. This is a website-interface control; it does not disable direct API access or make public storage files private. **Export all history (CSV)** downloads the complete admin audit log; handle the file as sensitive operational data.

## Owner and staff access

The `20261229000001_owner_knowledge_assistant.sql` migration grants the `owner` role to `info.onchari@gmail.com` and `oncharigroup@gmail.com`, including accounts created later with either address. These owners can use the full staff workspace, the owner-only Knowledge desk, and the owner-only Generated posters gallery. Owner accounts cannot delete admin-managed bookings, documents, deliverables, chat records, follow-ups, saved items, or knowledge notes; the database enforces these restrictions. Knowledge notes can be archived instead. Other staff accounts continue to use the `staff` role.

New accounts receive the `customer` role. To authorize another staff account, sign in once and promote its profile in the SQL editor, replacing the email:

```sql
update public.profiles p
set role = 'staff'
from auth.users u
where p.id = u.id and u.email = 'your-business-email@example.com';
```

Staff and owners use `admin.html` to review members, bookings, conversations, invoices, and project deliverables. The workspace creates estimated-quote PDFs in the private `customer-documents` bucket. A customer accepts an estimate from their account. Staff can then issue a matching invoice. After checking payment with the payment provider or bank, staff records the payment through `record_invoice_payment`; the database creates the receipt only after that check. Customers can see their booking history, messages, issued PDFs and deliverables in their account.

The **Assistant quality** tab runs six fixed checks against built-in FAQ answers. The score is scripted FAQ coverage, not IQ or open-ended understanding. The owner-only **Knowledge desk** accepts text/Markdown notes (2 MB maximum, 30,000 characters maximum); notes default to Internal, while only explicitly Public notes are searchable by the website assistant. Notes are indexed for search, not used to train model weights. The assistant cites the note it searched, queues unanswered visitor topics without account/contact details, and does not use a paid model or external AI API. Owners can archive notes and resolve or dismiss topics; knowledge records are not hard-deleted.

The website chatbot introduces itself as **M100, the chatbot assistant for Onchari Group**. Visitors can chat without giving their name or contact details. If they request follow-up, M100 asks for explicit permission before requesting a name and email/phone. Contact fields and chat-log association are stored only after that choice; contact-like strings in unconsented chat messages are redacted before logging.

The staff console's **Members** tab uses `supabase/migrations/20261225000001_staff_member_directory.sql` to list registered customer accounts. Its database function returns only member contact details to staff accounts; staff can email, call, open WhatsApp, or send an in-app message that appears in the member's Contact inbox. Use **Contact inbox** and **Assistant chats** to follow up with people who have contacted the site without creating an account.

The website does not process payments or verify a payment reference by itself. A live payment gateway/webhook and production OAuth/SMS credentials must be configured separately before automated payment confirmation is possible.

## Optional web push notifications

Apply `20261231150000_web_push_notifications.sql` after the presence migration. Deploy `push-notifications` with `supabase functions deploy push-notifications` and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` as Supabase function secrets. Generate a matching VAPID key pair with a trusted Web Push key generator or `npx web-push generate-vapid-keys`; keep the private key only in Supabase secrets and never commit it. The public key is returned by the Edge Function to the signed-in account page.

Customers can enable notifications from their account page. The browser asks for permission only after that explicit action; websites and operating systems do not permit silently granting notification access. Push is sent for staff contact/project replies and booking status updates. Delivery requires a supported browser/device, HTTPS, the database migration, the deployed function, and configured matching VAPID secrets.