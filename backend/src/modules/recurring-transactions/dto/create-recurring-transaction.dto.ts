import { PaymentMethod, TransactionType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  MAX_DESCRIPTION_LENGTH,
  MAX_MONETARY_AMOUNT,
  MAX_NOTES_LENGTH,
} from '../../../common/validation/validation.constants';

export class CreateRecurringTransactionDto {
  @IsUUID()
  @IsOptional()
  creditCardId?: string;

  @IsUUID()
  categoryId!: string;

  @IsUUID()
  @IsOptional()
  subcategoryId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_DESCRIPTION_LENGTH)
  description!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_MONETARY_AMOUNT)
  amount!: number;

  @IsEnum(TransactionType)
  @IsOptional()
  transactionType?: TransactionType = TransactionType.EXPENSE;

  @IsEnum(PaymentMethod)
  @IsOptional()
  paymentMethod?: PaymentMethod = PaymentMethod.CREDIT_CARD;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  billingDay!: number;

  @Type(() => Date)
  @IsDate()
  startDate!: Date;

  @Type(() => Date)
  @IsDate()
  @IsOptional()
  endDate?: Date;

  @IsString()
  @MaxLength(MAX_NOTES_LENGTH)
  @IsOptional()
  notes?: string;
}
