# Launch Readiness Checklist

Work through this list in order. Tick each item only when you have seen it working on the live site.

## Before launch
- [ ] `npm test`, `npm run lint` and `npm run build` all pass on the release you are deploying.
- [ ] `NODE_ENV=production`, `APP_URL`, `ODS_DATA_FILE`, `OTP_SECRET` and `ADMIN_SETUP_CODE` are set.
- [ ] A persistent disk is mounted for the data folder, and a test restart keeps your data.
- [ ] `RESEND_API_KEY` and `EMAIL_FROM` are set, the sending domain is verified, and SPF and DKIM records are live.
- [ ] `GEMINI_API_KEY` is set, and each AI feature has been tested once (see `AI_FEATURES.md`).
- [ ] `PAYSTACK_SECRET_KEY` and its webhook are set, if you are taking online payments.
- [ ] Bank transfer details in the Website CMS are correct, because they appear on invoices.
- [ ] `Binary Documents` and `Binary ID Card` remain hidden unless you have confirmed they are authorised services.
- [ ] Legal pages (`/legal/privacy`, `/legal/terms`, `/legal/refunds`, `/legal/compliance`) reflect your business details.

## Accounts
- [ ] Confirm the owner account is the intended person (Admin Console → Users & Staff shows the owner).
- [ ] Store the owner's recovery codes offline, and write down how you would recover access if both the authenticator and the codes were lost.
- [ ] Take a manual snapshot and an export once the site is set up, and store the export encrypted.
- [ ] Claim the owner account at `/auth` with the setup code, then enable two-factor authentication.
- [ ] Each staff member has their own account and two-factor authentication.
- [ ] Remove any test accounts before launch.

## Smoke test (do this on the live site, then delete the test account)
- [ ] Sign up as a new customer: details, puzzle, email code, dashboard.
- [ ] Wrong code shows the remaining attempts; a correct code creates the account.
- [ ] Upload a file, place an order, and confirm the file is visible only to you.
- [ ] Submit a payment reference with a receipt, then mark it paid in the Admin Console.
- [ ] Export the paid receipt PDF and check the watermark rules still hold.
- [ ] Reset a password from the sign-in page and confirm the email arrives.
- [ ] Delete the test account from the dashboard.

## Website content
- [ ] Replace any placeholder images through the media library, and set real alt text.
- [ ] Publish only verified testimonials from real clients (see `OWNER_GUIDE.md`).
- [ ] Check the homepage, services, pricing and FAQ on a phone and on a desktop.

## Accessibility and devices (not yet verified by automated checks)
- [ ] Run a Lighthouse mobile audit on the homepage. Target: installable, accessibility 95 or higher, no contrast failures.
- [ ] Keyboard only: reach sign-up, the services menu and the manual without a mouse.
- [ ] Camera capture and the install prompt work on Android Chrome and iPhone Safari.
- [ ] Alerts can be enabled from the dashboard and show when the tab is in the background.

## First week
- [ ] Review the AI log and the audit log daily.
- [ ] Confirm the first backup rotation has run.
- [ ] Note any customer confusion about sign-up or payment and update the manual.
