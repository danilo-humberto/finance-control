import { PaymentMethod, TransactionType } from "@prisma/client";
import { Type } from "class-transformer";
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
} from "class-validator";

import {
  MAX_DESCRIPTION_LENGTH,
  MAX_MONETARY_AMOUNT,
  MAX_NOTES_LENGTH,
} from "../../../common/validation/validation.constants";

export class CreateTransactionDto {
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
  transactionType!: TransactionType;

  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @Type(() => Date)
  @IsDate()
  purchaseDate!: Date;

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
