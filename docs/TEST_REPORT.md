# EchoStream test report

Generated: 2026-11-21T21:40:40.135Z

- Files: 9
- Suites: 22
- Tests: 20
- Passed: 20
- Failed: 0
- Pending: 0

## Suites

### tests/billing.test.js

- Tests: 2
- Passed: 2
- Failed: 0

- passed: Lemon Squeezy billing > derives an active status when a paid plan still has a card and a future renewal
- passed: Lemon Squeezy billing > accepts a valid webhook signature and rejects a tampered body

### tests/cronAuth.test.js

- Tests: 2
- Passed: 2
- Failed: 0

- passed: cron authentication > rejects a spoofed Vercel header and a query secret
- passed: cron authentication > purges stores that were soft-deleted more than 30 days ago

### tests/googlePreview.test.js

- Tests: 1
- Passed: 1
- Failed: 0

- passed: google preview sync > does not publish preview reviews and hides them on disconnect

### tests/importAndCampaigns.test.js

- Tests: 2
- Passed: 2
- Failed: 0

- passed: review import > forces safe fields and labels the source as import
- passed: campaign recipients > drops addresses that have not reviewed this store

### tests/reviewRequests.test.js

- Tests: 1
- Passed: 1
- Failed: 0

- passed: public review requests > rejects a publishable key and escapes HTML in the email

### tests/reviewsAndAccess.test.js

- Tests: 6
- Passed: 6
- Failed: 0

- passed: public pagination > does not count hidden reviews in total
- passed: hide and unhide > keeps the record and toggles the public listing
- passed: tenant isolation and roles > stops owner A from reading or hiding store B
- passed: tenant isolation and roles > blocks store staff from owner actions and platform staff from master routes
- passed: admin support and analytics > returns every ticket status for filter=all and rejects an empty reply
- passed: admin support and analytics > counts hidden reviews and marks a missing owner

### tests/session.test.js

- Tests: 2
- Passed: 2
- Failed: 0

- passed: sessions > returns the same token pair when a refresh cookie is reused inside 30 seconds
- passed: sessions > rejects the access token after logout

### tests/storeLifecycle.test.js

- Tests: 2
- Passed: 2
- Failed: 0

- passed: store suspension and embed keys > stops an owner from clearing a platform suspension
- passed: store suspension and embed keys > keeps the same api key across suspend and activate

### tests/verifiedBuyer.test.js

- Tests: 2
- Passed: 2
- Failed: 0

- passed: verified buyer signatures > rejects a hash made with the publishable key and accepts the store secret
- passed: verified buyer signatures > does not show the secret to staff and keeps the api key on rotate
