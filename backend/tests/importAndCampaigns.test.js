import { beforeEach, describe, expect, it } from 'vitest';
import sendEmail from '../utils/sendEmail.js';
import { app, auth, makeReview, makeStore, makeUser, request } from './helpers.js';
import Review from '../models/Review.js';
import Campaign from '../models/Campaign.js';

describe('review import', () => {
  it('forces safe fields and labels the source as import', async () => {
    const owner = await makeUser();
    const store = await makeStore(owner);
    const payload = JSON.stringify([
      {
        productHandle: 'blue-tee',
        productTitle: 'Blue Tee',
        customerName: 'Imported Buyer',
        customerEmail: 'imported@example.com',
        rating: 5,
        comment: 'Imported comment',
        verifiedBuyer: true,
        isVerifiedBuyer: true,
        status: 'rejected',
        isDeleted: true,
        createdAt: '1990-01-01T00:00:00.000Z',
      },
    ]);
    const res = await request(app)
      .post(`/api/store/${store._id}/reviews/import`)
      .set(auth(owner))
      .send({ payload });
    expect(res.status).toBe(200);
    const saved = await Review.findOne({ store: store._id }).setOptions({ includeDeleted: true });
    expect(saved.isVerifiedBuyer).toBe(false);
    expect(saved.status).toBe('approved');
    expect(saved.isDeleted).toBe(false);
    expect(saved.source).toBe('import');
    expect(saved.createdAt.getFullYear()).toBeGreaterThan(1990);
  });
});

describe('campaign recipients', () => {
  beforeEach(() => sendEmail.mockClear());

  it('drops addresses that have not reviewed this store', async () => {
    const owner = await makeUser({ plan: 'growth', subscriptionStatus: 'active' });
    const store = await makeStore(owner);
    const review = await makeReview(store, { customerEmail: 'shopper@example.com' });

    const mixed = await request(app)
      .post(`/api/store/${store._id}/campaigns/send`)
      .set(auth(owner))
      .send({
        subject: 'Hello',
        bodyText: 'Thanks for the review',
        emails: ['shopper@example.com', 'stranger@example.com'],
      });
    expect(mixed.status).toBe(200);
    const campaign = await Campaign.findOne({ store: store._id });
    expect(campaign.recipientEmails.map((e) => e.toLowerCase())).toEqual(['shopper@example.com']);
    expect(sendEmail.mock.calls.map((call) => call[0].email)).toEqual(['shopper@example.com']);
    expect(review.customerEmail).toBe('shopper@example.com');

    const stranger = await request(app)
      .post(`/api/store/${store._id}/campaigns/send`)
      .set(auth(owner))
      .send({
        subject: 'Hello',
        bodyText: 'Nope',
        emails: ['stranger@example.com'],
      });
    expect(stranger.status).toBe(400);
  });
});
