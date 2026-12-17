import { CategoryType } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

import {
  MAX_COLOR_LENGTH,
  MAX_ICON_LENGTH,
  MAX_NAME_LENGTH,
} from '../../../common/validation/validation.constants';

export class CreateCategoryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_NAME_LENGTH)
  name!: string;

  @IsString()
  @MaxLength(MAX_ICON_LENGTH)
  @IsOptional()
  icon?: string;

  @IsString()
  @MaxLength(MAX_COLOR_LENGTH)
  @IsOptional()
  color?: string;

  @IsEnum(CategoryType)
  type!: CategoryType;

  @IsUUID()
  @IsOptional()
  parentId?: string;
}
