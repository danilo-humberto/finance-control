import {
  CategoryType,
  InstallmentStatus,
  PaymentMethod,
  Prisma,
  PrismaClient,
  TransactionType,
} from '@prisma/client';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const prisma = new PrismaClient();

const ALLOWED_LOCAL_DB_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  'postgres',
]);
const ALLOWED_LOCAL_EMULATOR_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  'firebase-auth-emulator',
]);

function assertSafeLocalDatabase(): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Abortado: prisma/seed.ts nao pode rodar com NODE_ENV=production.',
    );
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('Abortado: DATABASE_URL nao esta definida.');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new Error('Abortado: DATABASE_URL invalida.');
  }

  if (!ALLOWED_LOCAL_DB_HOSTS.has(parsedUrl.hostname)) {
    throw new Error(
      `Abortado para proteger producao: host "${parsedUrl.hostname}" nao e local (use localhost, 127.0.0.1 ou postgres no Docker).`,
    );
  }
}

async function ensureLocalEmulatorUser(params: {
  uid: string;
  email: string;
  password: string;
  displayName: string;
}): Promise<boolean> {
  const emulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST?.trim();
  if (!emulatorHost) {
    return false;
  }

  let parsedEmulator: URL;
  try {
    parsedEmulator = new URL(`http://${emulatorHost}`);
  } catch {
    throw new Error(
      `Abortado: FIREBASE_AUTH_EMULATOR_HOST invalido ("${emulatorHost}").`,
    );
  }

  if (!ALLOWED_LOCAL_EMULATOR_HOSTS.has(parsedEmulator.hostname)) {
    throw new Error(
      `Abortado para proteger producao: emulador "${parsedEmulator.hostname}" nao e local.`,
    );
  }

  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() || 'demo-finance-control';
  const existingApp = getApps().find((app) => app.name === 'seed-emulator');
  const app =
    existingApp ?? initializeApp({ projectId }, 'seed-emulator');
  const auth = getAuth(app);

  try {
    await auth.getUser(params.uid);
    await auth.updateUser(params.uid, {
      email: params.email,
      password: params.password,
      displayName: params.displayName,
      emailVerified: true,
    });
    return true;
  } catch (error: unknown) {
    const code =
      error && typeof error === 'object'
        ? (error as { code?: unknown }).code
        : undefined;
    if (code !== 'auth/user-not-found') {
      throw error;
    }
  }

  try {
    const existingByEmail = await auth.getUserByEmail(params.email);
    await auth.deleteUser(existingByEmail.uid);
  } catch (error: unknown) {
    const code =
      error && typeof error === 'object'
        ? (error as { code?: unknown }).code
        : undefined;
    if (code !== 'auth/user-not-found') {
      throw error;
    }
  }

  await auth.createUser({
    uid: params.uid,
    email: params.email,
    password: params.password,
    displayName: params.displayName,
    emailVerified: true,
  });

  return true;
}

function toMoneyDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value).toDecimalPlaces(
    2,
    Prisma.Decimal.ROUND_HALF_UP,
  );
}

function clampDayToMonth(day: number, month: number, year: number): number {
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Math.min(day, lastDayOfMonth);
}

function addMonths(
  baseYear: number,
  baseMonth: number,
  offset: number,
): { year: number; month: number } {
  const zeroBased = baseYear * 12 + (baseMonth - 1) + offset;
  const year = Math.floor(zeroBased / 12);
  const month = (zeroBased % 12) + 1;
  return { year, month };
}

function makeUtcDate(year: number, month: number, day: number): Date {
  const safeDay = clampDayToMonth(day, month, year);
  return new Date(Date.UTC(year, month - 1, safeDay));
}

