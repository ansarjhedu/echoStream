import { describe, expect, it } from 'vitest';
import { app, auth, makeReview, makeStore, makeUser, request } from './helpers.js';
import Review from '../models/Review.js';
import Product from '../models/Product.js';
import Support from '../models/Support.js';

describe('public pagination', () => {
  it('does not count hidden reviews in total', async () => {
    const owner = await makeUser();
    const store = await makeStore(owner);
    const product = await Product.create({
      store: store._id,
      productHandle: 'blue-tee',
      productTitle: 'Blue Tee',
    });
    await Review.create({
      product: product._id,
      store: store._id,
      customerName: 'Visible Buyer',
      productTitle: 'Blue Tee',
      rating: 5,
      comment: 'Shown',
      status: 'approved',
    });
    await Review.create({
      product: product._id,
      store: store._id,
      customerName: 'Hidden Buyer',
      productTitle: 'Blue Tee',
      rating: 1,
      comment: 'Hidden',
      status: 'approved',
      isDeleted: true,
    });

    const res = await request(app)
      .get('/api/public/products/blue-tee/reviews')
      .set('x-api-key', store.apiKey);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.pagination.hasMore).toBe(false);
  });
});

describe('hide and unhide', () => {
  it('keeps the record and toggles the public listing', async () => {
    const owner = await makeUser();
    const store = await makeStore(owner);
    const created = await request(app)
      .post('/api/public/reviews/add')
      .set('x-api-key', store.apiKey)
      .send({
        productHandle: 'blue-tee',
        productTitle: 'Blue Tee',
        customerName: 'Avery Stone',
        customerEmail: 'avery@example.com',
        rating: 4,
        comment: 'Nice shirt',
      });
    const id = created.body._id;

    const before = await request(app)
      .get('/api/public/products/blue-tee/reviews')
      .set('x-api-key', store.apiKey);
    expect(before.body.data.map((row) => String(row._id))).toContain(String(id));

    const hidden = await request(app)
      .patch(`/api/store/${store._id}/reviews/${id}/hide`)
      .set(auth(owner));
    expect(hidden.status).toBe(200);
    const during = await request(app)
      .get('/api/public/products/blue-tee/reviews')
      .set('x-api-key', store.apiKey);
    expect(during.body.data).toHaveLength(0);
    const kept = await Review.findById(id).setOptions({ includeDeleted: true });
    expect(kept).toBeTruthy();
    expect(kept.isDeleted).toBe(true);

    const shown = await request(app)
      .patch(`/api/store/${store._id}/reviews/${id}/unhide`)
      .set(auth(owner));
    expect(shown.status).toBe(200);
    const after = await request(app)
      .get('/api/public/products/blue-tee/reviews')
      .set('x-api-key', store.apiKey);
    expect(after.body.data).toHaveLength(1);
  });
});

describe('tenant isolation and roles', () => {
  it('stops owner A from reading or hiding store B', async () => {
    const ownerA = await makeUser();
    const ownerB = await makeUser();
    const storeB = await makeStore(ownerB);
    const review = await makeReview(storeB);

    const read = await request(app).get(`/api/store/${storeB._id}/reviews`).set(auth(ownerA));
    expect(read.status).toBe(401);
    const hide = await request(app)
      .patch(`/api/store/${storeB._id}/reviews/${review._id}/hide`)
      .set(auth(ownerA));
    expect(hide.status).toBe(401);
    const campaign = await request(app)
      .post(`/api/store/${storeB._id}/campaigns/send`)
      .set(auth(ownerA))
      .send({ subject: 'Hi', bodyText: 'There', emails: ['a@example.com'] });
    expect(campaign.status).toBe(401);
    const still = await Review.findById(review._id);
    expect(still.isDeleted).not.toBe(true);
  });

  it('blocks store staff from owner actions and platform staff from master routes', async () => {
    const owner = await makeUser();
    const store = await makeStore(owner);
    const staff = await makeUser({
      role: 'staff',
      parentAccount: owner._id,
      userName: 'Store Staff',
      permissions: ['tickets'],
    });
    const admin = await makeUser({ role: 'admin', userName: 'Master Admin' });
    const platformStaff = await makeUser({
      role: 'staff',
      parentAccount: admin._id,
      userName: 'Platform Staff',
      permissions: ['stores_read', 'support_queue'],
    });

    expect((await request(app).get('/api/users/billing').set(auth(staff))).status).toBe(403);
    expect((await request(app).get('/api/users/staff').set(auth(staff))).status).toBe(403);
    expect((await request(app).post('/api/users/invite-staff').set(auth(staff)).send({ email: 'new@example.com', userName: 'New Person' })).status).toBe(403);
    expect((await request(app).patch(`/api/store/${store._id}/status`).set(auth(staff)).send({ status: 'disabled' })).status).toBe(403);
    expect((await request(app).patch(`/api/store/${store._id}/details`).set(auth(staff)).send({ storeName: 'Renamed' })).status).toBe(403);
    expect((await request(app).post('/api/store/create').set(auth(staff)).send({ storeName: 'Extra', storeType: 'ecommerce' })).status).toBe(403);

    expect((await request(app).patch(`/api/admin/store/${store._id}/status`).set(auth(platformStaff)).send({ status: 'suspended' })).status).toBe(403);
    expect((await request(app).post('/api/admin/team/invite').set(auth(platformStaff)).send({ email: 'p@example.com', userName: 'Pat Lee' })).status).toBe(403);
  });
});

describe('admin support and analytics', () => {
  it('returns every ticket status for filter=all and rejects an empty reply', async () => {
    const admin = await makeUser({ role: 'admin', userName: 'Master Admin' });
    const owner = await makeUser();
    await Support.create({
      owner: owner._id,
      ownerName: owner.userName,
      ownerEmail: owner.email,
      subject: 'Open item',
      status: 'open',
      conversation: [{ sender: 'owner', content: 'Help' }],
    });
    await Support.create({
      owner: owner._id,
      ownerName: owner.userName,
      ownerEmail: owner.email,
      subject: 'Done item',
      status: 'resolved',
      conversation: [{ sender: 'owner', content: 'Thanks' }],
    });
    const all = await request(app).get('/api/admin/support/list?filter=all').set(auth(admin));
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);

    const empty = await request(app)
      .post(`/api/admin/support/${all.body.data[0]._id}/reply`)
      .set(auth(admin))
      .send({});
    expect(empty.status).toBe(400);
  });

  it('counts hidden reviews and marks a missing owner', async () => {
    const admin = await makeUser({ role: 'admin', userName: 'Master Admin' });
    const owner = await makeUser();
    const store = await makeStore(owner);
    const review = await makeReview(store);
    review.isDeleted = true;
    await review.save();

    const analytics = await request(app).get(`/api/store/${store._id}/analytics`).set(auth(owner));
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.hiddenReviews).toBe(1);

    await (await import('../models/User.js')).default.deleteOne({ _id: owner._id });
    const listed = await request(app).get('/api/admin/store/list').set(auth(admin));
    const row = listed.body.storesWithOwner.find((s) => String(s._id) === String(store._id));
    expect(row.ownerName).toBe('Unknown');
    expect(row.ownerMissing).toBe(true);
    expect(row.verificationSecret).toBeUndefined();
  });
});
