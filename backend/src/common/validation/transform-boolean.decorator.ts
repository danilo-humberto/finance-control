import { Transform, type TransformFnParams } from 'class-transformer';

type TransformBooleanOptions = {
  defaultValue?: boolean;
};

function getRawTransformValue(params: {
  obj?: unknown;
  key: string;
  value?: unknown;
}): unknown {
  const { obj, key, value } = params;

  if (obj && typeof obj === 'object' && key in obj) {
    return (obj as Record<string, unknown>)[key];
  }

  return value;
}

/**
 * Normalizes boolean fields before class-transformer's implicit conversion runs,
 * avoiding `Boolean("false") === true` when `enableImplicitConversion` is enabled.
 */
export function TransformBoolean(
  options?: TransformBooleanOptions,
): PropertyDecorator {
  return Transform((params: TransformFnParams): unknown => {
    const raw = getRawTransformValue(params);

    if (raw === undefined || raw === null || raw === '') {
      return options?.defaultValue;
    }

    if (raw === true || raw === 'true' || raw === '1' || raw === 1) {
      return true;
    }

    if (raw === false || raw === 'false' || raw === '0' || raw === 0) {
      return false;
    }

    return raw;
  });
}
