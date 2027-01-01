import { describe, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { apiLimiter } from '../../src/middlewares/rateLimiter.js';

const API_LIMIT = 200;

const buildApp = () => {
  const app = express();
  app.use('/api/', apiLimiter);
  app.get('/api/v1/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/v1/ping', (_req, res) => res.json({ ok: true }));
  return app;
};

describe('apiLimiter — health check', () => {
  it('Không tính health check vào hạn mức API', async () => {
    const app = buildApp();

    for (let index = 0; index < API_LIMIT + 5; index += 1) {
      await request(app).get('/api/v1/health').expect(200);
    }

    await request(app).get('/api/v1/ping').expect(200);
  });
});
