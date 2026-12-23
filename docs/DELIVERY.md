# Domestic catalog rollout

This release assumes deliveries within Hungary only. Quotes without an address
are domestic estimates. The API validates supplied destinations again before
creating payment. A locker comes from the approved Hungarian directory.

| Service | Below HUF 10,000 | From HUF 10,000 |
| --- | ---: | ---: |
| Standard and FOXPOST | 1490 | 0 |
| Express | 3990 | 3990 |

Before launch the shop owner must approve the existing express dispatch promise
(24 hours, not delivery), confirm whether any further delivery or warranty terms
apply and verify the monitored reply address with a test purchase (#41).
Update both locales together with any price changes. Keep checkout disabled
until these checks are complete. No international service is enabled.
