import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  createCreditCard,
  deleteCreditCard,
  getCreditCards,
  updateCreditCard,
} from '@/services/creditCardsService';
import {
  type CreateCreditCardPayload,
  type CreditCard,
  type UpdateCreditCardPayload,
} from '@/types/credit-card';
import { queryKeys } from '@/lib/queryKeys';

const creditCardsStaleTime = 5 * 60 * 1000;

export type CreditCardWithUsage = CreditCard & {
  currentInvoiceTotal: number;
  usedLimit: number;
  availableLimit: number;
};

export function useCreditCardsQuery() {
  return useQuery({
    queryKey: queryKeys.creditCards.list(),
    queryFn: getCreditCards,
    staleTime: creditCardsStaleTime,
  });
}

export function useCreditCardsWithUsageQuery() {
  return useQuery({
    queryKey: queryKeys.creditCards.withUsage(),
    queryFn: getCreditCardsWithUsage,
    staleTime: creditCardsStaleTime,
  });
}

export function useCreateCreditCardMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createCreditCard,
    onSuccess: (createdCard) => {
      queryClient.setQueryData<CreditCard[]>(
        queryKeys.creditCards.list(),
        (currentCards = []) => [...currentCards, createdCard],
      );
      queryClient.setQueryData<CreditCardWithUsage[]>(
        queryKeys.creditCards.withUsage(),
        (currentCards = []) => [...currentCards, withEmptyUsage(createdCard)],
      );
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.creditCards.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.dashboard.all,
        }),
      ]);
    },
  });
}

export function useUpdateCreditCardMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateCreditCardPayload;
    }) => updateCreditCard(id, payload),
    onSuccess: (updatedCard) => {
      queryClient.setQueryData<CreditCard[]>(
        queryKeys.creditCards.list(),
        (currentCards = []) =>
          currentCards.map((card) =>
            card.id === updatedCard.id ? updatedCard : card,
          ),
      );
      queryClient.setQueryData<CreditCardWithUsage[]>(
        queryKeys.creditCards.withUsage(),
        (currentCards = []) =>
          currentCards.map((card) =>
            card.id === updatedCard.id
              ? {
                  ...updatedCard,
                  currentInvoiceTotal:
                    updatedCard.usedLimit ?? card.currentInvoiceTotal,
                  usedLimit: updatedCard.usedLimit ?? card.usedLimit,
                  availableLimit:
                    updatedCard.availableLimit ??
                    Math.max(
                      0,
                      updatedCard.limitAmount -
                        (updatedCard.usedLimit ?? card.usedLimit),
                    ),
                }
              : card,
          ),
      );
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.creditCards.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.dashboard.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.invoices.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.transactions.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.recurringTransactions.all,
        }),
      ]);
    },
  });
}

export function useDeleteCreditCardMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteCreditCard,
    onSuccess: (_, deletedCardId) => {
      queryClient.setQueryData<CreditCard[]>(
        queryKeys.creditCards.list(),
        (currentCards = []) =>
          currentCards.filter((card) => card.id !== deletedCardId),
      );
      queryClient.setQueryData<CreditCardWithUsage[]>(
        queryKeys.creditCards.withUsage(),
        (currentCards = []) =>
          currentCards.filter((card) => card.id !== deletedCardId),
      );
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.creditCards.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.dashboard.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.invoices.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.transactions.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.recurringTransactions.all,
        }),
      ]);
    },
  });
}

async function getCreditCardsWithUsage(): Promise<CreditCardWithUsage[]> {
  const creditCards = await getCreditCards();

  return creditCards.map((card) => mapCardWithUsage(card));
}

function mapCardWithUsage(card: CreditCard): CreditCardWithUsage {
  const usedLimit = Number(card.usedLimit) || 0;
  const limitAmount = Number(card.limitAmount) || 0;
  const availableLimit =
    card.availableLimit !== undefined
      ? Number(card.availableLimit)
      : Math.max(0, limitAmount - usedLimit);

  return {
    ...card,
    currentInvoiceTotal: usedLimit,
    usedLimit,
    availableLimit,
  };
}

function withEmptyUsage(card: CreditCard): CreditCardWithUsage {
  return mapCardWithUsage({
    ...card,
    usedLimit: card.usedLimit ?? 0,
    availableLimit: card.availableLimit ?? card.limitAmount,
  });
}

export type CreditCardMutationPayload = CreateCreditCardPayload;
