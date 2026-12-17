import 'reflect-metadata';

import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { PaymentMethod, TransactionType } from '@prisma/client';

import { CreateCategoryDto } from '../../modules/categories/dto/create-category.dto';
import { UpdateCategoryDto } from '../../modules/categories/dto/update-category.dto';
import { CreateCreditCardDto } from '../../modules/credit-cards/dto/create-credit-card.dto';
import { UpdateCreditCardDto } from '../../modules/credit-cards/dto/update-credit-card.dto';
import { CreateRecurringTransactionDto } from '../../modules/recurring-transactions/dto/create-recurring-transaction.dto';
import { DeleteRecurringTransactionDto } from '../../modules/recurring-transactions/dto/delete-recurring-transaction.dto';
import { QueryRecurringTransactionsDto } from '../../modules/recurring-transactions/dto/query-recurring-transactions.dto';
import { UpdateRecurringTransactionDto } from '../../modules/recurring-transactions/dto/update-recurring-transaction.dto';
import { CreateTransactionDto } from '../../modules/transactions/dto/create-transaction.dto';
import { UpdateTransactionDto } from '../../modules/transactions/dto/update-transaction.dto';
import {
  MAX_COLOR_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_ICON_LENGTH,
  MAX_LAST_FOUR_DIGITS_LENGTH,
  MAX_MONETARY_AMOUNT,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
} from './validation.constants';

const VALID_UUID = '33333333-3333-4333-8333-333333333333';

function createGlobalValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: {
      enableImplicitConversion: true,
    },
    whitelist: true,
  });
}

async function transformAndValidate<T>(
  metatype: new () => T,
  payload: Record<string, unknown>,
  type: 'body' | 'query' = 'body',
): Promise<T> {
  const pipe = createGlobalValidationPipe();

  return pipe.transform(payload, {
    type,
    metatype,
  }) as Promise<T>;
}

describe('DTO Hardening with global ValidationPipe', () => {
  describe('boolean normalization under enableImplicitConversion', () => {
    it('converts string "false" to boolean false on CreditCard and Recurring DTOs', async () => {
      const createCard = await transformAndValidate(CreateCreditCardDto, {
        name: 'Nubank',
        limitAmount: 1000,
        closingDay: 5,
        dueDay: 12,
        isActive: 'false',
      });
      const updateCard = await transformAndValidate(UpdateCreditCardDto, {
        isActive: 'false',
      });
      const updateRecurring = await transformAndValidate(
        UpdateRecurringTransactionDto,
        {
          isActive: 'false',
        },
      );
      const queryRecurring = await transformAndValidate(
        QueryRecurringTransactionsDto,
        { isActive: 'false' },
        'query',
      );
      const deleteRecurring = await transformAndValidate(
        DeleteRecurringTransactionDto,
        { includeCurrentMonth: 'false' },
        'query',
      );

      expect(createCard.isActive).toBe(false);
      expect(updateCard.isActive).toBe(false);
      expect(updateRecurring.isActive).toBe(false);
      expect(queryRecurring.isActive).toBe(false);
      expect(deleteRecurring.includeCurrentMonth).toBe(false);
    });

    it('rejects invalid boolean strings instead of silently coercing to true', async () => {
      await expect(
        transformAndValidate(UpdateCreditCardDto, { isActive: 'invalid' }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(
          QueryRecurringTransactionsDto,
          { isActive: 'maybe' },
          'query',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(
          DeleteRecurringTransactionDto,
          { includeCurrentMonth: 'nope' },
          'query',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('monetary amount upper bound', () => {
    it('accepts MAX_MONETARY_AMOUNT and rejects overflow on Transaction and Recurring DTOs', async () => {
      const validTx = await transformAndValidate(CreateTransactionDto, {
        categoryId: VALID_UUID,
        description: 'Imóvel',
        amount: MAX_MONETARY_AMOUNT,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.PIX,
        purchaseDate: '2026-12-08',
      });
      expect(validTx.amount).toBe(MAX_MONETARY_AMOUNT);

      await expect(
        transformAndValidate(CreateTransactionDto, {
          categoryId: VALID_UUID,
          description: 'Overflow',
          amount: MAX_MONETARY_AMOUNT + 0.01,
          transactionType: TransactionType.EXPENSE,
          paymentMethod: PaymentMethod.PIX,
          purchaseDate: '2026-12-08',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(UpdateTransactionDto, {
          amount: MAX_MONETARY_AMOUNT + 1,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(CreateRecurringTransactionDto, {
          categoryId: VALID_UUID,
          description: 'Overflow',
          amount: MAX_MONETARY_AMOUNT + 0.01,
          billingDay: 10,
          startDate: '2026-12-01',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(UpdateRecurringTransactionDto, {
          amount: MAX_MONETARY_AMOUNT + 1,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('non-empty updates and string length bounds', () => {
    it('rejects empty name or description in Update DTOs', async () => {
      await expect(
        transformAndValidate(UpdateCategoryDto, { name: '' }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(UpdateCreditCardDto, { name: '' }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(UpdateTransactionDto, { description: '' }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(UpdateRecurringTransactionDto, { description: '' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('enforces max lengths across Category, CreditCard, Transaction and Recurring DTOs', async () => {
      await expect(
        transformAndValidate(CreateCategoryDto, {
          name: 'a'.repeat(MAX_NAME_LENGTH + 1),
          type: 'EXPENSE',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(UpdateCategoryDto, {
          icon: 'i'.repeat(MAX_ICON_LENGTH + 1),
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(UpdateCategoryDto, {
          color: 'c'.repeat(MAX_COLOR_LENGTH + 1),
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(CreateCreditCardDto, {
          name: 'Nubank',
          lastFourDigits: '1'.repeat(MAX_LAST_FOUR_DIGITS_LENGTH + 1),
          limitAmount: 1000,
          closingDay: 5,
          dueDay: 10,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(CreateTransactionDto, {
          categoryId: VALID_UUID,
          description: 'd'.repeat(MAX_DESCRIPTION_LENGTH + 1),
          amount: 50,
          transactionType: TransactionType.EXPENSE,
          paymentMethod: PaymentMethod.PIX,
          purchaseDate: '2026-12-08',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(UpdateTransactionDto, {
          notes: 'n'.repeat(MAX_NOTES_LENGTH + 1),
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        transformAndValidate(CreateRecurringTransactionDto, {
          categoryId: VALID_UUID,
          description: 'Valid',
          amount: 50,
          billingDay: 10,
          startDate: '2026-12-01',
          notes: 'n'.repeat(MAX_NOTES_LENGTH + 1),
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
