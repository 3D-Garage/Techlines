# Manual invoicing

The fulfillment administrator owns invoicing. Assign one operator per shift.
After verified capture, look up the order ID and PayPal capture ID in the
admin order record and search the invoicing system by that external order ID.
Use only billingAddress for the invoice. If missing on a legacy order, obtain
and verify the data separately. Never copy a locker or PayPal address.

Use one unique external order key in the invoicing system. Before any retry,
look up the issued document there, including after an ambiguous response.
Issue once, send through that system, then link its number in Orders → Billing.
The app only records a reference. It does not issue invoices. The same number
is safe to resubmit. Another number or a duplicate across orders is rejected.
Ensure the unique sparse invoiceNumber index exists before accepting writes.

For corrections keep the original link. Issue a linked adjustment or cancellation
in the invoicing system, reference the original document and order there,
notify the customer and reconcile totals with the payment ledger. For staging,
repeat both delivery scenarios with the chosen provider's test account and
verify lookup and correction there before launch.
