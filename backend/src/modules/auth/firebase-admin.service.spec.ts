import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { FirebaseAdminService } from './firebase-admin.service';

const mockCert = jest.fn<unknown, [unknown]>((config) => config);
const mockGetApp = jest.fn<unknown, []>();
const mockGetApps = jest.fn<unknown[], []>();
const mockInitializeApp = jest.fn<unknown, [unknown]>();
const mockVerifyIdToken = jest.fn();
const mockGetAuth = jest.fn<
  { verifyIdToken: typeof mockVerifyIdToken },
  [unknown]
>(() => ({
  verifyIdToken: mockVerifyIdToken,
}));

jest.mock('firebase-admin/app', () => ({
  cert: (config: unknown): unknown => mockCert(config),
  getApp: (): unknown => mockGetApp(),
  getApps: (): unknown[] => mockGetApps(),
  initializeApp: (options: unknown): unknown => mockInitializeApp(options),
}));

jest.mock('firebase-admin/auth', () => ({
  getAuth: (app: unknown): { verifyIdToken: typeof mockVerifyIdToken } =>
    mockGetAuth(app),
}));

describe('FirebaseAdminService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetApps.mockReturnValue([]);
    mockInitializeApp.mockReturnValue({ name: '[DEFAULT]' });
    mockVerifyIdToken.mockResolvedValue({ uid: 'user-123' });
  });

  it('does not require firebase environment variables during construction', () => {
    const configService = {
      get: jest.fn(),
    };

    expect(
      () =>
        new FirebaseAdminService(configService as unknown as ConfigService),
    ).not.toThrow();
  });

  it('rejects token verification when firebase admin is not configured', async () => {
    const configService = {
      get: jest.fn().mockReturnValue(undefined),
    };
    const service = new FirebaseAdminService(
      configService as unknown as ConfigService,
    );

    await expect(service.verifyIdToken('token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('ignores FIREBASE_AUTH_EMULATOR_HOST in production and still requires full credentials', async () => {
    const env: Record<string, string> = {
      NODE_ENV: 'production',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_PROJECT_ID: 'demo-finance-control',
    };
    const configService = {
      get: jest.fn((key: string) => env[key]),
    };
    const service = new FirebaseAdminService(
      configService as unknown as ConfigService,
    );

    await expect(service.verifyIdToken('token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('rejects emulator initialization in development when FIREBASE_PROJECT_ID is missing', async () => {
    const env: Record<string, string> = {
      NODE_ENV: 'development',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
    };
    const configService = {
      get: jest.fn((key: string) => env[key]),
    };
    const service = new FirebaseAdminService(
      configService as unknown as ConfigService,
    );

    await expect(service.verifyIdToken('token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('deduplicates concurrent Firebase app initialization on cold start', async () => {
    const env: Record<string, string> = {
      NODE_ENV: 'development',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_PROJECT_ID: 'demo-finance-control',
    };
    const configService = {
      get: jest.fn((key: string) => env[key]),
    };
    const service = new FirebaseAdminService(
      configService as unknown as ConfigService,
    );

    await Promise.all([
      service.verifyIdToken('token-1'),
      service.verifyIdToken('token-2'),
      service.verifyIdToken('token-3'),
    ]);

    expect(mockInitializeApp).toHaveBeenCalledTimes(1);
    expect(mockVerifyIdToken).toHaveBeenCalledTimes(3);
  });

  it('resets cached initialization promise after failure so subsequent requests can retry', async () => {
    const env: Record<string, string> = {
      NODE_ENV: 'development',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_PROJECT_ID: 'demo-finance-control',
    };
    const configService = {
      get: jest.fn((key: string) => env[key]),
    };
    const service = new FirebaseAdminService(
      configService as unknown as ConfigService,
    );

    mockInitializeApp.mockImplementationOnce(() => {
      throw new Error('transient init error');
    });

    await expect(service.verifyIdToken('token-1')).rejects.toThrow(
      'transient init error',
    );

    await expect(service.verifyIdToken('token-2')).resolves.toEqual({
      uid: 'user-123',
    });
    expect(mockInitializeApp).toHaveBeenCalledTimes(2);
  });

  it('enables checkRevoked by default in production and disables in development, respecting FIREBASE_CHECK_REVOKED override', async () => {
    const prodEnv: Record<string, string> = {
      NODE_ENV: 'production',
      FIREBASE_PROJECT_ID: 'prod-project',
      FIREBASE_CLIENT_EMAIL: 'bot@prod-project.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: 'private-key',
    };
    const prodService = new FirebaseAdminService({
      get: jest.fn((key: string) => prodEnv[key]),
    } as unknown as ConfigService);

    await prodService.verifyIdToken('prod-token');
    expect(mockVerifyIdToken).toHaveBeenLastCalledWith('prod-token', true);

    const devEnv: Record<string, string> = {
      NODE_ENV: 'development',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_PROJECT_ID: 'demo-finance-control',
    };
    const devService = new FirebaseAdminService({
      get: jest.fn((key: string) => devEnv[key]),
    } as unknown as ConfigService);

    await devService.verifyIdToken('dev-token');
    expect(mockVerifyIdToken).toHaveBeenLastCalledWith('dev-token', false);

    prodEnv.FIREBASE_CHECK_REVOKED = 'false';
    await prodService.verifyIdToken('override-false');
    expect(mockVerifyIdToken).toHaveBeenLastCalledWith('override-false', false);

    devEnv.FIREBASE_CHECK_REVOKED = 'true';
    await devService.verifyIdToken('override-true');
    expect(mockVerifyIdToken).toHaveBeenLastCalledWith('override-true', true);
  });
});
