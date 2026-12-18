import { isAxiosError } from 'axios';

type ApiErrorMessageOptions = {
  fallbackMessage?: string;
  unauthorizedMessage?: string;
};

type ApiErrorPayload = {
  message?: string | string[];
};

const DEFAULT_FALLBACK_MESSAGE =
  'Não foi possível concluir a ação. Tente novamente em instantes.';

export function getApiErrorMessage(
  error: unknown,
  options?: ApiErrorMessageOptions,
): string {
  if (isAxiosError<ApiErrorPayload>(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return 'A requisição demorou mais do que o esperado. Verifique sua conexão e tente novamente.';
    }

    if (!error.response) {
      return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
    }

    const responseMessage = error.response.data?.message;

    if (Array.isArray(responseMessage)) {
      const joined = responseMessage.filter(Boolean).join(' ').trim();
      if (joined) {
        return joined;
      }
    }

    if (typeof responseMessage === 'string' && responseMessage.trim()) {
      return responseMessage.trim();
    }

    if (error.response.status === 401) {
      return (
        options?.unauthorizedMessage ??
        'Sua sessão expirou. Entre novamente para continuar.'
      );
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return options?.fallbackMessage ?? DEFAULT_FALLBACK_MESSAGE;
}
