import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';

const { users, categories } = vi.hoisted(() => ({
  users: new Map<string, any>(),
  categories: [] as any[],
}));

vi.mock('../db.js', () => {
  const fake: any = {
    user: {
      findUnique: async ({ where }: any) => users.get(where.email ?? where.id) ?? null,
      create: async ({ data }: any) => {
        const user = {
          id: globalThis.crypto.randomUUID(),
          email: data.email,
          passwordHash: data.passwordHash,
          createdAt: new Date(),
        };
        users.set(user.id, user);
        users.set(user.email, user);
        return user;
      },
    },
    category: {
      createMany: async ({ data }: any) => {
        for (const item of data) categories.push({ id: globalThis.crypto.randomUUID(), ...item });
        return { count: data.length };
      },
    },
  };
  fake.$transaction = async (callback: any) => callback(fake);
  return { prisma: fake };
});

beforeEach(() => {
  users.clear();
  categories.length = 0;
});

describe('auth routes', () => {
  it('registers a user, seeds 9 default categories and sets an httpOnly cookie', async () => {
    const response = await request(createApp())
      .post('/api/auth/register')
      .send({ email: 'NEW@Example.com', password: 'StrongPass123' })
      .expect(201);

    expect(response.body.email).toBe('new@example.com');
    expect(categories).toHaveLength(9);
    expect([...users.values()][0].passwordHash).not.toBe('StrongPass123');
    expect(response.headers['set-cookie'][0]).toMatch(/fintrack_token=/);
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
  });

  it('rejects a duplicate email and a short password', async () => {
    const app = createApp();
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'same@example.com', password: 'StrongPass123' })
      .expect(201);
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'same@example.com', password: 'StrongPass123' })
      .expect(409);
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'short@example.com', password: '123' })
      .expect(400);
  });

  it('logs in with the same response for wrong password and unknown email', async () => {
    const app = createApp();
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'login@example.com', password: 'StrongPass123' })
      .expect(201);

    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'login@example.com', password: 'WrongPass123' })
      .expect(401);
    const missing = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'StrongPass123' })
      .expect(401);
    expect(wrong.body.error).toBe(missing.body.error);

    await request(app)
      .post('/api/auth/login')
      .send({ email: 'login@example.com', password: 'StrongPass123' })
      .expect(200)
      .expect((res) => expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i));
  });

  it('protects /me and accepts a real cookie', async () => {
    const app = createApp();
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'me@example.com', password: 'StrongPass123' })
      .expect(201);

    await request(app).get('/api/auth/me').expect(401);
    const agent = request.agent(app);
    await agent
      .post('/api/auth/login')
      .send({ email: 'me@example.com', password: 'StrongPass123' })
      .expect(200);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.email).toBe('me@example.com');

    await request(app).get('/api/auth/me').set('Cookie', 'fintrack_token=tampered').expect(401);
    await agent.post('/api/auth/logout').expect(200);
  });
});
