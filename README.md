# LinkedIn Atlas

Single-owner PWA for the December 2026 network snapshot. On iPhone, use Safari → Share → Add to Home Screen, then sign in. Use a password manager for the generated credential. The signed-in page remains visible until sign-out or reload. Each device remembers its Cards/Table preferences separately for people and companies.

## Deployment

Use Node 22 and Wrangler 4. This deployment requires local inputs. Do not deploy from Git alone.

1. Keep the original Atlas-private.json and Atlas-login.txt one directory above this repository, outside public/. The private JSON contains personal records and is not encrypted.
2. Run `node seal.mjs` to validate the snapshot and generate the ignored Worker module. If the credential file is missing this generates a new 144-bit random password instead. Keep a safe backup. Do not replace it with a human-chosen password.
3. Test with `npx wrangler@4 dev`, then use `npx wrangler@4 deploy` from this checkout. Increment the shell cache version when public assets change.

The Worker checks a derived bearer token and returns only an AES-GCM sealed snapshot. The browser derives separate login and encryption keys via HKDF. The owner password stays on the client. Never log the authorization header. Offline sign-in uses an encrypted IndexedDB copy. Signing out clears that browser's saved copy. Rotating the password and redeploying does not remotely erase earlier offline copies.

There is no background LinkedIn sync. To update the dataset, prepare a compatible snapshot, review the trusted HTML fragments and schema, update the expected hash in seal.mjs and deploy again. Keep vault.generated.js, the password and all exports out of Git and the static directory.
