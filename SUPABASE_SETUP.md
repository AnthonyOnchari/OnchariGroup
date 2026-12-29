# Supabase setup

## Connect the site

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the project's API settings. The anon/publishable key is intended for browser use with row-level security; never put a service-role key in this site.
3. Run every SQL file in `supabase/migrations/` in filename order, once each in the Supabase SQL editor. This includes the profile cover-photo field, customer contact-message inbox, seasonal poster history/share permissions, memory-card uploads, and staff member directory.
4. In Authentication settings, enable Google OAuth and Phone/SMS, configure the Google OAuth client and an SMS provider, then allow the local URLs you use (for example, `http://localhost:5173/**`, `http://localhost:5174/**`, and their `127.0.0.1` equivalents) plus your production site's page URLs as redirect URLs. If Vite selects another port, add that exact origin and port too. In Google Cloud, add your Supabase project's `/auth/v1/callback` URL as an authorized redirect URI. Contact messages use Google's account selector and return to the page where the customer started sign-in.
5. Run `npm run dev` for local testing and `npm run build` for production output.

## New Year memory posters

The New Year memory-card creator uses the existing `20261225000000_christmas_gifts.sql` and `20261225000002_christmas_memory_cards.sql` schema (apply all migrations in filename order). Those migrations add the sender name, personal message, randomized layout, and photo paths, plus a public image bucket. Signed-in creators can upload up to six photos; anyone with a card link can view its poster and photos. The poster's download button prompts for sign-in and returns the visitor to the same poster; viewing an image in a browser cannot prevent screenshots or other browser-based saving.

The six-photo statement above is the schema's compatibility limit only: the website's current create form accepts up to three photos for a balanced layout. Older cards with up to six photos continue to work.

## Staff access and document sequence

New accounts receive the `customer` role. After signing in once, promote the business account that will manage bookings by running this in the SQL editor, replacing the email:

```sql
update public.profiles p
set role = 'staff'
from auth.users u
where p.id = u.id and u.email = 'your-business-email@example.com';
```

Staff use `admin.html` to create estimated-quote PDFs in the private `customer-documents` bucket. A customer accepts an estimate from their account. Staff can then issue a matching invoice. After checking payment with the payment provider or bank, staff records the payment through `record_invoice_payment`; the database creates the receipt only after that check. Customers can see their booking history, messages, issued PDFs and deliverables in their account.

The staff console's **Assistant quality** tab runs six fixed checks against the same built-in FAQ answers used by the website chat. It runs locally in the staff page and needs no OpenAI key or separate assistant API. The score is a coverage check, not an IQ score or a measure of open-ended understanding. Add supported answers in `lib/assistant.js` and matching checks in `lib/assistant-evaluation.js`. The staff console itself remains restricted to accounts with the `staff` role.

The staff console's **Members** tab uses `supabase/migrations/20261225000001_staff_member_directory.sql` to list registered customer accounts. Its database function returns only member contact details to staff accounts; staff can email, call, open WhatsApp, or send an in-app message that appears in the member's Contact inbox. Use **Contact inbox** and **Assistant chats** to follow up with people who have contacted the site without creating an account.

The website does not process payments or verify a payment reference by itself. A live payment gateway/webhook and production OAuth/SMS credentials must be configured separately before automated payment confirmation is possible.