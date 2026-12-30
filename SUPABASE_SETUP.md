# Supabase setup

## Connect the site

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the project's API settings. The anon/publishable key is intended for browser use with row-level security; never put a service-role key in this site.
3. Run every SQL file in `supabase/migrations/` in filename order, once each in the Supabase SQL editor. This includes the profile cover-photo field, customer contact-message inbox, seasonal poster history/share permissions, memory-card uploads, staff member directory, owner knowledge assistant, and owner-only poster gallery.
4. In Authentication settings, enable Google OAuth and Phone/SMS, configure the Google OAuth client and an SMS provider, then allow the local URLs you use (for example, `http://localhost:5173/**`, `http://localhost:5174/**`, and their `127.0.0.1` equivalents) plus your production site's page URLs as redirect URLs. If Vite selects another port, add that exact origin and port too. In Google Cloud, add your Supabase project's `/auth/v1/callback` URL as an authorized redirect URI. Contact messages use Google's account selector and return to the page where the customer started sign-in.
5. Run `npm run dev` for local testing and `npm run build` for production output.

## New Year memory posters

The New Year memory-card creator uses the existing `20261225000000_christmas_gifts.sql` and `20261225000002_christmas_memory_cards.sql` schema (apply all migrations in filename order). Those migrations add the sender name, personal message, randomized layout, and photo paths, plus a public image bucket. Signed-in creators can upload up to six photos; anyone with a card link can view its poster and photos. The poster's download button prompts for sign-in and returns the visitor to the same poster; viewing an image in a browser cannot prevent screenshots or other browser-based saving.

The six-photo statement above is the schema's compatibility limit only: the website's current create form accepts up to three photos for a balanced layout. Older cards with up to six photos continue to work.

The admin workspace's **Generated posters** tab is restricted to owner accounts and lists saved posters. Poster images remain publicly viewable by anyone with their share link.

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