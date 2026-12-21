# Oriental Digital Services

Creative services, document preparation, photo editing and assisted travel, with a client portal and an admin console.

## Quick start (development)
```bash
npm install
cp .env.example .env.local   # then add GEMINI_API_KEY and other values you need
npm run dev                  # http://localhost:3000
```

## Scripts
- `npm run dev` — development server with hot reload.
- `npm test` — automated tests (sign-up, security, media, AI safety and routing).
- `npm run lint` — type-check.
- `npm run build` — production build of the site and the server.
- `npm start` — run the production build (`NODE_ENV=production`).

## Documentation
- `docs/OWNER_GUIDE.md` — running the business day to day.
- `docs/DEPLOYMENT.md` — environment, persistence, email and HTTPS setup.
- `docs/AI_FEATURES.md` — what uses AI, how to pause it, and how it is configured.
- `docs/MEDIA_LIBRARY.md` — replacing website images from the backend.
- `docs/POST_LAUNCH_CHECKLIST.md` — everything to check before and after launch.
- The in-app manual is at `/manual`.
