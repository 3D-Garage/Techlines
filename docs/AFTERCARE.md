# Manual post-payment reconciliation

The shift administrator owns PayPal reconciliation and customer contact. Check
the PayPal activity feed and disputes before every dispatch and at shift close.
Match merchant, capture ID, currency and gross amount to the order. The original
capture stays COMPLETED for audit purposes. This panel never calls PayPal.

1. For a refund, use the original capture in PayPal. After PayPal confirms
   settlement record the individual refund ID and amount in whole HUF, never
   the running total. Check the cumulative figure. A partial refund leaves
   fulfillment possible. Full refunds permanently block dispatch.
2. For a dispute, immediately stop physical shipment and log the case ID.
   Assign an operator to respond in the Resolution Center before its deadline.
   Record the outcome with a new decision ID. Keep the hold for unresolved
   cases. Release only after documented clearance. Record settled reversals
   as refunds too. Do not release a hold before reconciling all refunds.
3. For each physically inspected return, record a unique receipt line ID,
   item and quantity. Only restock intact sellable units. Record damaged
   goods separately without restocking. A pre-shipment return blocks this
   shipment. Never adjust stock merely because money moved.
4. Send the buyer the outcome, amount, reference and next steps via the
   verified order contact. Record delivery and invoice correction references
   in the restricted case file. Keep personal notes out of event IDs.

Use the same event ID on retry and inspect history before resubmitting. Never
invent a new ID after a timeout. Archived orders remain accessible in the archive.
