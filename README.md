# LinkedIn Atlas

Invite-only PWA for the December 2026 network snapshot. On iPhone, use Safari → Share → Add to Home Screen, then sign in. Use a password manager for the generated credential. The signed-in page remains visible until sign-out or reload. Each device remembers its Cards/Table preferences separately for people and companies.

## Deployment

Use Node 22 and Wrangler 4. This deployment requires local inputs. Do not deploy from Git alone.

1. Keep the original Atlas-private.json and Atlas-login.txt one directory above this repository, outside public/. The private JSON contains personal records and is not encrypted.
2. Run `node seal.mjs` to validate the snapshot and generate the ignored Worker module. If the credential file is missing this generates a new 144-bit random password instead. Keep a safe backup. Do not replace it with a human-chosen password.
3. Test with `npx wrangler@4 dev`, then use `npx wrangler@4 deploy` from this checkout. Increment the shell cache version when public assets change.

The Worker checks a derived bearer token and returns only an AES-GCM sealed snapshot. The browser derives separate login and encryption keys via HKDF. The owner password stays on the client. Never log the authorization header. Offline sign-in uses an encrypted IndexedDB copy. Signing out clears that browser's saved copy. Rotating the password and redeploying does not remotely erase earlier offline copies.

LinkedIn sync requires separate approval. To update the dataset, prepare a compatible snapshot, review the trusted HTML fragments and schema, update the expected hash in seal.mjs and deploy again. Keep vault.generated.js, the password and all exports out of Git and the static directory.

## Profiles and accounts

The owner can create single-use 24-hour invitation links under Profile. Registration creates an independent username and random password. The Accounts SQLite Durable Object stores invitation digests, credential verifiers and encrypted guest files. Each member can import their own English Connections.csv and Company Follows.csv. Imports replace the supplied list. Messages and curated owner classifications are not part of guest accounts. Browser settings are scoped by username. There is no password recovery.

## LinkedIn integration (disabled until approved)

Use a dedicated Member Data Portability (3rd Party) application. Register https://atlas.tanam.workers.dev/api/linkedin/callback as the OAuth redirect. Configure LINKEDIN_ID, LINKEDIN_SECRET and a separate random LINKEDIN_STORAGE_KEY via Wrangler secrets after approval. Keep the storage key fixed for existing authorizations. Do not reuse the app's original sharing credentials.

Once configured, members connect through Profile → Data & LinkedIn sync. Tokens are encrypted in the Worker and removed on disconnect. Sign-in and hourly checks while visible request CONNECTIONS and COMPANY_FOLLOWS. This is additive, not a real-time feed. Name and date fallbacks can miss duplicates or coalesce namesakes. The two domains are processed in the Worker and the browser saves merged encrypted data. Verify live payload fields, refresh frequency and authorization expiry with the approved application before wider rollout.


After sign-in the app remembers the account, derived access token and non-extractable decryption key in this device’s IndexedDB. Password derivation metadata is cached locally for offline sign-in. Sign-out deletes the remembered session and cached snapshot. Anyone able to open the app in that device profile can access the dashboard until sign-out. Site storage clearing also signs the user out.

Passwords can be rotated under Profile → Change password. New personal passwords require 16 characters, are stretched with per-account salted PBKDF2-SHA-256 (600,000 iterations), and protect both authentication and the encrypted snapshot. Existing generated passwords remain compatible until changed. The current snapshot is re-encrypted and its verifier updated atomically. The static owner vault remains a bootstrap fallback only before owner rotation; do not overwrite or recreate the Durable Object namespace. Users must sign out of other devices to remove offline snapshots.

Reviewed member enrichment: Riya’s reviewed export is stored in the ignored encrypted module riya-review.generated.js; its decryption key is the Wrangler secret RIYA_REVIEW_KEY. The authenticated review endpoint is restricted to that account. At sign-in, the client merges matching classifications, reviewed employer aliases and conversation statistics into the current rows and saves atomically using the existing account encryption key. The owner-only invitation permission is unchanged.
