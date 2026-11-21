# EchoStream live QA fix report

Date: 21 Nov 2026. Baseline: `a29d0d5`. Local `npm test` in `backend/` after the fixes: 9 files, 20 tests, 20 passed, 0 failed. See `docs/TEST_REPORT.md`.

The tests were added with the fixes. A separate red run (suite failing on `a29d0d5`, then passing after the patch) was not executed, because the suite did not exist before this change and the first successful install of the test runner happened after the fixes were already in the tree. The green run is the one recorded below.

Some controllers hold more than one fix. Those files are committed once, with the other fixes named in the commit body. Interactive staging was not used.

Public widget JSON keeps its existing fields. These changes add fields on owner and admin responses only. No store `apiKey` is rewritten by the new code.

## P0

### 1. Verified-buyer flag

`createReview` no longer HMACs with the publishable `apiKey`. Each store has `verificationSecret` (`select: false`, `crypto.randomBytes(32)` on create). The signed payload is `email`, `productHandle`, `orderId`, and `expires`, joined by newlines. A hash of the email with the publishable key leaves `isVerifiedBuyer: false`. A hash with the secret sets it true. An expired or unparseable `expires` does not verify.

The secret is returned only to the store owner (`GET /api/store/:id` and the owner store list). Staff responses omit it. Public review JSON does not include it. `POST /api/store/:id/verification-secret/rotate` replaces the secret and does not change `apiKey`. Design Lab shows the secret to the owner, with copy and rotate, plus Node and PHP samples that read the secret from the merchant's own environment.

Files: `backend/models/Store.js`, `backend/utils/storeSecret.js`, `backend/controllers/reviewController.js`, `backend/controllers/storeController.js`, `backend/routes/storeRoutes.js`, `dashboard/src/pages/DesignLab.jsx`, `backend/scripts/backfillVerificationSecrets.js`.

Test: `backend/tests/verifiedBuyer.test.js`.

Migration (not run):

```text
node backend/scripts/backfillVerificationSecrets.js
node backend/scripts/backfillVerificationSecrets.js --apply
```

Dry-run is the default. `--apply` writes a secret only when the field is missing. It does not change `apiKey`. Existing stores reject verified-buyer hashes and public review-request sends until this is applied.

### 2. Public review-request email

`POST /api/public/review-requests` still uses `apiKeyAuth` to find the store. Sending mail also requires header `x-store-secret` (timing-safe match to `verificationSecret`) or `x-store-signature` (HMAC-SHA256 of `JSON.stringify(req.body)` with that secret). The publishable key alone returns 401.

`escapeHtml()` is used for interpolated values in the review-request, thank-you, campaign, invite, OTP, and unsubscribe templates.

Limits live in MongoDB: one queued or sent request per email per product per 7 days, and 50 per store per day (`REVIEW_REQUEST_DAILY_CAP` overrides the daily cap). They are not stored in `express-rate-limit`.

Files: `backend/utils/escapeHtml.js`, `backend/controllers/reviewRequestController.js`, `backend/routes/publicRoutes.js`, `backend/models/ReviewRequest.js`, `backend/services/reviewMailService.js`, `backend/utils/emailCompliance.js`, `backend/controllers/userController.js`, `backend/controllers/adminTeamController.js`.

Test: `backend/tests/reviewRequests.test.js`.

### 3. Owner cannot undo an admin suspension

`updateStoreStatus` returns 403 with "This store was suspended by the platform. Contact support." when `status` is `suspended` or `suspendedByPlatform` is set. Owners can still move a store they disabled themselves between `live` and `disabled`, and they can soft-delete it.

Files: `backend/controllers/storeController.js`, `backend/models/Store.js`.

Test: `backend/tests/storeLifecycle.test.js`.

### 4. Admin suspend no longer clears the embed key

`updateStore` sets `status`, `isActive`, and `suspendedByPlatform` only. It does not write `apiKey`. `apiKeyAuth` already rejects inactive stores, so a suspended store's widget gets 401 and works again after activation with the same key.

