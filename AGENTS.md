# Run and deploy AIOS on Omarchy

This machine has two checkouts of the same repository. Use the checkout and service for the environment the user asked for.

| Environment | Checkout | Web | API | GenBot login and UI |
| --- | --- | --- | --- | --- |
| Dev | `/home/omachy/Projects/aios-dev` | `http://127.0.0.1:5273` (Vite) | `http://127.0.0.1:4490` | `http://127.0.0.1:18799` |
| Production | `/home/omachy/Projects/aios` | `https://os.inkspirestudios.ai` | `http://127.0.0.1:4480` (also serves the built web app) | `https://agents.inkspirestudios.ai` → `http://127.0.0.1:8799` |

## Dev

1. In `aios-dev`, inspect `git status` and fetch from `origin`. Preserve local edits when fast-forwarding. Review overlapping changes before continuing if there is a conflict.
2. The dev checkout has `AIOS_PORT=4490` and `AIOS_API_URL=http://127.0.0.1:4490` in its root `.env`. The Vite fallback points at port 4480, which is production on this host.
3. Use `systemctl --user start aios-dev.service` to start dev or `systemctl --user restart aios-dev.service` when a restart is needed. The unit runs Vite and the dev API. GenBot dev is managed by `genbot-dev.service`. Rebuild `@aios/shared` after changes to its exports or types.
4. Check both the direct API at `http://127.0.0.1:4490/api/health` and the Vite proxy at `http://127.0.0.1:5273/api/health`. Open the changed page in a browser. On the MacBook, an existing port forward may map a different local port to Omarchy's port 5273.

## Production

1. Check the production checkout's revision and local changes. Identify which commit and reviewed local edits belong in the release. Keep production's `.env`, database, and `data/` in place. Review any migrations before deploying.
2. Build the intended release in a staging directory with `npm run build`. This builds shared, server, and web in order. Use the release lockfile to install dependencies when needed. If reusing the machine's installed dependencies in staging, include workspace-local `node_modules` as well as the root directory. Run the tests relevant to the change before taking production down.
3. Back up the current `packages/shared/dist`, `apps/server/dist`, and `apps/web/dist`. Fast-forward the production checkout to the intended revision and apply any reviewed release edits. Stop `aios-server.service`, publish the verified build outputs, then start the service again. Keep previous hashed web assets available during the rollout so existing browser tabs can still load them. The care agent has its own production unit, `aios-care-agent.service`.
4. Check the origin at `http://127.0.0.1:4480/api/health`, then check `https://os.inkspirestudios.ai/api/health` and the changed page on the public host. Verify that the public page references the new bundle. Run the SSO check below after a production restart. If the deployment fails, restore the backed-up build and verify recovery. If the release changes the database schema, check rollback compatibility before restoring an older build.

### Verify GenBot SSO after a production restart

- The required production setting is `AIOS_GENBOT_UI_URL=http://127.0.0.1:8799`. On Omarchy it is set in `~/.config/systemd/user/aios-server.service.d/90-genbot-production-ui.conf`. Without that setting, AIOS can detect the dev instance on port 18799 and skip starting GenBot production. Cloudflare then returns 502 for the login page on `agents.inkspirestudios.ai`.
- After changing the unit, run `systemctl --user daemon-reload` and restart `aios-server.service`. Confirm `http://127.0.0.1:8799/api/health` responds locally. If the public GenBot host still fails, check `journalctl --user -u genbot-inkspirestudios-tunnel.service` for origin errors.
- Start a fresh request to `https://os.inkspirestudios.ai/api/auth/login?next=%2Fkol`. Check that it redirects to `https://agents.inkspirestudios.ai/sso/authorize` and that the authorization page loads. Avoid logging SSO query parameters. This checks the path to the login page. A signed-in browser is required to verify the callback and authenticated pages.

## KOL AI images

Portraits and reference images are files under `data/cast/` in each checkout. Having KOL records in the database does not supply those files. If portraits return 404 in dev and exist in production, copy only missing files into dev's `data/cast/`, then verify the image requests and the KOL page. Keep these runtime files out of deploy artifacts.

### Generate a KOL photo from chat on dev

When the user asks for a photo of an existing KOL, run `node scripts/kol-photo.mjs --character "Chloe" --prompt "..." --aspect 3:4 --count 1` with the requested name or ID and scene. Resolve names using GET /api/cast. Use the configured engine by default. The script waits and prints the saved file paths. Return the photos directly in chat. If interrupted, resume with the printed `--character` and `--ids` arguments to avoid duplicate jobs.
