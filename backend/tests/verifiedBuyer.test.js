import { describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { app, auth, makeStore, makeUser, request } from './helpers.js';
import { signBuyerVerification } from '../utils/storeSecret.js';
import Review from '../models/Review.js';

async function postReview(store, hash, extra = {}) {
  return request(app)
    .post('/api/public/reviews/add')
    .set('x-api-key', store.apiKey)
    .send({
      productHandle: 'blue-tee',
      productTitle: 'Blue Tee',
      customerName: 'Avery Stone',
      customerEmail: 'avery@example.com',
      rating: 5,
      comment: 'Great fabric',
      verificationHash: hash,
      ...extra,
    });
}

describe('verified buyer signatures', () => {
  it('rejects a hash made with the publishable key and accepts the store secret', async () => {
    const owner = await makeUser();
    const store = await makeStore(owner);
    const fields = { email: 'avery@example.com', productHandle: 'blue-tee', orderId: '', expires: '' };

    const publicHash = crypto.createHmac('sha256', store.apiKey).update('avery@example.com').digest('hex');
    const forged = await postReview(store, publicHash);
    expect(forged.status).toBe(201);
    expect(forged.body.isVerifiedBuyer).toBe(false);

    const secretHash = signBuyerVerification(store.verificationSecret, fields);
    const trusted = await postReview(store, secretHash, { comment: 'Second visit' });
    expect(trusted.status).toBe(201);
    expect(trusted.body.isVerifiedBuyer).toBe(true);

    const leaked = JSON.stringify(forged.body) + JSON.stringify(trusted.body);
    expect(leaked).not.toContain(store.verificationSecret);

    const ownerView = await request(app).get(`/api/store/${store._id}`).set(auth(owner));
    expect(ownerView.body.data.verificationSecret).toBe(store.verificationSecret);
    expect(ownerView.body.data.apiKey).toBe(store.apiKey);
  });

  it('does not show the secret to staff and keeps the api key on rotate', async () => {
    const owner = await makeUser();
    const staff = await makeUser({
      role: 'staff',
      parentAccount: owner._id,
      userName: 'Staff Person',
      permissions: ['settings'],
    });
    const store = await makeStore(owner);
    const before = store.apiKey;

    const staffView = await request(app).get(`/api/store/${store._id}`).set(auth(staff));
    expect(staffView.status).toBe(200);
    expect(staffView.body.data.verificationSecret).toBeUndefined();

    const rotated = await request(app)
      .post(`/api/store/${store._id}/verification-secret/rotate`)
      .set(auth(owner));
    expect(rotated.status).toBe(200);
    expect(rotated.body.data.verificationSecret).toBeTruthy();
    expect(rotated.body.data.verificationSecret).not.toBe(store.verificationSecret);

    const saved = await (await import('../models/Store.js')).default.findById(store._id).select('+apiKey +verificationSecret');
    expect(saved.apiKey).toBe(before);
    expect(saved.verificationSecret).toBe(rotated.body.data.verificationSecret);
    expect(await Review.countDocuments({ store: store._id })).toBe(0);
  });
});
