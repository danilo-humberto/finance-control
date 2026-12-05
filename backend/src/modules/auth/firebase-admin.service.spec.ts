import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { FirebaseAdminService } from './firebase-admin.service';

describe('FirebaseAdminService', () => {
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
});