function calculateInvoiceCycle(
  purchaseDate: Date,
  closingDay: number,
  dueDay: number,
): { month: number; year: number } {
  const day = purchaseDate.getUTCDate();
  const purchaseMonth = purchaseDate.getUTCMonth() + 1;
  const purchaseYear = purchaseDate.getUTCFullYear();

  let invoiceMonth = purchaseMonth;
  let invoiceYear = purchaseYear;

  if (day >= closingDay) {
    invoiceMonth += 1;
    if (invoiceMonth > 12) {
      invoiceMonth = 1;
      invoiceYear += 1;
    }
  }

  if (dueDay < closingDay) {
    invoiceMonth += 1;
    if (invoiceMonth > 12) {
      invoiceMonth = 1;
      invoiceYear += 1;
    }
  }

  return { month: invoiceMonth, year: invoiceYear };
}

function isInvoiceInPast(
  invoiceYear: number,
  invoiceMonth: number,
  currentYear: number,
  currentMonth: number,
): boolean {
  return (
    invoiceYear < currentYear ||
    (invoiceYear === currentYear && invoiceMonth < currentMonth)
  );
}

function buildInstallments(params: {
  userId: string;
  creditCardId: string;
  amount: Prisma.Decimal;
  installmentsCount: number;
  invoiceStartMonth: number;
  invoiceStartYear: number;
  currentYear: number;
  currentMonth: number;
}): Prisma.InstallmentCreateWithoutTransactionInput[] {
  const totalCents = params.amount.mul(100).toNumber();
  const baseCents = Math.trunc(totalCents / params.installmentsCount);
  const remainingCents = totalCents - baseCents * params.installmentsCount;

  return Array.from({ length: params.installmentsCount }, (_, index) => {
    const installmentCents =
      index === params.installmentsCount - 1
        ? baseCents + remainingCents
        : baseCents;
    const invoiceDate = addMonths(
      params.invoiceStartYear,
      params.invoiceStartMonth,
      index,
    );
    const status = isInvoiceInPast(
      invoiceDate.year,
      invoiceDate.month,
      params.currentYear,
      params.currentMonth,
    )
      ? InstallmentStatus.PAID
      : InstallmentStatus.OPEN;

    return {
      user: { connect: { id: params.userId } },
      creditCard: { connect: { id: params.creditCardId } },
      amount: new Prisma.Decimal(installmentCents).div(100),
      installmentNumber: index + 1,
      totalInstallments: params.installmentsCount,
      invoiceMonth: invoiceDate.month,
      invoiceYear: invoiceDate.year,
      status,
    };
  });
}

