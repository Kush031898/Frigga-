import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';

function signPayload(payload, options = {}) {
  return jwt.sign(payload, env.jwtSecret, options);
}

describe('JWT middleware sub claim regression tests', () => {
  it.each([
    ['missing sub', { role: 'member' }],
    ['empty string sub', { sub: '', role: 'member' }],
    ['whitespace-only sub', { sub: '   ', role: 'member' }],
    ['null sub', { sub: null, role: 'member' }],
    ['numeric sub', { sub: 12345, role: 'member' }],
    ['object sub', { sub: { id: '507f1f77bcf86cd799439011' }, role: 'member' }],
    ['non-ObjectId string sub', { sub: 'not-a-valid-object-id', role: 'member' }]
  ])('rejects token with %s (401 INVALID_TOKEN)', async (_label, payload) => {
    const token = signPayload(payload);

    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(401);
    expect(meRes.body.success).toBe(false);
    expect(meRes.body.error.code).toBe('INVALID_TOKEN');

    const projRes = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${token}`);
    expect(projRes.status).toBe(401);
    expect(projRes.body.error.code).toBe('INVALID_TOKEN');
  });

  it('still rejects expired tokens with TOKEN_EXPIRED', async () => {
    const token = signPayload(
      { sub: '507f1f77bcf86cd799439011', role: 'member' },
      { expiresIn: -10 }
    );
    const res = await request(app).get('/api/projects').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('accepts a valid token with a 24-hex ObjectId sub claim', async () => {
    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Auth Tester',
      email: 'authtester@example.com',
      password: 'Password123!'
    });
    expect(registerRes.status).toBe(201);

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${registerRes.body.data.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('authtester@example.com');
  });
});
