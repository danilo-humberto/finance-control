import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { QueryMonthlyExpensesByCategoryDto } from './query-monthly-expenses-by-category.dto';

describe('QueryMonthlyExpensesByCategoryDto', () => {
  it('accepts valid month and year strings', async () => {
    const dto = plainToInstance(QueryMonthlyExpensesByCategoryDto, {
      month: '12',
      year: '2026',
    });

    await expect(validate(dto)).resolves.toEqual([]);
    expect(dto.month).toBe(12);
    expect(dto.year).toBe(2026);
  });

  it('accepts an empty query object', async () => {
    const dto = plainToInstance(QueryMonthlyExpensesByCategoryDto, {});

    await expect(validate(dto)).resolves.toEqual([]);
    expect(dto.month).toBeUndefined();
    expect(dto.year).toBeUndefined();
  });

  it('rejects months outside 1..12', async () => {
    const zeroMonthDto = plainToInstance(QueryMonthlyExpensesByCategoryDto, {
      month: '0',
      year: '2026',
    });
    const thirteenMonthDto = plainToInstance(
      QueryMonthlyExpensesByCategoryDto,
      {
        month: '13',
        year: '2026',
      },
    );

    const zeroErrors = await validate(zeroMonthDto);
    const thirteenErrors = await validate(thirteenMonthDto);

    expect(
      zeroErrors.find((error) => error.property === 'month')?.constraints,
    ).toHaveProperty('min');
    expect(
      thirteenErrors.find((error) => error.property === 'month')?.constraints,
    ).toHaveProperty('max');
  });

  it('rejects years outside 2000..2100', async () => {
    const lowYearDto = plainToInstance(QueryMonthlyExpensesByCategoryDto, {
      month: '6',
      year: '1999',
    });
    const highYearDto = plainToInstance(QueryMonthlyExpensesByCategoryDto, {
      month: '6',
      year: '2101',
    });

    const lowErrors = await validate(lowYearDto);
    const highErrors = await validate(highYearDto);

    expect(
      lowErrors.find((error) => error.property === 'year')?.constraints,
    ).toHaveProperty('min');
    expect(
      highErrors.find((error) => error.property === 'year')?.constraints,
    ).toHaveProperty('max');
  });
});