async function main(): Promise<void> {
  assertSafeLocalDatabase();

  const shouldReset = process.argv.includes('--reset');
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  const mockFirebaseUid = process.env.SEED_USER_FIREBASE_UID ?? 'dev-mock-uid';
  const mockEmail = process.env.SEED_USER_EMAIL ?? 'dev@financecontrol.local';
  const mockPassword = process.env.SEED_USER_PASSWORD ?? 'dev123456';
  const mockName = process.env.SEED_USER_NAME ?? 'Usuário Mock Local';

  const emulatorSynced = await ensureLocalEmulatorUser({
    uid: mockFirebaseUid,
    email: mockEmail,
    password: mockPassword,
    displayName: mockName,
  });

  if (emulatorSynced) {
    console.log(
      `Conta local garantida no Firebase Auth Emulator: ${mockEmail} (senha: ${mockPassword}, uid: ${mockFirebaseUid})`,
    );
  }

  const user = await prisma.user.upsert({
    where: { firebaseUid: mockFirebaseUid },
    update: { name: mockName, email: mockEmail },
    create: {
      firebaseUid: mockFirebaseUid,
      email: mockEmail,
      name: mockName,
      photoUrl: null,
    },
  });

  const existingCardsCount = await prisma.creditCard.count({
    where: { userId: user.id },
  });
  const existingCategoriesCount = await prisma.category.count({
    where: { userId: user.id },
  });

  if ((existingCardsCount > 0 || existingCategoriesCount > 0) && !shouldReset) {
    console.log(
      `Dados mock ja existem para ${user.email} (${existingCardsCount} cartoes, ${existingCategoriesCount} categorias).`,
    );
    console.log(
      'Use "npm run db:seed:local:reset" para limpar e recriar os dados locais.',
    );
    return;
  }

  if (shouldReset) {
    await prisma.installment.deleteMany({ where: { userId: user.id } });
    await prisma.transaction.deleteMany({ where: { userId: user.id } });
    await prisma.recurringTransaction.deleteMany({ where: { userId: user.id } });
    await prisma.category.deleteMany({
      where: { userId: user.id, parentId: { not: null } },
    });
    await prisma.category.deleteMany({ where: { userId: user.id } });
    await prisma.creditCard.deleteMany({ where: { userId: user.id } });
    console.log(`Dados anteriores de ${user.email} removidos (--reset).`);
  }

  // 1. Cartoes de credito (exatamente 2)
  const nubank = await prisma.creditCard.create({
    data: {
      userId: user.id,
      name: 'Nubank Ultravioleta',
      lastFourDigits: '4821',
      limitAmount: toMoneyDecimal(12000),
      closingDay: 10,
      dueDay: 17,
      color: '#7c3aed',
      isActive: true,
    },
  });

  const itau = await prisma.creditCard.create({
    data: {
      userId: user.id,
      name: 'Itaú Personnalité Black',
      lastFourDigits: '9134',
      limitAmount: toMoneyDecimal(8500),
      closingDay: 20,
      dueDay: 27,
      color: '#2563eb',
      isActive: true,
    },
  });

  // 2. Categorias pai (8: 6 despesas + 2 receitas) e Subcategorias (16)
  const categoryDefinitions = [
    {
      key: 'alimentacao',
      name: 'Alimentação',
      icon: 'Utensils',
      color: '#f59e0b',
      type: CategoryType.EXPENSE,
      subcategories: [
        { key: 'supermercado', name: 'Supermercado' },
        { key: 'restaurantes', name: 'Restaurantes' },
        { key: 'delivery', name: 'Delivery' },
      ],
    },
    {
      key: 'moradia',
      name: 'Moradia',
      icon: 'Home',
      color: '#2563eb',
      type: CategoryType.EXPENSE,
      subcategories: [
        { key: 'aluguel', name: 'Aluguel' },
        { key: 'energia', name: 'Energia Elétrica' },
        { key: 'internet', name: 'Internet Fibra' },
      ],
    },
    {
      key: 'transporte',
      name: 'Transporte',
      icon: 'Car',
      color: '#06b6d4',
      type: CategoryType.EXPENSE,
      subcategories: [
        { key: 'combustivel', name: 'Combustível' },
        { key: 'uber', name: 'Uber e Apps' },
      ],
    },
    {
      key: 'lazer',
      name: 'Lazer e Viagens',
      icon: 'Plane',
      color: '#7c3aed',
      type: CategoryType.EXPENSE,
      subcategories: [
        { key: 'cinema', name: 'Cinema e Eventos' },
        { key: 'viagens', name: 'Passeios e Viagens' },
      ],
    },
    {
      key: 'saude',
      name: 'Saúde',
      icon: 'Heart',
      color: '#ef4444',
      type: CategoryType.EXPENSE,
      subcategories: [
        { key: 'farmacia', name: 'Farmácia' },
        { key: 'academia', name: 'Academia' },
      ],
    },
    {
      key: 'assinaturas',
      name: 'Assinaturas e Serviços',
      icon: 'ShoppingBag',
      color: '#f43f5e',
      type: CategoryType.EXPENSE,
      subcategories: [
        { key: 'streaming', name: 'Streaming' },
        { key: 'cloud', name: 'Software e Cloud' },
      ],
    },
    {
      key: 'salario',
      name: 'Salário',
      icon: 'DollarSign',
      color: '#22c55e',
      type: CategoryType.INCOME,
      subcategories: [],
    },
    {
      key: 'freelance',
      name: 'Freelance e Extras',
      icon: 'Gift',
      color: '#eab308',
      type: CategoryType.INCOME,
      subcategories: [
        { key: 'consultoria', name: 'Consultoria' },
        { key: 'projetosWeb', name: 'Projetos Web' },
      ],
    },
  ] as const;

  const categories: Record<string, string> = {};
  const subcategories: Record<string, string> = {};

  for (const def of categoryDefinitions) {
    const parent = await prisma.category.create({
      data: {
        userId: user.id,
        name: def.name,
        icon: def.icon,
        color: def.color,
        type: def.type,
        parentId: null,
      },
    });
    categories[def.key] = parent.id;

    for (const sub of def.subcategories) {
      const child = await prisma.category.create({
        data: {
          userId: user.id,
          name: sub.name,
          icon: def.icon,
          color: def.color,
          type: def.type,
          parentId: parent.id,
        },
      });
      subcategories[sub.key] = child.id;
    }
  }

  // 3. Recorrencias (6) + materializacao de 12 meses a partir de 2 meses atras
  const recurringStart = addMonths(currentYear, currentMonth, -2);
  const recurringDefinitions = [
    {
      description: 'Netflix Padrão',
      amount: 55.9,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: nubank,
      categoryId: categories.assinaturas,
      subcategoryId: subcategories.streaming,
      billingDay: 5,
      notes: 'Plano padrao mensal',
    },
    {
      description: 'Spotify Duo',
      amount: 27.9,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: nubank,
      categoryId: categories.assinaturas,
      subcategoryId: subcategories.streaming,
      billingDay: 8,
      notes: 'Assinatura musica',
    },
    {
      description: 'iCloud+ e Google One',
      amount: 34.9,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: itau,
      categoryId: categories.assinaturas,
      subcategoryId: subcategories.cloud,
      billingDay: 12,
      notes: 'Backup em nuvem',
    },
    {
      description: 'Academia Smart Fit',
      amount: 139.9,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: itau,
      categoryId: categories.saude,
      subcategoryId: subcategories.academia,
      billingDay: 15,
      notes: 'Plano Black mensal',
    },
    {
      description: 'Internet Fibra 500Mb',
      amount: 119.9,
      paymentMethod: PaymentMethod.PIX,
      creditCard: null,
      categoryId: categories.moradia,
      subcategoryId: subcategories.internet,
      billingDay: 10,
      notes: 'Fatura mensal fibra optica',
    },
    {
      description: 'Aluguel Apartamento',
      amount: 1850.0,
      paymentMethod: PaymentMethod.PIX,
      creditCard: null,
      categoryId: categories.moradia,
      subcategoryId: subcategories.aluguel,
      billingDay: 5,
      notes: 'Transferencia mensal aluguel',
    },
  ];

  let materializedRecurringTxCount = 0;

  for (const item of recurringDefinitions) {
    const startDate = makeUtcDate(
      recurringStart.year,
      recurringStart.month,
      item.billingDay,
    );
    const amountDecimal = toMoneyDecimal(item.amount);

    const recurring = await prisma.recurringTransaction.create({
      data: {
        userId: user.id,
        creditCardId: item.creditCard?.id ?? null,
        categoryId: item.categoryId,
        subcategoryId: item.subcategoryId,
        description: item.description,
        amount: amountDecimal,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: item.paymentMethod,
        billingDay: item.billingDay,
        startDate,
        endDate: null,
        isActive: true,
        notes: item.notes,
      },
    });

    for (let i = 0; i < 12; i++) {
      const target = addMonths(recurringStart.year, recurringStart.month, i);
      const purchaseDate = makeUtcDate(
        target.year,
        target.month,
        item.billingDay,
      );

      let invoiceMonth = target.month;
      let invoiceYear = target.year;

      if (item.paymentMethod === PaymentMethod.CREDIT_CARD && item.creditCard) {
        const cycle = calculateInvoiceCycle(
          purchaseDate,
          item.creditCard.closingDay,
          item.creditCard.dueDay,
        );
        invoiceMonth = cycle.month;
        invoiceYear = cycle.year;
      }

      const installmentStatus = isInvoiceInPast(
        invoiceYear,
        invoiceMonth,
        currentYear,
        currentMonth,
      )
        ? InstallmentStatus.PAID
        : InstallmentStatus.OPEN;

      await prisma.transaction.create({
        data: {
          userId: user.id,
          creditCardId: item.creditCard?.id ?? null,
          categoryId: item.categoryId,
          subcategoryId: item.subcategoryId,
          recurringTransactionId: recurring.id,
          description: item.description,
          amount: amountDecimal,
          transactionType: TransactionType.EXPENSE,
          paymentMethod: item.paymentMethod,
          purchaseDate,
          installmentsCount: 1,
          invoiceStartMonth: invoiceMonth,
          invoiceStartYear: invoiceYear,
          notes: item.notes,
          installments:
            item.paymentMethod === PaymentMethod.CREDIT_CARD && item.creditCard
              ? {
                  create: [
                    {
                      userId: user.id,
                      creditCardId: item.creditCard.id,
                      amount: amountDecimal,
                      installmentNumber: 1,
                      totalInstallments: 1,
                      invoiceMonth,
                      invoiceYear,
                      status: installmentStatus,
                    },
                  ],
                }
              : undefined,
        },
      });
      materializedRecurringTxCount += 1;
    }
  }

  // 4. Transacoes avulsas e parceladas (28 transacoes nos meses -2, -1 e 0)
  type SeedTransactionInput = {
    monthOffset: number;
    day: number;
    description: string;
    amount: number;
    transactionType: TransactionType;
    paymentMethod: PaymentMethod;
    creditCard?: typeof nubank;
    categoryId: string;
    subcategoryId?: string;
    installmentsCount?: number;
    notes?: string;
  };

  const singleTransactions: SeedTransactionInput[] = [
    // Receitas (PIX — nunca cartao de credito)
    {
      monthOffset: -2,
      day: 5,
      description: 'Salário Mensal',
      amount: 7200.0,
      transactionType: TransactionType.INCOME,
      paymentMethod: PaymentMethod.PIX,
      categoryId: categories.salario,
      notes: 'Pagamento mensal empresa',
    },
    {
      monthOffset: -2,
      day: 18,
      description: 'Projeto Landing Page',
      amount: 1850.0,
      transactionType: TransactionType.INCOME,
      paymentMethod: PaymentMethod.PIX,
      categoryId: categories.freelance,
      subcategoryId: subcategories.projetosWeb,
      notes: 'Entrega de site institucional',
    },
    {
      monthOffset: -1,
      day: 5,
      description: 'Salário Mensal',
      amount: 7200.0,
      transactionType: TransactionType.INCOME,
      paymentMethod: PaymentMethod.PIX,
      categoryId: categories.salario,
      notes: 'Pagamento mensal empresa',
    },
    {
      monthOffset: -1,
      day: 22,
      description: 'Consultoria Front-end',
      amount: 1200.0,
      transactionType: TransactionType.INCOME,
      paymentMethod: PaymentMethod.PIX,
      categoryId: categories.freelance,
      subcategoryId: subcategories.consultoria,
      notes: 'Revisao de performance React',
    },
    {
      monthOffset: 0,
      day: 2,
      description: 'Salário Mensal',
      amount: 7500.0,
      transactionType: TransactionType.INCOME,
      paymentMethod: PaymentMethod.PIX,
      categoryId: categories.salario,
      notes: 'Pagamento mensal com reajuste',
    },
    {
      monthOffset: 0,
      day: 4,
      description: 'Bônus Projeto Entregue',
      amount: 1500.0,
      transactionType: TransactionType.INCOME,
      paymentMethod: PaymentMethod.PIX,
      categoryId: categories.freelance,
      subcategoryId: subcategories.projetosWeb,
      notes: 'Projeto extra finalizado',
    },

    // Despesas fora do cartao (PIX, DEBIT, CASH)
    {
      monthOffset: -2,
      day: 12,
      description: 'Conta de Energia Neoenergia',
      amount: 218.4,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.PIX,
      categoryId: categories.moradia,
      subcategoryId: subcategories.energia,
    },
    {
      monthOffset: -1,
      day: 12,
      description: 'Conta de Energia Neoenergia',
      amount: 234.75,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.PIX,
      categoryId: categories.moradia,
      subcategoryId: subcategories.energia,
    },
    {
      monthOffset: 0,
      day: 3,
      description: 'Conta de Energia Neoenergia',
      amount: 226.1,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.PIX,
      categoryId: categories.moradia,
      subcategoryId: subcategories.energia,
    },
    {
      monthOffset: -1,
      day: 9,
      description: 'Feira de Frutas e Verduras',
      amount: 92.5,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CASH,
      categoryId: categories.alimentacao,
      subcategoryId: subcategories.supermercado,
    },
    {
      monthOffset: 0,
      day: 4,
      description: 'Feira Orgânica da Semana',
      amount: 84.0,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CASH,
      categoryId: categories.alimentacao,
      subcategoryId: subcategories.supermercado,
    },
    {
      monthOffset: -1,
      day: 16,
      description: 'Abastecimento Posto Shell',
      amount: 245.0,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.DEBIT,
      categoryId: categories.transporte,
      subcategoryId: subcategories.combustivel,
    },
    {
      monthOffset: 0,
      day: 2,
      description: 'Abastecimento Posto Ipiranga',
      amount: 260.0,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.DEBIT,
      categoryId: categories.transporte,
      subcategoryId: subcategories.combustivel,
    },
    {
      monthOffset: 0,
      day: 3,
      description: 'Padaria e Café da Manhã',
      amount: 46.8,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.DEBIT,
      categoryId: categories.alimentacao,
      subcategoryId: subcategories.restaurantes,
    },

    // Compras parceladas no cartao de credito (Nubank e Itau)
    {
      monthOffset: -2,
      day: 4,
      description: 'Notebook Dell Inspiron',
      amount: 4299.9,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: nubank,
      categoryId: categories.assinaturas,
      subcategoryId: subcategories.cloud,
      installmentsCount: 10,
      notes: 'Equipamento de trabalho parcelado em 10x',
    },
    {
      monthOffset: -1,
      day: 8,
      description: 'Monitor Ultrawide 29"',
      amount: 1380.0,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: itau,
      categoryId: categories.moradia,
      installmentsCount: 6,
      notes: 'Setup home office',
    },
    {
      monthOffset: -1,
      day: 6,
      description: 'Passagem Aérea Recife',
      amount: 1140.0,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: nubank,
      categoryId: categories.lazer,
      subcategoryId: subcategories.viagens,
      installmentsCount: 4,
      notes: 'Viagem fim de ano',
    },
    {
      monthOffset: 0,
      day: 2,
      description: 'Tênis de Corrida Asics',
      amount: 540.0,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: itau,
      categoryId: categories.saude,
      subcategoryId: subcategories.academia,
      installmentsCount: 3,
    },
    {
      monthOffset: 0,
      day: 4,
      description: 'Fone Bluetooth Noise Cancelling',
      amount: 780.0,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: nubank,
      categoryId: categories.lazer,
      subcategoryId: subcategories.cinema,
      installmentsCount: 6,
    },

    // Compras a vista (1x) no cartao de credito nos meses -2, -1 e 0
    {
      monthOffset: -2,
      day: 7,
      description: 'Supermercado Assaí',
      amount: 612.35,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: nubank,
      categoryId: categories.alimentacao,
      subcategoryId: subcategories.supermercado,
    },
    {
      monthOffset: -2,
      day: 14,
      description: 'Drogaria São Paulo',
      amount: 134.8,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: itau,
      categoryId: categories.saude,
      subcategoryId: subcategories.farmacia,
    },
    {
      monthOffset: -1,
      day: 5,
      description: 'Supermercado Carrefour',
      amount: 589.2,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: nubank,
      categoryId: categories.alimentacao,
      subcategoryId: subcategories.supermercado,
    },
    {
      monthOffset: -1,
      day: 11,
      description: 'Jantar Restaurante Nordestino',
      amount: 186.5,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: itau,
      categoryId: categories.alimentacao,
      subcategoryId: subcategories.restaurantes,
    },
    {
      monthOffset: -1,
      day: 17,
      description: 'Corridas Uber da Semana',
      amount: 118.4,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: itau,
      categoryId: categories.transporte,
      subcategoryId: subcategories.uber,
    },
    {
      monthOffset: 0,
      day: 1,
      description: 'Supermercado Mateus',
      amount: 645.9,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: nubank,
      categoryId: categories.alimentacao,
      subcategoryId: subcategories.supermercado,
    },
    {
      monthOffset: 0,
      day: 2,
      description: 'iFood Pedido Almoço',
      amount: 74.9,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: nubank,
      categoryId: categories.alimentacao,
      subcategoryId: subcategories.delivery,
    },
    {
      monthOffset: 0,
      day: 3,
      description: 'Ingressos Cinema IMAX',
      amount: 112.0,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: itau,
      categoryId: categories.lazer,
      subcategoryId: subcategories.cinema,
    },
    {
      monthOffset: 0,
      day: 4,
      description: 'Farmácia Pague Menos',
      amount: 148.6,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: itau,
      categoryId: categories.saude,
      subcategoryId: subcategories.farmacia,
    },
    {
      monthOffset: 0,
      day: 5,
      description: 'Uber Aeroporto',
      amount: 67.5,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      creditCard: nubank,
      categoryId: categories.transporte,
      subcategoryId: subcategories.uber,
    },
  ];

  for (const tx of singleTransactions) {
    const targetMonth = addMonths(currentYear, currentMonth, tx.monthOffset);
    const purchaseDate = makeUtcDate(targetMonth.year, targetMonth.month, tx.day);
    const amountDecimal = toMoneyDecimal(tx.amount);
    const isCreditCard = tx.paymentMethod === PaymentMethod.CREDIT_CARD;
    const installmentsCount = isCreditCard ? (tx.installmentsCount ?? 1) : 1;

    let invoiceStartMonth: number | null = null;
    let invoiceStartYear: number | null = null;

    if (isCreditCard && tx.creditCard) {
      const cycle = calculateInvoiceCycle(
        purchaseDate,
        tx.creditCard.closingDay,
        tx.creditCard.dueDay,
      );
      invoiceStartMonth = cycle.month;
      invoiceStartYear = cycle.year;
    }

    await prisma.transaction.create({
      data: {
        userId: user.id,
        creditCardId: tx.creditCard?.id ?? null,
        categoryId: tx.categoryId,
        subcategoryId: tx.subcategoryId ?? null,
        description: tx.description,
        amount: amountDecimal,
        transactionType: tx.transactionType,
        paymentMethod: tx.paymentMethod,
        purchaseDate,
        installmentsCount,
        invoiceStartMonth,
        invoiceStartYear,
        notes: tx.notes ?? null,
        installments:
          isCreditCard &&
          tx.creditCard &&
          invoiceStartMonth !== null &&
          invoiceStartYear !== null
            ? {
                create: buildInstallments({
                  userId: user.id,
                  creditCardId: tx.creditCard.id,
                  amount: amountDecimal,
                  installmentsCount,
                  invoiceStartMonth,
                  invoiceStartYear,
                  currentYear,
                  currentMonth,
                }),
              }
            : undefined,
      },
    });
  }

  const [cardsCount, catsCount, subcatsCount, recCount, txCount, instCount] =
    await Promise.all([
      prisma.creditCard.count({ where: { userId: user.id } }),
      prisma.category.count({ where: { userId: user.id, parentId: null } }),
      prisma.category.count({ where: { userId: user.id, parentId: { not: null } } }),
      prisma.recurringTransaction.count({ where: { userId: user.id } }),
      prisma.transaction.count({ where: { userId: user.id } }),
      prisma.installment.count({ where: { userId: user.id } }),
    ]);

  console.log('Seed local concluido com sucesso!');
  console.log(`- Usuario ficticio: ${user.name} <${user.email}> (uid: ${user.firebaseUid})`);
  console.log(`- Cartoes de credito: ${cardsCount}`);
  console.log(`- Categorias pai: ${catsCount} | Subcategorias: ${subcatsCount}`);
  console.log(`- Recorrencias: ${recCount} (${materializedRecurringTxCount} ocorrencias materializadas)`);
  console.log(`- Transacoes totais: ${txCount} (avulsas/parceladas: ${singleTransactions.length})`);
  console.log(`- Parcelas (Installments): ${instCount}`);
}

main()
  .catch((error: unknown) => {
    console.error('Erro ao executar seed local:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
