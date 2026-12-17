# Catalog confirmation email

## Enable on staging first

The default ORDER_EMAIL_MODE=off creates no outbound traffic. This setting is
independent of custom printing notifications. Set these server variables before
creating the checkout and restart all API and worker instances together.

| Setting | Value |
| --- | --- |
| ORDER_EMAIL_MODE | test for Sandbox or live for production |
| ORDER_EMAIL_TEST_TO | Single dedicated test mailbox. Required in test mode. Use synthetic customer data only. |
| SMTP_FROM | One verified sender address |
| ORDER_SUPPORT_EMAIL | One monitored reply address |
| SMTP_HOST, SMTP_PORT, SMTP_SECURE | 465 with true for implicit TLS, or 587 with false for mandatory STARTTLS. Only a loopback test sink at 127.0.0.1 without authentication may skip TLS. |
| SMTP_USER, SMTP_PASS | Set both for an authenticated relay |
| ORDER_TERMS_URL | Immutable HTTPS URL of the published terms for this release, from #27 |
| ORDER_TERMS_VERSION | Corresponding public version identifier |

Production delivery requires NODE_ENV=production, APP_ENV unset or production,
PAYPAL_MODE=live and ORDER_EMAIL_MODE=live. Test mode sends only to the configured
sink. The worker processes only entries created for its own mode. Never share a
database across environments. Enabling delivery later does not send old orders,
disabled orders, or checkouts started before the rollout.

The checkout stores the selected HU/EN language and the configured version and
link. Preserve earlier published versions. A link does not establish customer
acceptance. Confirm the final legal text and acceptance workflow separately in #27.
If terms were missing at purchase, do not substitute a newer version silently.
Identify the applicable version and arrange a verified manual confirmation.

## Operation

An order and its one embedded delivery task commit together with payment
finalization, including recovery by the checkout worker. No SMTP operation runs
inside that transaction. The mail worker polls every 15 seconds and atomically
claims one job at a time for two minutes. It handles up to 20 per pass. The
recipient comes from the order snapshot, never a PayPal address or retry payload.
Legacy orders have no job.

In the admin order list, including the archive, use Refresh to see the latest state.
A failed attempt is rescheduled after 1, 5, 30 and 120 minutes. After the fifth
failure, correct SMTP settings, restart the service if needed and use Retry email.
Only admins may POST /api/orders/:id/confirmation/retry. It queues the same failed
task and returns 202. An already queued, sending or accepted message returns 409.
No payment, stock or fulfillment action is repeated.

SMTP acceptance is not proof of inbox delivery. A crash after relay acceptance
but before MongoDB records the result can lead to redelivery. Retries reuse a
stable Message-ID for the same order and sender domain. Check relay history before
manually retrying an ambiguous delivery. Monitor failed entries, overdue queued
entries and expired sending leases. Do not copy addresses, tokens or message bodies
into public logs.

## Verification

Run the following from the repository root with dependencies installed.

```sh
node --test server/__tests__/orderConfirmation.test.js server/__tests__/checkout.integration.test.js
npm run test:browser -- client/e2e/order-archive.spec.js
```

The integration suite uses an isolated replica set, mocked PayPal and a local
SMTP mailbox. It exercises restart recovery, concurrent claims, bounded retries
and the actual Nodemailer SMTP exchange. The browser test requires a client build.
Before enabling live mail, verify a synthetic Sandbox purchase in the configured
staging mailbox, including the recipient, totals, collection point, reply address,
terms link and spam placement. Check the relay's sender authentication and bounce
handling. Keep real customer data out of staging.
