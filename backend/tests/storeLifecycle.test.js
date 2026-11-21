import { describe, expect, it } from 'vitest';
import { app, auth, makeStore, makeUser, request } from './helpers.js';
import Store from '../models/Store.js';

describe('store suspension and embed keys', () => {
  it('stops an owner from clearing a platform suspension', async () => {
    const admin = await makeUser({ role: 'admin', userName: 'Platform Admin' });
    const owner = await makeUser();
    const store = await makeStore(owner);
    await Store.updateOne({ _id: store._id }, { status: 'suspended', isActive: false, suspendedByPlatform: true });

    const res = await request(app)
      .patch(`/api/store/${store._id}/status`)
      .set(auth(owner))
      .send({ status: 'live' });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/suspended by the platform/i);

    const saved = await Store.findById(store._id);
    expect(saved.status).toBe('suspended');
    expect(admin.role).toBe('admin');
  });

  it('keeps the same api key across suspend and activate', async () => {
    const admin = await makeUser({ role: 'admin', userName: 'Platform Admin' });
    const owner = await makeUser();
    const store = await makeStore(owner);
    const original = store.apiKey;

    const suspended = await request(app)
      .patch(`/api/admin/store/${store._id}/status`)
      .set(auth(admin))
      .send({ status: 'suspended' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.apiKey).toBe(original);
    expect(suspended.body.data.status).toBe('suspended');

    const blocked = await request(app)
      .get('/api/public/products/blue-tee/reviews')
      .set('x-api-key', original);
    expect(blocked.status).toBe(401);

    const activated = await request(app)
      .patch(`/api/admin/store/${store._id}/status`)
      .set(auth(admin))
      .send({ status: 'live' });
    expect(activated.status).toBe(200);
    expect(activated.body.data.apiKey).toBe(original);

    const live = await request(app)
      .get('/api/public/products/blue-tee/reviews')
      .set('x-api-key', original);
    expect(live.status).toBe(200);
  });
});
