# Site Media Library (backend control of website images)

Every image on the storefront can be replaced from the backend without a redeploy.

## How it works
- The frontend ships 15 bundled images, each with a stable key (for example `luxHeroStudio`).
- Uploading to a key replaces that slot on every page. Deleting the key reverts it to the bundled image.
- Uploads with no key create a custom key `c-xxxxxxxxxxxx`, usable in CMS fields as `media:c-xxxxxxxxxxxx`.
- Files are stored in `<data dir>/media/` and served publicly at `/media/<uuid>.<ext>` with long-lived caching.
- Files are validated by magic bytes (JPEG, PNG, WebP only). Pixel size is read from the header for layout stability.
- Changes take effect for visitors on their next page load (the bootstrap payload carries `mediaLibrary`).

## Endpoints (require an admin session with `site:manage`)
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/admin/media` | List bundled and custom slots, with overrides |
| POST | `/api/admin/media` | multipart: `file` (required), `key` (optional, a bundled or existing custom key), `alt` |
| PATCH | `/api/admin/media/:key` | JSON `{ "alt": "..." }` for an uploaded slot |
| DELETE | `/api/admin/media/:key` | Revert a bundled slot, or delete a custom slot |

Public: `GET /api/public/bootstrap` returns `mediaLibrary` (url, alt, width, height, custom).

## Examples
```bash
# Replace the homepage hero
curl -b cookies.txt -F "file=@hero.jpg" -F "key=luxHeroStudio" -F "alt=Studio desk with brand work" \
  https://YOUR-DOMAIN/api/admin/media

# Add a new image for use in a service or portfolio item
curl -b cookies.txt -F "file=@flyer.webp" -F "alt=Event flyer" https://YOUR-DOMAIN/api/admin/media
# Then set a CMS field to: media:c-xxxxxxxxxxxx

# Revert the hero to the bundled photo
curl -b cookies.txt -X DELETE https://YOUR-DOMAIN/api/admin/media/luxHeroStudio
```

## Limits and notes
- Maximum upload size is 10 MB (shared multer limit). Only JPEG, PNG and WebP are accepted.
- Every change is written to the audit log (`UPLOAD_MEDIA`, `UPDATE_MEDIA_ALT`, `REMOVE_MEDIA`).
- Custom keys are not yet listed in the CMS image picker; type them in as `media:<key>` until the picker is extended in Stage 4.
- Copy text inside components (page bodies, legal text) is still in code and is not yet backend-editable.
