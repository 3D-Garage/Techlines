# Session and admin MFA rollout

## Before deployment

1. Back up the database and keep the encryption key separately in a secret manager.
   Use HTTPS and a single trusted storefront origin. Exclude Authorization headers,
   request bodies and login/renewal responses from proxy, tracing and application logs.
2. Replace TOKEN_SECRET with at least 32 random bytes, shared by every API process.
   Generate a separate MFA_KEY (32 random bytes encoded as 64 hex digits). Never use
   a repository example value. Existing Windows .env files are preserved by setup.
   To generate a key directly into a private, ignored file on a trusted host use
   `node -e "require('node:fs').writeFileSync('mfa-key.private',require('node:crypto').randomBytes(32).toString('hex'),{flag:'wx',mode:384})"`
   outside the repository. Move it into the secret manager and delete the temporary file.
3. For offline recovery only, store a high-entropy operator passphrase in a separate
   vault and set AUTH_OPERATOR_SHA256 to its SHA-256 digest (hex, UTF-8, no newline)
   on the maintenance host. Do not pass passwords or OTPs on a command line.
   Without this setting recovery and operator password reset are disabled.
4. Enroll each admin before opening traffic. Drain all old processes, rotate the
   signing key and deploy the API and rebuilt frontend together. Never route traffic
   to a legacy verifier after cutover. Every old 60-day token is rejected even if the
   previous signing key is accidentally retained. All customers must sign in again.
5. Check login, admin code rejection, logout, a second device and the protected API
   on each replica. For rollback keep the short-session verifier, or disable protected
   traffic until it can be restored. Do not restore stale sessions from a backup.
   After database recovery rotate the signing key and invalidate sessions.

## Session semantics

- A login stores a random session ID, MFA state and an absolute UTC deadline on the
  user document. Up to 12 recent sessions are kept. A new login evicts the oldest
  when full. No access or refresh token is stored in MongoDB. Every authenticated
  request verifies the HS256 signature, expiry, user, session, role and deadline.
- ACCESS_TOKEN_SECONDS defaults to 900 (allowed 60–1800). Idle expiry is the expiry
  of the last issued access JWT. The browser requests renewal on user interaction
  in the last five minutes, at most once per 15 seconds per tab. Idle tabs and
  background polling do not renew it. A session always ends within eight hours.
  POST /api/users/refresh requires a still-valid bearer token. No independent refresh
  token or cookie exists. Web Locks serialize renewals where available. Concurrent
  clients can receive short JWTs for the same session, never separate sessions.
  All such JWTs share the same absolute deadline and revocation. A copied access JWT
  can also renew until revoked or expired. Use logout-all after suspected compromise.
- The storefront retains the short JWT in localStorage for reload and tab sync.
  Same-origin scripts can read it. Keep CSP enforced and restrict third-party scripts.
  Cookie-only requests are rejected. Unauthenticated cross-origin forms cannot attach
  the required bearer header. A 401 for the current credential clears browser state.
- POST /api/users/logout removes the signed session only. Repeating it is safe.
  POST /api/users/logout-all clears the caller's sessions. Both ignore IDs in the body.
  On network failure the browser signs out locally and warns that remote revocation
  is unconfirmed. Reconnect and use logout-all to revoke other sessions.
- Profile email and password changes require the current password. A password change
  or reset clears **all** sessions, including the current one, in the same MongoDB write.
  Use the maintenance command for resets. Raw database updates bypass model hooks.
- Login (including MFA) is limited to 20 attempts per 15 minutes per IP, profile
  requests to 30 per 15 minutes and refresh to 60 per minute. These IP counters are
  per process. Configure a shared trusted ingress limit across replicas.

## Administrator procedure

Use a private, non-recorded terminal on a trusted operator host with a private OS
account and temporary directory. Run from the repository root with the service's
database and key configuration. Membership in the admin role is provisioned separately.
There is no web endpoint for granting admin privileges, disabling MFA or recovering it.

| Command suffix for `node server/scripts/account-maintenance.js` | Verification |
| --- | --- |
| enroll | Existing admin password, no previous factor, code from new authenticator |
| replace | Password, unused code from existing device, code from new device |
| recover | Independently verify the owner's identity, then operator passphrase, current password and new device code |
| reset-password | Independently verify identity, then operator passphrase and new password twice (12–72 bytes, at least 12 nonblank trimmed characters). Retains any required factor. |

The tool prompts without echo. One maintenance attempt per account per minute is
allowed. For MFA it displays a temporary file path. Read the Base32 setup key privately,
enter it in a TOTP authenticator (SHA-1, 6 digits, 30 seconds), close the file and
confirm with a code. The key file is deleted after confirmation or timeout. Remove
any leftover file after an interrupted process. No changes are committed to the factor
until a new device code succeeds. No recovery codes or password-only admin sessions
are issued. A successful replacement clears all sessions. The encrypted factor uses
AES-256-GCM bound to the account ID. Changing MFA_KEY without a migration requires
recovery for every affected account. Synchronize server and device clocks.

Wait for the next code after enrollment. Sign in with email, password and code.
A one-step clock skew is allowed. MongoDB atomically claims each counter once,
even for simultaneous sign-ins on different servers. Use a fresh code on each device.
