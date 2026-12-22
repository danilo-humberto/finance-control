import {
  type ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import helmet from 'helmet';
import type { Server } from 'node:net';
import request from 'supertest';

import { AppModule } from './../src/app.module';
import { createCorsOriginValidator } from './../src/common/config/cors-options';
import { FirebaseAuthGuard } from './../src/modules/auth/guards/firebase-auth.guard';
import type { AuthenticatedRequest } from './../src/modules/auth/types/authenticated-request';

describe('Health route (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(helmet());
    app.enableCors({
      credentials: true,
      origin: createCorsOriginValidator(['http://localhost:5173']),
    });
    app.useGlobalPipes(
      new ValidationPipe({
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: {
          enableImplicitConversion: true,
        },
        whitelist: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /health returns the API health status', () => {
    const httpServer = app.getHttpServer() as Server;

    return request(httpServer)
      .get('/health')
      .expect(200)
      .expect({
        status: 'ok',
        service: 'finance-control-api',
      });
  });

  it('GET /auth/me without token returns unauthorized', () => {
    const httpServer = app.getHttpServer() as Server;

    return request(httpServer).get('/auth/me').expect(401);
  });

  it('GET /users/me without token returns unauthorized', () => {
    const httpServer = app.getHttpServer() as Server;

    return request(httpServer).get('/users/me').expect(401);
  });

  it('GET /credit-cards without token returns unauthorized', () => {
    const httpServer = app.getHttpServer() as Server;

    return request(httpServer).get('/credit-cards').expect(401);
  });

  it('GET /categories without token returns unauthorized', () => {
    const httpServer = app.getHttpServer() as Server;

    return request(httpServer).get('/categories').expect(401);
  });

  it('GET /transactions without token returns unauthorized', () => {
    const httpServer = app.getHttpServer() as Server;

    return request(httpServer).get('/transactions').expect(401);
  });

  it('GET /health returns security headers from helmet', () => {
    const httpServer = app.getHttpServer() as Server;

    return request(httpServer)
      .get('/health')
      .expect(200)
      .expect('x-content-type-options', 'nosniff');
  });

  it('rejects requests from disallowed CORS origins with 403 Forbidden', () => {
    const httpServer = app.getHttpServer() as Server;

    return request(httpServer)
      .get('/health')
      .set('Origin', 'https://evil.example.com')
      .expect(403);
  });

  it('GET /invoices without token returns unauthorized', () => {
    const httpServer = app.getHttpServer() as Server;

    return request(httpServer).get('/invoices').expect(401);
  });

  it('GET /recurring-transactions without token returns unauthorized', () => {
    const httpServer = app.getHttpServer() as Server;

    return request(httpServer).get('/recurring-transactions').expect(401);
  });
});

describe('Security & UUID validation (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(FirebaseAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
          req.user = {
            id: '11111111-1111-4111-8111-111111111111',
            firebaseUid: 'test-uid',
            email: 'test@example.com',
            name: 'Test User',
            photoUrl: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: {
          enableImplicitConversion: true,
        },
        whitelist: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('rejects invalid UUID params on /categories/:id and /credit-cards/:id with 400', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer).get('/categories/not-a-uuid').expect(400);
    await request(httpServer).patch('/categories/not-a-uuid').send({}).expect(400);
    await request(httpServer).delete('/categories/not-a-uuid').expect(400);

    await request(httpServer).get('/credit-cards/not-a-uuid').expect(400);
    await request(httpServer).patch('/credit-cards/not-a-uuid').send({}).expect(400);
    await request(httpServer).delete('/credit-cards/not-a-uuid').expect(400);

    await request(httpServer).get('/recurring-transactions/not-a-uuid').expect(400);
    await request(httpServer)
      .patch('/recurring-transactions/not-a-uuid')
      .send({})
      .expect(400);
    await request(httpServer)
      .delete('/recurring-transactions/not-a-uuid')
      .expect(400);
  });

  it('rejects monetary amounts that overflow Decimal(12,2) with 400 Bad Request', async () => {
    const httpServer = app.getHttpServer() as Server;
    const validUuid = '22222222-2222-4222-8222-222222222222';

    await request(httpServer)
      .post('/transactions')
      .send({
        categoryId: validUuid,
        description: 'Overflow test',
        amount: 10_000_000_000,
        transactionType: 'EXPENSE',
        paymentMethod: 'PIX',
        purchaseDate: '2026-04-10',
      })
      .expect(400);

    await request(httpServer)
      .post('/recurring-transactions')
      .send({
        categoryId: validUuid,
        description: 'Recurring overflow test',
        amount: 10_000_000_000,
        transactionType: 'EXPENSE',
        paymentMethod: 'PIX',
        billingDay: 10,
        startDate: '2026-04-10T12:00:00.000Z',
      })
      .expect(400);

    await request(httpServer)
      .post('/credit-cards')
      .send({
        name: 'Overflow Card',
        limitAmount: 10_000_000_000,
        closingDay: 10,
        dueDay: 17,
      })
      .expect(400);
  });
});
