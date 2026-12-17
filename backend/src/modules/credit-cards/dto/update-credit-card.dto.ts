import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { TransformBoolean } from '../../../common/validation/transform-boolean.decorator';
import {
  MAX_COLOR_LENGTH,
  MAX_LAST_FOUR_DIGITS_LENGTH,
  MAX_NAME_LENGTH,
} from '../../../common/validation/validation.constants';
import {
  MAX_CREDIT_CARD_LIMIT_AMOUNT,
  MIN_CREDIT_CARD_LIMIT_AMOUNT,
} from './credit-card-validation.constants';

export class UpdateCreditCardDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_NAME_LENGTH)
  @IsOptional()
  name?: string;

  @IsString()
  @MaxLength(MAX_LAST_FOUR_DIGITS_LENGTH)
  @IsOptional()
  lastFourDigits?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(MIN_CREDIT_CARD_LIMIT_AMOUNT)
  @Max(MAX_CREDIT_CARD_LIMIT_AMOUNT)
  @IsOptional()
  limitAmount?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  @IsOptional()
  closingDay?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  @IsOptional()
  dueDay?: number;

  @IsString()
  @MaxLength(MAX_COLOR_LENGTH)
  @IsOptional()
  color?: string;

  @TransformBoolean()
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
