// The only tests that go through the real Express app (supertest), so they check the routes, the cookie
// check and the standard error format together. No database is touched, because both requests are
// turned away before they get that far.

const request = require('supertest');
const app = require('../src/app');

test('GET /api/auth/me without a session answers 401 in the standard error format', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
});

test('POST /api/auth/register with a bad email answers 400', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'nope', password: 'a-long-password' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_INPUT');
});
