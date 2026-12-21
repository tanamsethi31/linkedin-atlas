# LinkedIn Atlas

Installable, offline dashboard for the December 2026 Atlas snapshot. Cloudflare Workers serves only the application shell from public/. Never put personal exports inside this directory, even if ignored by Git.

Run locally with `npx wrangler@4 dev`. Deploy with `npx wrangler@4 deploy` after signing in to Cloudflare. For Git integration choose the repository root, no build command and the default Wrangler deploy command.

In Safari use Share → Add to Home Screen, then open the installed app and select Atlas-private.json from Files. The app verifies the exact snapshot by SHA-256 before loading it, then stores it in IndexedDB for offline access. This check is for file integrity, not encryption. Anyone with access to this device profile can view the saved network. Keep the original file safe in case iOS clears local storage. Remove the saved copy from the footer.

When updating the shell, bump CACHE in public/sw.js. New snapshots require updating the expected digest in public/start.js. The dashboard expects a prepared Atlas file, not raw LinkedIn downloads.
