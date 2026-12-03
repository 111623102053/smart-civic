import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

/**
 * End-to-end API tests.
 *
 * Prerequisites:
 *   DATABASE_URL points at a PostgreSQL database with the schema pushed and
 *   demo data seeded (`npm run db:setup`). Run with `npm run test:e2e -w @smartcivic/api`.
 */
describe('SMART CIVIC API (e2e)', () => {
  let app: INestApplication;
  let citizenToken: string;
  let adminToken: string;
  let workerToken: string;

  const login = async (email: string, password: string, role: string) => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password, role })
      .expect(201);
    return response.body;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: false,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    const citizen = await login('citizen@smartcivic.gov', 'Citizen@123', 'CITIZEN');
    const admin = await login('admin@smartcivic.gov', 'Admin@123', 'ADMIN');
    const worker = await login('worker@smartcivic.gov', 'Worker@123', 'WORKER');
    citizenToken = citizen.accessToken;
    adminToken = admin.accessToken;
    workerToken = worker.accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('health and public data', () => {
    it('reports service health without authentication', async () => {
      const response = await request(app.getHttpServer()).get('/api/health').expect(200);
      expect(response.body).toMatchObject({ status: 'ok', service: 'smart-civic-api' });
      expect(Date.parse(response.body.timestamp)).not.toBeNaN();
    });

    it('serves the public analytics dashboard', async () => {
      const response = await request(app.getHttpServer()).get('/api/analytics/public').expect(200);
      expect(response.body).toHaveProperty('totals');
      expect(response.body.totals.total).toBeGreaterThan(0);
      expect(Array.isArray(response.body.statusDistribution)).toBe(true);
      expect(Array.isArray(response.body.categoryStats)).toBe(true);
      expect(Array.isArray(response.body.departmentStats)).toBe(true);
      expect(Array.isArray(response.body.monthlyTrend)).toBe(true);
    });

    it('serves public complaint tracking by tracking ID', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/complaints/track/SC-26-1001')
        .expect(200);
      expect(response.body).toMatchObject({ trackingId: 'SC-26-1001' });
      expect(Array.isArray(response.body.statusHistory)).toBe(true);
    });

    it('returns 404 for an unknown tracking ID', async () => {
      await request(app.getHttpServer()).get('/api/complaints/track/SC-26-NOTFOUND').expect(404);
    });

    it('validates nearby-map coordinates', async () => {
      await request(app.getHttpServer()).get('/api/complaints/nearby?lat=abc&lng=80').expect(400);
      const response = await request(app.getHttpServer())
        .get('/api/complaints/nearby?lat=13.0827&lng=80.2707&radius=5&limit=5')
        .expect(200);
      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeLessThanOrEqual(5);
    });
  });

  describe('authentication and RBAC', () => {
    it('rejects invalid credentials', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'citizen@smartcivic.gov', password: 'wrong-password', role: 'CITIZEN' })
        .expect(401);
    });

    it('rejects signing in through the wrong role portal', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'admin@smartcivic.gov', password: 'Admin@123', role: 'CITIZEN' })
        .expect(403);
      expect(response.body.message).toMatch(/registered as admin/i);
    });

    it('returns the authenticated profile', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${citizenToken}`)
        .expect(200);
      expect(response.body).toMatchObject({ email: 'citizen@smartcivic.gov', role: 'CITIZEN' });
      expect(response.body.passwordHash).toBeUndefined();
    });

    it('requires a token for protected routes', async () => {
      await request(app.getHttpServer()).get('/api/complaints').expect(401);
    });

    it('blocks citizens from administrator endpoints', async () => {
      await request(app.getHttpServer())
        .get('/api/users')
        .set('Authorization', `Bearer ${citizenToken}`)
        .expect(403);
    });

    it('allows administrators to list users', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/users?limit=2')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.meta.limit).toBe(2);
    });

    it('rotates refresh tokens and rejects reuse', async () => {
      const session = await login('citizen@smartcivic.gov', 'Citizen@123', 'CITIZEN');
      const rotated = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: session.refreshToken })
        .expect(201);
      expect(rotated.body.accessToken).toBeTruthy();
      expect(rotated.body.refreshToken).not.toBe(session.refreshToken);

      await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: session.refreshToken })
        .expect(401);
    });

    it('validates registration payloads', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/register/CITIZEN')
        .send({ email: 'not-an-email', password: 'short' })
        .expect(400);
    });
  });

  describe('complaint access scoping', () => {
    it('returns only the signed-in citizen’s complaints', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/complaints?limit=100')
        .set('Authorization', `Bearer ${citizenToken}`)
        .expect(200);
      expect(response.body.data.length).toBeGreaterThan(0);
      for (const complaint of response.body.data) {
        expect(complaint.reportedBy.email).toBe('citizen@smartcivic.gov');
      }
    });

    it('returns only tasks assigned to the field worker', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/complaints?limit=100')
        .set('Authorization', `Bearer ${workerToken}`)
        .expect(200);
      expect(response.body.data.length).toBeGreaterThan(0);
      for (const complaint of response.body.data) {
        expect(complaint.assignedWorkerId).toBeTruthy();
        expect(complaint.assignedWorker?.email).toBe('worker@smartcivic.gov');
      }
    });

    it('prevents workers from reviewing and resolving completion', async () => {
      const list = await request(app.getHttpServer())
        .get('/api/complaints?limit=1')
        .set('Authorization', `Bearer ${workerToken}`)
        .expect(200);
      const complaintId = list.body.data[0].id;

      await request(app.getHttpServer())
        .patch(`/api/complaints/${complaintId}/review`)
        .set('Authorization', `Bearer ${workerToken}`)
        .send({ approve: true, resolutionNote: 'Worker should not be able to do this.' })
        .expect(403);
    });
  });
});
