import { Type } from 'class-transformer';
import { PaymentMethod, TransactionType } from '@prisma/client';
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

export class UpdateTransactionDto {
  @IsUUID()
  @IsOptional()
  creditCardId?: string;

  @IsUUID()
  @IsOptional()
  categoryId?: string;

  @IsUUID()
  @IsOptional()
  subcategoryId?: string | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_DESCRIPTION_LENGTH)
  @IsOptional()
  description?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_MONETARY_AMOUNT)
  @IsOptional()
  amount?: number;

  @IsEnum(TransactionType)
  @IsOptional()
  transactionType?: TransactionType;

  @IsEnum(PaymentMethod)
  @IsOptional()
  paymentMethod?: PaymentMethod;

  @Type(() => Date)
  @IsDate()
  @IsOptional()
  purchaseDate?: Date;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(48)
  @IsOptional()
  installmentsCount?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  @IsOptional()
  invoiceStartMonth?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(9999)
  @IsOptional()
  invoiceStartYear?: number;

  @IsString()
  @MaxLength(MAX_NOTES_LENGTH)
  @IsOptional()
  notes?: string;
}
