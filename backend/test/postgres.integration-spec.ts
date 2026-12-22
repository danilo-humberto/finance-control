import {
  ConflictException,
  type ExecutionContext,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  CategoryType,
  InstallmentStatus,
  PaymentMethod,
  Prisma,
  TransactionType,
  type User,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:net';
import request from 'supertest';

import { AppModule } from './../src/app.module';
import { FirebaseAdminService } from './../src/modules/auth/firebase-admin.service';
import { FirebaseAuthGuard } from './../src/modules/auth/guards/firebase-auth.guard';
import type { AuthenticatedRequest } from './../src/modules/auth/types/authenticated-request';
import { CreditCardsService } from './../src/modules/credit-cards/credit-cards.service';
import { InvoicesService } from './../src/modules/invoices/invoices.service';
import { RecurringTransactionsService } from './../src/modules/recurring-transactions/recurring-transactions.service';
import { TransactionsService } from './../src/modules/transactions/transactions.service';
import { PrismaService } from './../src/prisma/prisma.service';

const ALLOWED_LOCAL_DB_HOSTS = new Set(['localhost', '127.0.0.1', 'postgres']);

function assertLocalDatabaseUrl(): void {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is not defined. Run integration tests via `npm run test:integration` with backend/.env.local.',
    );
  }

  const parsedUrl = new URL(databaseUrl);

  if (!ALLOWED_LOCAL_DB_HOSTS.has(parsedUrl.hostname)) {
    throw new Error(
      `Refusing to run PostgreSQL integration tests against non-local host "${parsedUrl.hostname}".`,
    );
  }
}

