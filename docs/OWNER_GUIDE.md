# Owner & Operations Guide — Oriental Digital Services

This guide is for the business owner and the operations team. For server setup, see `DEPLOYMENT.md`. For the AI features, see `AI_FEATURES.md`. For changing website images, see `MEDIA_LIBRARY.md`. Customers can read a shorter version inside the site at `/manual`.

## 1. Accounts, roles and the owner account
The owner account is the one super-admin. It is an admin account with the owner flag. Only the owner can:
- create admin accounts, or change anyone's role;
- change the owner account itself.

Nobody can deactivate or demote the owner account, including the owner. Other admins can still manage orders, services, content and staff.

Existing installs that predate the owner flag automatically treat the earliest admin account as the owner. Check that this is the right person under **Admin Console → Users & Staff**.

- **Customers** create accounts with a puzzle and an email code, then order services from their dashboard.
- **Staff** work the Staff Operations Desk at `/staff`: claim orders, upload deliverables, post internal notes and verified flight quotes.
- **Admins** run the Admin Console at `/admin`. Access is role-based, so staff can only reach what their role allows.

## 2. Claiming the owner account (first time only)
1. Open `/auth` and select **First-time Admin Setup**.
2. Enter your name, your email, a password of at least 10 characters, and the setup code from `ADMIN_SETUP_CODE`.
3. Immediately turn on two-factor authentication under **Dashboard → Settings → Two-Factor Authentication (TOTP)** and store the recovery codes offline.

Once an admin exists, the setup screen is closed.

## 3. Two-factor authentication for staff
Every admin and staff member should enable two-factor authentication. Each person keeps their own recovery codes; they are shown once.

## 4. Services
- **Admin Console → Services** adds, prices, features, hides and publishes services.
- `Binary Documents` and `Binary ID Card` start hidden (`Pending Owner Confirmation`). They do not appear on the site or in AI answers until you confirm the scope and compliance check and publish them. Keep them hidden unless they are a legitimate, authorised service for your business.

## 5. Orders and staff
- Assign staff under **Admin Console → Users & Staff**, with a department for each person.
- Staff claim unassigned orders, download customer files, post internal notes (never shown to customers), upload deliverables, and post verified flight quotes.
- Customers approve delivery, request revisions, or cancel an order before work starts.
- Review open orders each day. Check the AI queue for anything waiting on staff.

## 6. Website content (CMS)
Under **Admin Console → Website CMS** you can change:
- Company name, slogan, WhatsApp number and contact email.
- Official bank transfer details. These appear on proforma invoices, so check them carefully.
- The announcement banner and section visibility.
- FAQs.
- Client testimonials. Only testimonials marked **verified** appear on the site. Each shows a 1–5 star rating, the reviewer's name, profession and company, and the review text. Load genuine reviews in bulk with `POST /api/admin/testimonials/import`; a review is published only when it is explicitly marked verified.

**Never publish invented reviews.** Testimonials must come from real clients who agreed to be quoted.

## 7. Images
Any image on the site can be replaced, reverted or given new alt text from the media library, without a redeploy. See `MEDIA_LIBRARY.md` for the endpoints and examples. Uploads must be JPEG, PNG or WebP, up to 10 MB.

## 8. Contact inquiries
Messages from the contact form on `/support` arrive under **Admin Console → Inquiries**.

## 9. Payments and receipts
- Without an online gateway, customers pay by bank transfer and submit their transfer reference with an optional receipt.
- Check the transfer against your bank, then select **Mark Paid** under **Admin Console → Payments**.
- Unpaid invoices export as **Proforma Invoice (UNPAID)**. Paid invoices export as **Payment Receipt**.
- Online payment with Paystack is active only when `PAYSTACK_SECRET_KEY` is set.

## 10. AI features
You can pause the assistant and switch each AI feature on or off from the Admin Console. AI output is a draft for a person to check. Full details are in `AI_FEATURES.md`.

## 11. Customer app and alerts
Customers can install the site as an app and turn on browser alerts for new notifications. Nothing needs configuring for this; it works automatically on HTTPS.

## 12. Sign-up emails
New customers receive a six-digit code by email. If email is not configured, sign-up is refused on the live site with a clear message, so set up email before launch (see `DEPLOYMENT.md`).

## 13. If something goes wrong
- **Customers cannot sign up:** check that `RESEND_API_KEY` and `EMAIL_FROM` are set, and that the sender domain is verified with your email provider.
- **The assistant says it is unavailable:** check that `GEMINI_API_KEY` is set on the server, or pause the assistant from the Admin Console while you investigate.
- **A payment is unclear:** compare the bank statement with the transfer reference first, then mark the invoice paid or leave it open and ask the customer for proof.

## 14. Data control (owner only)
Open **Admin Console → Owner Data Control**. The tab appears only for the owner account.

Every action on this page needs:
1. the current six-digit code from your authenticator app (backup codes are not accepted here), and
2. for destructive actions, a typed confirmation phrase.

The server saves a snapshot of the data file before every import and reset. Snapshots are stored in `backups/` beside the data file and are named `pre-…`. Review that folder periodically and remove snapshots you no longer need.

- **Export** downloads all records as JSON. It excludes sessions and sign-up codes, but it **includes password hashes and two-factor secrets**. Store it encrypted and never send it by email or chat.
- **Import** checks the file first and lists what it contains. It must include your owner account, so you cannot lock yourself out. Type `REPLACE ALL DATA` to apply. Everyone is signed out afterwards and must sign in again.
- **Reset operations** clears orders, invoices, documents, inquiries, notifications, AI logs and pending sign-ups, and deletes the customer files they reference. Users, services, website content and the audit history are kept. Type `RESET OPERATIONS` to apply.
- **Snapshot now** saves a copy of the data without changing anything.

Failed sign-ins, role changes, exports, imports, resets and snapshots are all written to the audit log.

### If you lose access
- Keep your recovery codes offline. They are shown once, when two-factor authentication is set up.
- If you lose both your authenticator and your recovery codes, you cannot recover through the website. A person with server access must restore a snapshot or export that contains your owner account, or reset the owner account in the data file. Plan for this before launch.
