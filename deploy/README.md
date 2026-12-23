# Single-host release per environment

Build a clean reviewed commit on a disposable builder. Use the same image digest
for staging and production. Never bake an env file into the image.

    test -z "$(git status --porcelain)" || exit 1
    rev=$(git rev-parse HEAD)
    git archive "$rev" | docker build --build-arg REVISION="$rev" -t "$REGISTRY/techlines:$rev" -
    docker push "$REGISTRY/techlines:$rev"

Record the push digest and revision. On two distinct hosts set TARGET to staging
or production, SHOP_HOST to that host's public DNS name, RELEASE_IMAGE to
registry/path@sha256:... and RUNTIME_FILE to an absolute, private 0600 env file.
Keep environment-specific secrets outside the checkout. Use separate replica
sets and restricted users for techlines_staging and techlines_production.
Set MONGO_URI with the matching database path, TOKEN_SECRET (32 random bytes
encoded as hex), MFA_KEY per #30, and distinct PayPal credentials and endpoints
per .env.example. Use sandbox + test mail sink on staging, live + verified
sender on production. Omit all SEED_* and operator secrets. Retain the named
uploads volume, mounted at /uploads. Back up the DB and files before upgrading.

    docker compose -f deploy/compose.yaml config --quiet
    docker compose -f deploy/compose.yaml pull
    docker compose -f deploy/compose.yaml up -d --wait
    APP_BASE_URL=https://$SHOP_HOST node deploy/verify.mjs

Only Caddy publishes ports 80/443. No upstream proxy, CDN, direct app access or
other containers on this network. Caddy replaces forwarded addresses and the app
trusts exactly one hop. For additional proxies redesign the trust boundary.
Keep one app instance (includes the worker and process-local limits). Verify
client isolation from two staging IPs using the release test sequence. Caddy
renews ACME certificates automatically. Persist /data, allow inbound challenges,
monitor expiry daily, check renewal logs and record the changed serial with
verify.mjs after renewal. Never delete certificate storage to force renewal.

Keep public access closed until #30 is installed. On an isolated maintenance
host with the same revision and database, set NEW_ADMIN_EMAIL and run
node server/scripts/provision-admin.js once. It refuses to overwrite an account.
Use AUTH_OPERATOR_SHA256 only on this host. Run
node server/scripts/account-maintenance.js reset-password followed by enroll.
Check a new login and a rejected invalid code. For a lost factor verify identity,
run recover, then confirm previous sessions fail. Follow docs/AUTH_SESSIONS.md
from #57. Never provision via seed or fall back to the old verifier.

Before promotion open /checkout with a synthetic staging customer and confirm
the actual Sandbox popup, cancellation, retry and capture. Check CSP console,
deep-link reload, 404 JSON and health. Keep the prior compatible digest.
Rollback by restoring RELEASE_IMAGE and rerunning up and verify. Stop orders
first and reconcile unresolved captures. Do not roll back session protection
or overwrite current orders from a backup.