function createFailingDelegate<T extends object>(
  delegate: T,
  methodName: keyof T,
  errorMessage: string,
): T {
  return new Proxy(delegate, {
    get(target, prop, receiver): unknown {
      if (prop === methodName) {
        return () => Promise.reject(new Error(errorMessage));
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

function spyNextInteractiveTransaction(
  prismaService: PrismaService,
  wrapTx: (tx: Prisma.TransactionClient) => Prisma.TransactionClient,
): jest.SpyInstance {
  const originalTransaction = prismaService.$transaction.bind(
    prismaService,
  ) as <T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ) => Promise<T>;

  return jest.spyOn(prismaService, '$transaction').mockImplementationOnce((
    arg: unknown,
  ) => {
    if (typeof arg === 'function') {
      const callback = arg as (
        tx: Prisma.TransactionClient,
      ) => Promise<unknown>;
      return originalTransaction((tx) => callback(wrapTx(tx)));
    }
    throw new Error('Expected interactive transaction callback.');
  });
}

describe('PostgreSQL integration suite', () => {
  let app: INestApplication;
  let prismaService: PrismaService;
  let transactionsService: TransactionsService;
  let recurringTransactionsService: RecurringTransactionsService;
  let creditCardsService: CreditCardsService;
  let invoicesService: InvoicesService;

  let testUser: User;
  let expenseCategoryId: string;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    assertLocalDatabaseUrl();

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(FirebaseAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
          req.user = testUser;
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

    prismaService = app.get(PrismaService);
    transactionsService = app.get(TransactionsService);
    recurringTransactionsService = app.get(RecurringTransactionsService);
    creditCardsService = app.get(CreditCardsService);
    invoicesService = app.get(InvoicesService);

    const runId = randomUUID();
    testUser = await prismaService.user.create({
      data: {
        firebaseUid: `it-pg-${runId}`,
        email: `it-pg-${runId}@local.test`,
        name: 'Integration Test User',
      },
    });
    createdUserIds.push(testUser.id);

    const category = await prismaService.category.create({
      data: {
        userId: testUser.id,
        name: 'Integration Expenses',
        type: CategoryType.EXPENSE,
      },
    });
    expenseCategoryId = category.id;
  }, 30_000);

  afterAll(async () => {
    if (prismaService && createdUserIds.length > 0) {
      await prismaService.user.deleteMany({
        where: {
          id: {
            in: createdUserIds,
          },
        },
      });
    }

    await app?.close();
  });

  it('rolls back TransactionsService.update atomically in PostgreSQL when installment recreation fails', async () => {
    const card = await creditCardsService.create(testUser.id, {
      name: 'Rollback Card',
      limitAmount: 2000,
      closingDay: 10,
      dueDay: 17,
    });

    const created = await transactionsService.create(testUser.id, {
      creditCardId: card.id,
      categoryId: expenseCategoryId,
      description: 'Compra Original 3x',
      amount: 300,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      purchaseDate: new Date('2026-04-05T12:00:00.000Z'),
      installmentsCount: 3,
      invoiceStartMonth: 4,
      invoiceStartYear: 2026,
    });

    const transactionSpy = spyNextInteractiveTransaction(
      prismaService,
      (tx) =>
        new Proxy(tx, {
          get(target, prop, receiver): unknown {
            if (prop === 'transaction') {
              return new Proxy(target.transaction, {
                get(txTarget, txProp, txReceiver): unknown {
                  if (txProp === 'update') {
                    return async (
                      args: Prisma.TransactionUpdateArgs,
                    ): Promise<never> => {
                      await txTarget.update(args);
                      throw new Error('Simulated failure after transaction update');
                    };
                  }
                  return Reflect.get(txTarget, txProp, txReceiver);
                },
              });
            }
            return Reflect.get(target, prop, receiver);
          },
        }),
    );

    await expect(
      transactionsService.update(testUser.id, created.id, {
        description: 'Compra Alterada Que Deve Sofrer Rollback',
        amount: 600,
        installmentsCount: 6,
      }),
    ).rejects.toThrow('Simulated failure after transaction update');

    transactionSpy.mockRestore();

    const persistedTransaction = await prismaService.transaction.findUnique({
      where: { id: created.id },
      include: { installments: { orderBy: { installmentNumber: 'asc' } } },
    });

    expect(persistedTransaction).not.toBeNull();
    expect(persistedTransaction?.description).toBe('Compra Original 3x');
    expect(Number(persistedTransaction?.amount)).toBe(300);
    expect(persistedTransaction?.installments).toHaveLength(3);
    expect(
      persistedTransaction?.installments.map((item) => Number(item.amount)),
    ).toEqual([100, 100, 100]);
  });

  it('rolls back RecurringTransactionsService.create atomically when occurrence materialization fails', async () => {
    const uniqueDescription = `Assinatura Rollback ${randomUUID()}`;
    const transactionSpy = spyNextInteractiveTransaction(
      prismaService,
      (tx) =>
        new Proxy(tx, {
          get(target, prop, receiver): unknown {
            if (prop === 'transaction') {
              return createFailingDelegate(
                target.transaction,
                'createMany',
                'Simulated occurrence write failure',
              );
            }
            return Reflect.get(target, prop, receiver);
          },
        }),
    );

    await expect(
      recurringTransactionsService.create(testUser.id, {
        categoryId: expenseCategoryId,
        description: uniqueDescription,
        amount: 49.9,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.PIX,
        billingDay: 10,
        startDate: new Date('2026-04-10T12:00:00.000Z'),
      }),
    ).rejects.toThrow('Simulated occurrence write failure');

    transactionSpy.mockRestore();

    const orphanCount = await prismaService.recurringTransaction.count({
      where: {
        userId: testUser.id,
        description: uniqueDescription,
      },
    });
    expect(orphanCount).toBe(0);
  });

  it('clamps closingDay=31 and billingDay=31 in February without colliding with March', async () => {
    const card = await creditCardsService.create(testUser.id, {
      name: 'February Clamp Card',
      limitAmount: 5000,
      closingDay: 31,
      dueDay: 5,
    });

    const recurring = await recurringTransactionsService.create(testUser.id, {
      creditCardId: card.id,
      categoryId: expenseCategoryId,
      description: 'Assinatura Dia 31',
      amount: 79.9,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      billingDay: 31,
      startDate: new Date('2026-01-31T12:00:00.000Z'),
      endDate: new Date('2026-04-30T12:00:00.000Z'),
    });

    const materializedTransactions = await prismaService.transaction.findMany({
      where: {
        userId: testUser.id,
        recurringTransactionId: recurring.id,
      },
      include: {
        installments: true,
      },
      orderBy: {
        purchaseDate: 'asc',
      },
    });

    expect(materializedTransactions).toHaveLength(4);
    expect(
      materializedTransactions.map((tx) => ({
        date: tx.purchaseDate.toISOString().slice(0, 10),
        invoiceMonth: tx.invoiceStartMonth,
        invoiceYear: tx.invoiceStartYear,
        installmentsCount: tx.installments.length,
      })),
    ).toEqual([
      {
        date: '2026-01-31',
        invoiceMonth: 3,
        invoiceYear: 2026,
        installmentsCount: 1,
      },
      {
        date: '2026-02-28',
        invoiceMonth: 4,
        invoiceYear: 2026,
        installmentsCount: 1,
      },
      {
        date: '2026-03-31',
        invoiceMonth: 5,
        invoiceYear: 2026,
        installmentsCount: 1,
      },
      {
        date: '2026-04-30',
        invoiceMonth: 6,
        invoiceYear: 2026,
        installmentsCount: 1,
      },
    ]);
  });

  it('computes real committed credit limit from OPEN installments across future months and blocks deleting linked cards or paid transactions', async () => {
    const card = await creditCardsService.create(testUser.id, {
      name: 'Limit Real Card',
      limitAmount: 1000,
      closingDay: 10,
      dueDay: 17,
    });

    const purchase = await transactionsService.create(testUser.id, {
      creditCardId: card.id,
      categoryId: expenseCategoryId,
      description: 'Notebook Parcelado',
      amount: 300,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      purchaseDate: new Date('2026-05-02T12:00:00.000Z'),
      installmentsCount: 3,
      invoiceStartMonth: 5,
      invoiceStartYear: 2026,
    });

    const cardBeforePayment = await creditCardsService.findOne(
      testUser.id,
      card.id,
    );
    expect(cardBeforePayment.usedLimit).toBe(300);
    expect(cardBeforePayment.availableLimit).toBe(700);

    const installments = await prismaService.installment.findMany({
      where: { transactionId: purchase.id },
      orderBy: { installmentNumber: 'asc' },
    });
    expect(installments).toHaveLength(3);

    await invoicesService.payInstallment(testUser.id, installments[0].id);

    const cardAfterPay = await creditCardsService.findOne(testUser.id, card.id);
    expect(cardAfterPay.usedLimit).toBe(200);
    expect(cardAfterPay.availableLimit).toBe(800);

    await expect(
      transactionsService.remove(testUser.id, purchase.id),
    ).rejects.toThrow();

    await invoicesService.cancelInstallment(testUser.id, installments[1].id);

    const cardsList = await creditCardsService.findAll(testUser.id);
    const listedCard = cardsList.find((item) => item.id === card.id);
    expect(listedCard?.usedLimit).toBe(100);
    expect(listedCard?.availableLimit).toBe(900);

    await expect(
      creditCardsService.remove(testUser.id, card.id),
    ).rejects.toBeInstanceOf(ConflictException);

    const installmentStatuses = await prismaService.installment.findMany({
      where: { transactionId: purchase.id },
      orderBy: { installmentNumber: 'asc' },
    });
    expect(installmentStatuses.map((item) => item.status)).toEqual([
      InstallmentStatus.PAID,
      InstallmentStatus.CANCELED,
      InstallmentStatus.OPEN,
    ]);
  });

  it('handles concurrent first login in FirebaseAuthGuard without P2002 race condition', async () => {
    const concurrentUid = `it-concurrent-${randomUUID()}`;
    const concurrentEmail = `it-concurrent-${randomUUID()}@local.test`;

    const mockFirebaseAdmin = {
      verifyIdToken: jest.fn().mockResolvedValue({
        uid: concurrentUid,
        email: concurrentEmail,
        name: 'Concurrent User',
      }),
    } as unknown as FirebaseAdminService;

    const guard = new FirebaseAuthGuard(mockFirebaseAdmin, prismaService);

    const createContext = (): {
      context: ExecutionContext;
      req: AuthenticatedRequest;
    } => {
      const req = {
        headers: {
          authorization: 'Bearer concurrent-first-login-token',
        },
      } as unknown as AuthenticatedRequest;

      const context = {
        switchToHttp: () => ({
          getRequest: () => req,
        }),
      } as unknown as ExecutionContext;

      return { context, req };
    };

    const requests = Array.from({ length: 5 }, () => createContext());
    const results = await Promise.all(
      requests.map(({ context }) => guard.canActivate(context)),
    );

    expect(results).toEqual([true, true, true, true, true]);

    const resolvedIds = requests.map(({ req }) => req.user?.id);
    expect(resolvedIds.every((id) => typeof id === 'string' && id.length > 0)).toBe(
      true,
    );
    expect(new Set(resolvedIds).size).toBe(1);

    const persistedCount = await prismaService.user.count({
      where: { firebaseUid: concurrentUid },
    });
    expect(persistedCount).toBe(1);

    if (resolvedIds[0]) {
      createdUserIds.push(resolvedIds[0]);
    }
  });

  it('validates HTTP ParseUUIDPipe, Decimal overflow and /recurring-transactions CRUD against PostgreSQL', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer)
      .get('/recurring-transactions/invalid-uuid')
      .expect(400);

    await request(httpServer)
      .post('/transactions')
      .send({
        categoryId: expenseCategoryId,
        description: 'Valor estourando Decimal',
        amount: 10_000_000_000,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.PIX,
        purchaseDate: '2026-04-10',
      })
      .expect(400);

    const createResponse = await request(httpServer)
      .post('/recurring-transactions')
      .send({
        categoryId: expenseCategoryId,
        description: 'Internet Fibra E2E',
        amount: 120.5,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.PIX,
        billingDay: 15,
        startDate: '2026-04-15T12:00:00.000Z',
        endDate: '2026-06-15T12:00:00.000Z',
      })
      .expect(201);

    const createdRecurring = createResponse.body as {
      id: string;
      description: string;
      amount: number;
    };
    expect(createdRecurring.id).toBeDefined();
    expect(createdRecurring.description).toBe('Internet Fibra E2E');
    expect(createdRecurring.amount).toBe(120.5);

    const listResponse = await request(httpServer)
      .get('/recurring-transactions')
      .expect(200);
    const listBody = listResponse.body as Array<{ id: string }>;
    expect(listBody.some((item) => item.id === createdRecurring.id)).toBe(true);

    const updateResponse = await request(httpServer)
      .patch(`/recurring-transactions/${createdRecurring.id}`)
      .send({
        description: 'Internet Fibra Atualizada',
        amount: 139.9,
      })
      .expect(200);

    const updatedRecurring = updateResponse.body as {
      description: string;
      amount: number;
    };
    expect(updatedRecurring.description).toBe('Internet Fibra Atualizada');
    expect(updatedRecurring.amount).toBe(139.9);

    await request(httpServer)
      .delete(
        `/recurring-transactions/${createdRecurring.id}?includeCurrentMonth=true`,
      )
      .expect(200);

    await request(httpServer)
      .get(`/recurring-transactions/${createdRecurring.id}`)
      .expect(404);
  });
});
