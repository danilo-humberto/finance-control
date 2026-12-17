import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { App } from 'firebase-admin/app';
import type { DecodedIdToken } from 'firebase-admin/auth';

@Injectable()
export class FirebaseAdminService {
  private firebaseAppPromise: Promise<App> | null = null;

  constructor(private readonly configService: ConfigService) {}

  async verifyIdToken(token: string): Promise<DecodedIdToken> {
    const firebaseApp = await this.getFirebaseApp();
    const { getAuth } = await import('firebase-admin/auth');

    return getAuth(firebaseApp).verifyIdToken(token, this.shouldCheckRevoked());
  }

  private shouldCheckRevoked(): boolean {
    const configured = this.configService
      .get<string>('FIREBASE_CHECK_REVOKED')
      ?.trim()
      .toLowerCase();

    if (configured === 'true') {
      return true;
    }

    if (configured === 'false') {
      return false;
    }

    return this.configService.get<string>('NODE_ENV') === 'production';
  }

  private getFirebaseApp(): Promise<App> {
    if (!this.firebaseAppPromise) {
      this.firebaseAppPromise = this.initializeFirebaseApp().catch((error) => {
        this.firebaseAppPromise = null;
        throw error;
      });
    }

    return this.firebaseAppPromise;
  }

  private async initializeFirebaseApp(): Promise<App> {
    const emulatorProjectId = this.getEmulatorProjectId();
    const firebaseConfig = emulatorProjectId ? null : this.getFirebaseConfig();
    const { cert, getApp, getApps, initializeApp } = await import(
      'firebase-admin/app'
    );

    if (getApps().length > 0) {
      return getApp();
    }

    if (emulatorProjectId) {
      return initializeApp({
        projectId: emulatorProjectId,
      });
    }

    return initializeApp({
      credential: cert(firebaseConfig!),
    });
  }

  private getEmulatorProjectId(): string | null {
    const nodeEnv = this.configService.get<string>('NODE_ENV');
    const emulatorHost = this.configService
      .get<string>('FIREBASE_AUTH_EMULATOR_HOST')
      ?.trim();

    if (nodeEnv === 'production' || !emulatorHost) {
      return null;
    }

    const projectId = this.configService
      .get<string>('FIREBASE_PROJECT_ID')
      ?.trim();

    if (!projectId) {
      throw new ServiceUnavailableException(
        'Firebase authentication service is not configured.',
      );
    }

    return projectId;
  }

  private getFirebaseConfig(): {
    projectId: string;
    clientEmail: string;
    privateKey: string;
  } {
    const projectId = this.configService.get<string>('FIREBASE_PROJECT_ID');
    const clientEmail = this.configService.get<string>('FIREBASE_CLIENT_EMAIL');
    const privateKey = this.configService
      .get<string>('FIREBASE_PRIVATE_KEY')
      ?.replace(/\\n/g, '\n');

    if (!projectId || !clientEmail || !privateKey) {
      throw new ServiceUnavailableException(
        'Firebase authentication service is not configured.',
      );
    }

    return {
      projectId,
      clientEmail,
      privateKey,
    };
  }
}
