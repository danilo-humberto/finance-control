import { IsBoolean, IsOptional } from 'class-validator';

import { TransformBoolean } from '../../../common/validation/transform-boolean.decorator';

export class DeleteRecurringTransactionDto {
  @TransformBoolean({ defaultValue: false })
  @IsBoolean()
  @IsOptional()
  includeCurrentMonth?: boolean | string = false;
}