No data migration. Stores suspended before this fix (for example "QA Test Store") may still have `apiKey: null`. They need a one-off key written by hand before they can be embedded again. This change does not invent that key.

Files: `backend/controllers/adminController.js`.

Test: `backend/tests/storeLifecycle.test.js`.

### 5. Preview Google sync

If `GOOGLE_PLACES_API_KEY` is unset, sync returns `preview: true` and `previewReviews` and saves nothing. Public product reviews, the trust page, product stats, and store analytics use `visibleReviewClause`, which excludes `source: 'google_preview'` and comments that start with `[Preview]`, so older fake rows stay off the widget. Disconnect sets `isDeleted` on `source` `google` and `google_preview` and keeps the documents.

Files: `backend/controllers/googleReviewsController.js`, `backend/utils/visibleReviews.js`, `backend/controllers/trustController.js`, `backend/services/reviewService.js`, `backend/models/Review.js`.

Test: `backend/tests/googlePreview.test.js`.

### 6. Cron authentication

`/api/cron/campaigns` and `/api/cron/purge` accept only `Authorization: Bearer ${CRON_SECRET}`. `x-vercel-cron` and `?secret=` are rejected. If `CRON_SECRET` is unset, both routes return 401. Set `CRON_SECRET` on the API Vercel project or the scheduled jobs will not run.

Files: `backend/utils/cronAuth.js`, `backend/controllers/activityController.js`, `backend/index.js`.

Test: `backend/tests/cronAuth.test.js`.

## P1

### Refresh rotation

`refreshToken` keeps the previous refresh token for 30 seconds, stores the successor access token, and returns that same pair if the old cookie is presented again inside the window. The dashboard client already single-flights refresh in `dashboard/src/Api.jsx` (`refreshPromise`). That file was not changed.

Files: `backend/models/Token.js`, `backend/controllers/userController.js`.

Test: `backend/tests/session.test.js`.

### Access token after logout

`authUser` already rejected an access token whose `tokenVersion` did not match the user. `logoutUser` now increments `tokenVersion` and deletes that user's refresh tokens, so the 15-minute access JWT fails on the next request.

Test: `backend/tests/session.test.js`.

### Import

Imported rows are forced to `isVerifiedBuyer: false`, `status: 'approved'`, `isDeleted: false`, and `source: 'import'`. `createdAt` is kept only when it is in the past and not older than the store's `createdAt` minus 5 years.

Files: `backend/controllers/reviewController.js`, `backend/models/Review.js`.

Test: `backend/tests/importAndCampaigns.test.js`.

### Campaign recipients

`resolveRecipients` intersects a caller-supplied email list with reviewer emails from the same audience match `getCampaignAudience` uses. Addresses that have never reviewed the store are dropped. An empty result returns 400.

Files: `backend/controllers/campaignController.js`.

Test: `backend/tests/importAndCampaigns.test.js`.

### Purge on Vercel

The 30-day purge of soft-deleted stores and users is `purgeExpiredData()` in `backend/services/purgeExpired.js`. `POST` and `GET /api/cron/purge` call it with the same `CRON_SECRET` check. `backend/vercel.json` schedules it at `15 3 * * *`. `node-cron` still runs the purge for local dev and does not start when `VERCEL` is set.

Test: `backend/tests/cronAuth.test.js`.

### Public pagination

`countDocuments` uses the same `visibleReviewClause` filter as `find`, so hidden and preview rows are not included in `total` or `hasMore`.

Test: `backend/tests/reviewsAndAccess.test.js`.

### Hidden reviews analytics

`getStoreAnalytics` adds `hiddenReviews` (`isDeleted: true`). The overview card uses that number instead of filtering a list that already omitted hidden rows.

Files: `backend/controllers/storeController.js`, `dashboard/src/pages/Analytics.jsx`, `dashboard/src/components/analytics/StoreOverview.jsx`.

