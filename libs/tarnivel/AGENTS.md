# @r_masseater/tarnivel

This workspace gives Effect code a Drizzle connection to D1 and makes LIKE searches on D1 match search terms literally. Plover builds its own D1 features on the connection, so nothing here may depend on plover.

- D1 has no interactive transaction and the Effect adapter of Drizzle has no `batch`, so `atomically` sends its writes as one D1 batch.
- LIKE has no escape in Drizzle, so `%` and `_` in a term would act as wildcards.
- D1 rejects patterns longer than 50 bytes.
