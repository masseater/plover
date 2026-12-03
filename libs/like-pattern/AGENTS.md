# @masseater.dev/like-pattern

This workspace makes LIKE searches on D1 match search terms literally.

- LIKE has no escape in Drizzle, so `%` and `_` in a term would act as wildcards.
- D1 rejects patterns longer than 50 bytes.