Test: `backend/tests/reviewsAndAccess.test.js`.

### Admin support "All"

`AdminSupport.jsx` starts on `all`. `filter=all` already returned every status.

Files: `dashboard/src/pages/admin/AdminSupport.jsx`.

Test: `backend/tests/reviewsAndAccess.test.js`.

### Admin store-type counts

The type breakdown skips `isDeleted` stores, so it matches the non-deleted total.

Files: `dashboard/src/pages/admin/AdminOverview.jsx`.

### Subscription status

`deriveBillingView` is what `getEntitlements` and the admin subscription list (`displayedPlan`, `displayedStatus`) use. A paid plan with a future period end or a card on file is shown as active even if `subscriptionStatus` was stored as `free` or `none`. The Lemon webhook maps the same way and returns 401 for a missing or tampered signature. Master admins can `POST /api/admin/user/:id/billing/resync`.

Mismatch report (not run):

```text
node backend/scripts/reportSubscriptionMismatches.js
```

Files: `backend/utils/plans.js`, `backend/controllers/billingController.js`, `backend/controllers/adminController.js`, `backend/routes/adminRoutes.js`, `backend/scripts/reportSubscriptionMismatches.js`.

Test: `backend/tests/billing.test.js`.

### Orphaned store owner

`listStores` sets `ownerName` to `Unknown` and `ownerMissing` to true when the owner is missing or soft-deleted, and it strips `verificationSecret`.

Report (not run):

```text
node backend/scripts/reportOrphanedStores.js
```

Test: `backend/tests/reviewsAndAccess.test.js`.

### Empty ticket reply

`replyToTicket` uses `req.body || {}` and returns 400 when `content` is empty. The same guard is on the other handlers that previously read `req.body` with no fallback (`userController`, `adminController`, `adminTeamController`, `aiController`, `storeController`, `reviewController`, `campaignController`, `googleReviewsController`).

Test: `backend/tests/reviewsAndAccess.test.js`.

### Tenant isolation and roles

Covered by `backend/tests/reviewsAndAccess.test.js`: owner A cannot read, hide, or campaign store B; store staff get 403 on billing, staff list, invite, store status, store details, and store create; platform staff get 403 on master-only admin store status and team invite. Hide and unhide keep the review document and the public list drops it, then shows it again.

## P2

- Free plan price in `dashboard/src/pages/Billing.jsx` is `$0`.
- Widget script and public API hosts prefer `VITE_WIDGET_URL` / `VITE_WIDGET_SCRIPT_URL` and `VITE_PUBLIC_API` / `VITE_API_BASE`. Unset env still uses the existing `*.vercel.app` hosts. Files: `dashboard/src/pages/DesignLab.jsx`, `dashboard/src/utils/loadEchoScript.js`, `widget/src/context/WidgetContext.jsx`.
- Landing and platform copy says "Import Google reviews by Place ID". Files: `dashboard/src/pages/LandingPage.jsx`, `dashboard/src/pages/PlatformLanding.jsx`, `dashboard/index.html`.

## Tests and CI

Dev dependencies: `vitest`, `supertest`, `mongodb-memory-server`. `backend/.gitignore` ignores `package-lock.json`, so `.github/workflows/test.yml` runs `npm install` and then `npm test` on push and pull request. `NODE_ENV=test` skips the real Mongo connection, the listener, and node-cron.

`node backend/scripts/writeTestReport.js` writes `docs/TEST_REPORT.md` from `backend/test-results.json`.

## Not done

- The backfill and the two report scripts were not run. They are idempotent or read-only, and they were not pointed at production.
- Stores already stored with `apiKey: null` from the old suspend path were not given a new key.
- `CRON_SECRET` is not set by this change. Until it is set on the API project, Vercel cron calls receive 401.
- The verified-buyer and review-request fixes fail closed for existing stores until `backfillVerificationSecrets.js --apply` has run.
