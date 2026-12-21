# Deployment Guide — Oriental Digital Services

## 1. Build and start

```bash
npm install            # or: bun install (bun.lock is the project lockfile)
npm run build          # builds dist/ (frontend) and dist-server/server.mjs (server)
NODE_ENV=production npm start
```

The server listens on `0.0.0.0:${PORT:-3000}`. Check it is up with `GET /api/health`, which returns `status: "online"`.

Before first launch, run `npm test`, `npm run lint`, and `npm run build`. All three must pass.

## 2. Environment variables

Set these in your host's secrets manager. Never commit `.env` files.

### Required in production
| Variable | Purpose |
|---|---|
| `NODE_ENV` | Set to `production`. Enables production safeguards, including refusing sign-up when email is not configured. |
| `APP_URL` | Public HTTPS address of the site. Used for email links and payment callbacks. |
| `ODS_DATA_FILE` | Absolute path to the data file on a persistent disk, for example `/data/ods-data.json`. Media, uploads and backups are kept beside it. |
| `RESEND_API_KEY` | Sends sign-up codes, password resets and receipts. Without it, sign-up is refused in production. |
| `EMAIL_FROM` | Sender address, for example `Oriental Digital Services <hello@orientalservices.com.ng>`. The domain must be verified with your email provider. |
| `OTP_SECRET` | Secret used to protect sign-up codes. Use a long random value. Without it, pending sign-ups are lost on restart. |

### Strongly recommended
| Variable | Purpose |
|---|---|
| `ADMIN_SETUP_CODE` | One-time code required to claim the owner account. |
| `GEMINI_API_KEY` | Enables the AI assistant, design briefs, document drafts and photo editing plans. Without it, those features show an unavailable message. |
| `GEMINI_MODEL` | Optional. Set this if the model your account uses changes. |

### Optional integrations
| Variable | Status |
|---|---|
| `PAYSTACK_SECRET_KEY` | Active. Enables online checkout and the signed payment webhook at `/api/payments/webhook`. |
| `DUFFEL_API_KEY` | Active. Enables live flight offer search. Without it, the Travel Desk works in assisted-quote mode. |
| `SMS_PROVIDER_URL`, `SMS_PROVIDER_TOKEN` | Active. Live SMS feed for the Utility Tools page. |
| `FLUTTERWAVE_SECRET_KEY` | Readiness check only. No live gateway code yet. |
| `AMADEUS_CLIENT_ID`, `AMADEUS_CLIENT_SECRET` | Readiness check only. No live supplier code yet. |
| `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT` | Readiness check only. Uploads are still stored on the persistent disk. |

## 3. Persistence and backups
- Records are written atomically (temp file, then rename), so a crash mid-save cannot leave a half-written file.
- The last seven rotating backups are kept in `backups/` beside the data file.
- Private customer uploads are kept in `uploads/`, and are served only to their owner or to authorised staff.
- Website images uploaded through the media library are kept in `media/`, and are public by design.
- **Mount a persistent disk** for the whole data folder. Without it, data is lost whenever the host restarts or redeploys.

To restore: stop the server, copy the chosen backup over the data file, and start the server again.

## 4. Email
1. Create an account with your email provider and verify your sending domain.
2. Add the DNS records the provider gives you (SPF, DKIM and, if offered, DMARC).
3. Set `RESEND_API_KEY` and `EMAIL_FROM`.
4. Send yourself a test sign-up. The code should arrive within a minute.

## 5. HTTPS and the app install prompt
Install prompts, the service worker and camera access in the browser only work over HTTPS. The camera permission policy allows the camera for this site only; microphone and location stay blocked.

## 6. Upgrades and rollback
- Keep the previous release package. To roll back, redeploy it with the same data folder.
- Data files written by a newer release are read by older releases only if their fields are optional. Take a backup before every upgrade.

## 7. Health and monitoring
- `GET /api/health` returns the service status and whether the AI key is configured.
- Watch the server log for `Email delivery failed`, `AI request refused`, and repeated `Too many authentication attempts` warnings.

## 8. Owner data control and backups
- Destructive owner actions (import, reset, export) always take a snapshot first, in `backups/` beside `ODS_DATA_FILE`. Keep that folder on the persistent disk.
- Snapshots are not removed automatically. Check disk space periodically and remove old `pre-…` files you no longer need.
- Exports contain password hashes and two-factor secrets. Treat every export as a credential: store it encrypted, off the server, and delete copies you no longer need.
- Failed sign-in attempts are written to the audit log, so the data file is saved on each one. This is expected; watch the disk on sites with heavy login traffic.
