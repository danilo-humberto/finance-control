import {
  ArgumentsHost,
  BadRequestException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import {
  HttpExceptionFilter,
  type StandardErrorResponse,
} from './http-exception.filter';

function createArgumentsHost(path = '/test'): {
  host: ArgumentsHost;
  json: jest.Mock<void, [StandardErrorResponse]>;
  status: jest.Mock<{ json: jest.Mock<void, [StandardErrorResponse]> }, [number]>;
} {
  const json = jest.fn<void, [StandardErrorResponse]>();
  const status = jest.fn<
    { json: jest.Mock<void, [StandardErrorResponse]> },
    [number]
  >(() => ({
    json,
  }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({
        status,
      }),
      getRequest: () => ({
        url: path,
      }),
    }),
  } as unknown as ArgumentsHost;

  return {
    host,
    json,
    status,
  };
}

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();
  let consoleErrorSpy: jest.SpiedFunction<typeof console.error>;

  beforeEach(() => {
    consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('formats known HTTP exceptions', () => {
    const { host, json, status } = createArgumentsHost('/auth/me');

    filter.catch(
      new UnauthorizedException('Authorization token is required.'),
      host,
    );

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: 'UNAUTHORIZED',
        message: 'Authorization token is required.',
        path: '/auth/me',
      }) as StandardErrorResponse,
    );
  });

  it('keeps validation details in a standard response', () => {
    const { json, host, status } = createArgumentsHost('/transactions');

    filter.catch(
      new BadRequestException([
        'amount must not be less than 0.01',
        'categoryId must be a UUID',
      ]),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        code: 'BAD_REQUEST',
        message:
          'amount must not be less than 0.01 categoryId must be a UUID',
        details: [
          'amount must not be less than 0.01',
          'categoryId must be a UUID',
        ],
      }) as StandardErrorResponse,
    );
  });

  it('does not expose unknown exception messages', () => {
    const { json, host, status } = createArgumentsHost('/credit-cards');

    filter.catch(new Error('database password leaked'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error.',
        path: '/credit-cards',
      }) as StandardErrorResponse,
    );
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[HttpExceptionFilter] Unhandled exception',
      expect.objectContaining({
        path: '/credit-cards',
        name: 'Error',
        message: 'database [REDACTED] leaked',
      }) as Record<string, unknown>,
    );
    expect(JSON.stringify(consoleErrorSpy.mock.calls)).not.toContain(
      'database password leaked',
    );
  });

  it('does not expose custom internal server exception messages', () => {
    const { json, host, status } = createArgumentsHost('/settings');

    filter.catch(new InternalServerErrorException('database failed'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error.',
      }) as StandardErrorResponse,
    );
  });

  it('maps Prisma P2002 unique constraint error to 409 Conflict', () => {
    const { json, host, status } = createArgumentsHost('/users');
    const error = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed on email',
      { code: 'P2002', clientVersion: '6.19.3' },
    );

    filter.catch(error, host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 409,
        code: 'CONFLICT',
        message: 'A record with these unique values already exists.',
        path: '/users',
      }) as StandardErrorResponse,
    );
  });

  it('maps Prisma P2003 foreign key constraint error to 409 Conflict', () => {
    const { json, host, status } = createArgumentsHost('/credit-cards/1');
    const error = new Prisma.PrismaClientKnownRequestError(
      'Foreign key constraint failed',
      { code: 'P2003', clientVersion: '6.19.3' },
    );

    filter.catch(error, host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 409,
        code: 'CONFLICT',
        message: 'Operation violates a related record constraint.',
        path: '/credit-cards/1',
      }) as StandardErrorResponse,
    );
  });

  it('maps Prisma P2023 invalid format error to 400 Bad Request', () => {
    const { json, host, status } = createArgumentsHost('/categories/bad');
    const error = new Prisma.PrismaClientKnownRequestError(
      'Inconsistent column data: Error creating UUID',
      { code: 'P2023', clientVersion: '6.19.3' },
    );

    filter.catch(error, host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        code: 'BAD_REQUEST',
        message: 'Invalid identifier or data format.',
        path: '/categories/bad',
      }) as StandardErrorResponse,
    );
  });

  it('maps Prisma P2025 not found error to 404 Not Found', () => {
    const { json, host, status } = createArgumentsHost('/transactions/1');
    const error = new Prisma.PrismaClientKnownRequestError(
      'Record to delete does not exist.',
      { code: 'P2025', clientVersion: '6.19.3' },
    );

    filter.catch(error, host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Requested resource was not found.',
        path: '/transactions/1',
      }) as StandardErrorResponse,
    );
  });

  it('falls back to 500 without exposing internals for unmapped Prisma error codes', () => {
    const { json, host, status } = createArgumentsHost('/transactions');
    const error = new Prisma.PrismaClientKnownRequestError(
      'Can not reach database server',
      { code: 'P1001', clientVersion: '6.19.3' },
    );

    filter.catch(error, host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error.',
        path: '/transactions',
      }) as StandardErrorResponse,
    );
  });
});
