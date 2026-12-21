import {
  ChevronRight,
  CreditCard,
  Receipt,
  Repeat,
  Tag,
} from 'lucide-react';

import { Button } from '@/components/ui/Button';
import { BaseBottomSheet } from './BaseBottomSheet';

type QuickCreateSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNewPurchase: () => void;
  onNewRecurring?: () => void;
  onAddCard: () => void;
  onAddCategory: () => void;
};

const quickActions = [
  {
    key: 'purchase',
    title: 'Novo lançamento',
    description: 'Registre uma despesa ou receita',
    icon: Receipt,
  },
  {
    key: 'recurring',
    title: 'Nova recorrência',
    description: 'Cadastre uma assinatura ou gasto fixo',
    icon: Repeat,
  },
  {
    key: 'card',
    title: 'Adicionar cartão',
    description: 'Cadastre um novo cartão de crédito',
    icon: CreditCard,
  },
  {
    key: 'category',
    title: 'Adicionar categoria',
    description: 'Organize seus gastos e receitas',
    icon: Tag,
  },
] as const;

export function QuickCreateSheet({
  open,
  onOpenChange,
  onNewPurchase,
  onNewRecurring,
  onAddCard,
  onAddCategory,
}: QuickCreateSheetProps) {
  function handleAction(actionKey: (typeof quickActions)[number]['key']) {
    onOpenChange(false);

    window.setTimeout(() => {
      if (actionKey === 'purchase') {
        onNewPurchase();
      }

      if (actionKey === 'recurring') {
        if (onNewRecurring) {
          onNewRecurring();
        } else {
          onNewPurchase();
        }
      }

      if (actionKey === 'card') {
        onAddCard();
      }

      if (actionKey === 'category') {
        onAddCategory();
      }
    }, 120);
  }

  return (
    <BaseBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="O que você deseja adicionar?"
      description="Escolha uma opção abaixo"
    >
      <div className="space-y-2.5">
        {quickActions.map((action) => {
          const Icon = action.icon;

          return (
            <button
              key={action.key}
              type="button"
              onClick={() => handleAction(action.key)}
              className="flex min-h-[4.25rem] w-full items-center gap-3.5 rounded-xl border border-app-border bg-app-surface px-3.5 py-3 text-left transition-colors hover:border-accent-border hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-surface text-accent-text">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[0.94rem] font-semibold leading-tight text-app-text">
                  {action.title}
                </span>
                <span className="mt-0.5 block text-xs leading-4 text-app-muted">
                  {action.description}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-app-muted" />
            </button>
          );
        })}

        <Button
          type="button"
          variant="secondary"
          className="mt-4 h-11 w-full"
          onClick={() => onOpenChange(false)}
        >
          Cancelar
        </Button>
      </div>
    </BaseBottomSheet>
  );
}
