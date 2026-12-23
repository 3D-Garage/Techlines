# Off-host monitoring

Run the probe with Node 22 on a separate host every minute. Use one process,
one private state directory and one webhook per deployment. For example in cron:

    * * * * * flock -n /var/lib/techlines/probe.lock /usr/bin/node --env-file=/etc/techlines/probe.env /opt/techlines/monitoring/probe.mjs

Set APP_ENV (staging or production), SHOP_ORIGIN (canonical HTTPS origin),
ALERT_WEBHOOK (Discord-compatible HTTPS URL), MONITOR_STATE (absolute filename
on persistent local storage) and MONITOR_TOKEN (independent random 32-byte
secret encoded as hex). Only the token also goes on the shop. Restrict files
to the service account. Do not log request headers, paths, webhook URLs,
provider responses or uploads. Watch the cron exit status and missed runs
independently. A failing channel cannot report its own outage.

Only after a successful verified database and upload backup, touch .backup-ok
on the private uploads volume or set BACKUP_SUCCESS_FILE to a mounted marker.
A missing marker or one older than 26 hours alerts. Disk checks cover uploads
(under 10 percent or under 1 GiB available). Monitor the DB host separately.
A 5xx stays active for five minutes. Checkout readiness, worker heartbeat
(three minutes), DB availability, pending email retries, exhausted or overdue
jobs and custom SMTP failures (one hour) are independent signals. Missing
telemetry cannot clear previous alarms. The monitor sends changes only.

The on-call shop administrator checks Pending payments immediately for REVIEW
and after 15 minutes for PROCESSING. Match PayPal order, merchant, amount,
currency and capture against the checkout in a private console. Use Recheck
to query the provider. Never repeat a capture or manually release HELD stock
on a timeout. Leave it held until verified completion consumes it or a
definitive failure releases it. Escalate ambiguous evidence to the payments
owner with a private case reference. Notify fulfillment after reconciliation.

Run node --test server/__tests__/monitor.test.js for the isolated webhook drill.
On staging point the probe at the approved test channel, verify baseline,
stop the staging API for one interval, restore it, verify both notifications
and record timestamps. Do not stop production. Test missing backup markers
only on synthetic storage. Rotate both credentials if exposed.
