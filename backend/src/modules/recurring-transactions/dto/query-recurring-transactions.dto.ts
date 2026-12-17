import { IsBoolean, IsOptional, IsUUID } from 'class-validator';

import { TransformBoolean } from '../../../common/validation/transform-boolean.decorator';

export class QueryRecurringTransactionsDto {
  @TransformBoolean()
  @IsBoolean()
  @IsOptional()
  isActive?: boolean | string;

  @IsUUID()
  @IsOptional()
  creditCardId?: string;

  @IsUUID()
  @IsOptional()
  categoryId?: string;

  @IsUUID()
  @IsOptional()
  subcategoryId?: string;
}
