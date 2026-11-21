import { describe, expect, it } from 'vitest';
import { app, cookieHeader, makeUser, request } from './helpers.js';

describe('sessions', () => {
  it('returns the same token pair when a refresh cookie is reused inside 30 seconds', async () => {
    const user = await makeUser();
    const login = await request(app).post('/api/users/login').send({
      email: user.email,
      password: 'blueboat7',
    });
    expect(login.status).toBe(200);
    const oldCookie = cookieHeader(login);

    const first = await request(app).post('/api/users/refresh').set('Cookie', oldCookie);
    expect(first.status).toBe(200);
    const second = await request(app).post('/api/users/refresh').set('Cookie', oldCookie);
    expect(second.status).toBe(200);
    expect(second.body.accessToken).toBe(first.body.accessToken);
  });

  it('rejects the access token after logout', async () => {
    const user = await makeUser();
    const login = await request(app).post('/api/users/login').send({
      email: user.email,
      password: 'blueboat7',
    });
    const access = login.body.user.accessToken.token;
    const cookie = cookieHeader(login);

    const logout = await request(app).post('/api/users/logout').set('Cookie', cookie);
    expect(logout.status).toBe(200);

    const billing = await request(app).get('/api/users/billing').set('Authorization', `Bearer ${access}`);
    expect(billing.status).toBe(401);
  });
});
