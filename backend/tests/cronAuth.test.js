import { describe, expect, it } from 'vitest';
import { app, makeStore, makeUser, request } from './helpers.js';
import Store from '../models/Store.js';
import User from '../models/User.js';

describe('cron authentication', () => {
  it('rejects a spoofed Vercel header and a query secret', async () => {
    const header = await request(app).post('/api/cron/campaigns').set('x-vercel-cron', '1');
    expect(header.status).toBe(401);
    const query = await request(app).get('/api/cron/campaigns?secret=test-cron-secret');
    expect(query.status).toBe(401);
    const ok = await request(app)
      .post('/api/cron/campaigns')
      .set('Authorization', 'Bearer test-cron-secret');
    expect(ok.status).toBe(200);
  });

  it('purges stores that were soft-deleted more than 30 days ago', async () => {
    const owner = await makeUser();
    const store = await makeStore(owner);
    await Store.updateOne(
      { _id: store._id },
      { isDeleted: true, status: 'deleted', isActive: false, deletedAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000) }
    );
    const denied = await request(app).post('/api/cron/purge').set('x-vercel-cron', '1');
    expect(denied.status).toBe(401);
    expect(await Store.findById(store._id)).toBeTruthy();

    const purged = await request(app)
      .post('/api/cron/purge')
      .set('Authorization', 'Bearer test-cron-secret');
    expect(purged.status).toBe(200);
    expect(purged.body.stores).toBe(1);
    expect(await Store.findById(store._id)).toBeNull();
  });

  it('moves a live store to trash when its owner record is gone', async () => {
    const owner = await makeUser();
    const store = await makeStore(owner, { storeName: 'Personal Portfolio' });
    await User.deleteOne({ _id: owner._id });

    const purged = await request(app)
      .post('/api/cron/purge')
      .set('Authorization', 'Bearer test-cron-secret');
    expect(purged.status).toBe(200);
    expect(purged.body.orphans).toBe(1);

    const saved = await Store.findById(store._id);
    expect(saved.isDeleted).toBe(true);
    expect(saved.status).toBe('deleted');
    expect(saved.isActive).toBe(false);
  });
});
