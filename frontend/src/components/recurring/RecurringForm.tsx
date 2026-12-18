import { useEffect, useState, type FormEvent } from 'react';

import { AuthMessage } from '@/components/auth/AuthMessage';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/RadixSelect';
import { useCategoriesQuery } from '@/hooks/useCategoriesQuery';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import {
  type RecurringTransaction,
  type UpdateRecurringTransactionPayload,
} from '@/types/recurring-transaction';
import { formatCurrencyInput, parseCurrencyInput } from '@/utils/transactionForm';

type RecurringFormProps = {
  recurringTransaction: RecurringTransaction | null;
  onSubmit: (payload: UpdateRecurringTransactionPayload) => Promise<void> | void;
  onCancel: () => void;
  submitting?: boolean;
  submitError?: string | null;
};

export function RecurringForm({
  recurringTransaction,
  onSubmit,
  onCancel,
  submitting = false,
  submitError = null,
}: RecurringFormProps) {
  const { formatCurrency } = usePreferences();
  const categoriesQuery = useCategoriesQuery();

  const initialCatId =
    recurringTransaction?.categoryId ||
    recurringTransaction?.category?.id ||
    '';
  const initialSubcatId = recurringTransaction?.subcategoryId ?? '';

  const [description, setDescription] = useState(
    () => recurringTransaction?.description ?? '',
  );
  const [amountInput, setAmountInput] = useState(() =>
    recurringTransaction ? formatCurrency(recurringTransaction.amount) : '',
  );
  const [billingDayInput, setBillingDayInput] = useState(() =>
    recurringTransaction ? String(recurringTransaction.billingDay) : '1',
  );
  const [isActive, setIsActive] = useState(
    () => recurringTransaction?.isActive ?? true,
  );
  const [categoryId, setCategoryId] = useState(() => initialCatId);
  const [subcategoryId, setSubcategoryId] = useState(() => initialSubcatId);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (recurringTransaction) {
      setDescription(recurringTransaction.description);
      setAmountInput(formatCurrency(recurringTransaction.amount));
      setBillingDayInput(String(recurringTransaction.billingDay));
      setIsActive(recurringTransaction.isActive);
      const targetCatId =
        recurringTransaction.categoryId ||
        recurringTransaction.category?.id ||
        '';
      setCategoryId(targetCatId);
      setSubcategoryId(recurringTransaction.subcategoryId ?? '');
      setValidationError(null);
    }
  }, [formatCurrency, recurringTransaction]);

  const targetType = recurringTransaction?.transactionType ?? 'EXPENSE';
  const categories = categoriesQuery.data ?? [];
  const rootCategories = categories.filter(
    (cat) => !cat.parentId && cat.type === targetType,
  );
  const selectedCategory =
    rootCategories.find((cat) => cat.id === categoryId) ||
    (recurringTransaction &&
    (recurringTransaction.categoryId === categoryId ||
      recurringTransaction.category?.id === categoryId)
      ? recurringTransaction.category
      : undefined);

  const availableSubcategories = categories.filter(
    (cat) => cat.parentId === categoryId && cat.type === targetType,
  );
  const selectedSubcategory =
    availableSubcategories.find((cat) => cat.id === subcategoryId) ||
    (recurringTransaction?.subcategoryId === subcategoryId
      ? recurringTransaction?.subcategory
      : undefined);

  function handleCategoryChange(newCatId: string) {
    setCategoryId(newCatId);
    setSubcategoryId('');
  }

  function handleAmountChange(value: string) {
    setAmountInput(formatCurrencyInput(value, formatCurrency));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setValidationError(null);

    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      setValidationError('Informe uma descrição para a recorrência.');
      return;
    }

    const numericAmount = parseCurrencyInput(amountInput);
    if (!numericAmount || numericAmount <= 0) {
      setValidationError('Informe um valor válido maior que zero.');
      return;
    }

    const parsedBillingDay = Number(billingDayInput);
    if (
      !Number.isInteger(parsedBillingDay) ||
      parsedBillingDay < 1 ||
      parsedBillingDay > 31
    ) {
      setValidationError('Informe um dia de cobrança entre 1 e 31.');
      return;
    }

    if (!categoryId) {
      setValidationError('Selecione uma categoria.');
      return;
    }

    const payload: UpdateRecurringTransactionPayload = {
      description: trimmedDescription,
      amount: numericAmount,
      billingDay: parsedBillingDay,
      isActive,
      categoryId,
      subcategoryId: subcategoryId || null,
    };

    await onSubmit(payload);
  }

  const errorMessage = validationError || submitError;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMessage ? (
        <AuthMessage tone="error">{errorMessage}</AuthMessage>
      ) : null}

      <Input
        label="Nome / Descrição"
        placeholder="Ex: Netflix, Academia, Spotify"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        required
      />

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Valor mensal"
          placeholder={formatCurrency(0)}
          value={amountInput}
          onChange={(e) => handleAmountChange(e.target.value)}
          required
        />

        <Input
          label="Dia da cobrança"
          type="number"
          min={1}
          max={31}
          placeholder="1 a 31"
          value={billingDayInput}
          onChange={(e) => setBillingDayInput(e.target.value)}
          required
        />
      </div>

      <div className="space-y-2">
        <Label>Categoria</Label>
        <Select value={categoryId || undefined} onValueChange={handleCategoryChange}>
          <SelectTrigger>
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-left',
                !selectedCategory && 'text-app-muted',
              )}
            >
              {selectedCategory?.name ?? 'Selecione uma categoria'}
            </span>
          </SelectTrigger>
          <SelectContent>
            {rootCategories.map((cat) => (
              <SelectItem key={cat.id} value={cat.id}>
                {cat.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {availableSubcategories.length > 0 ? (
        <div className="space-y-2">
          <Label>Subcategoria (opcional)</Label>
          <Select
            value={subcategoryId || 'none'}
            onValueChange={(val) => setSubcategoryId(val === 'none' ? '' : val)}
          >
            <SelectTrigger>
              <span
                className={cn(
                  'min-w-0 flex-1 truncate text-left',
                  !selectedSubcategory && 'text-app-muted',
                )}
              >
                {selectedSubcategory?.name ?? 'Nenhuma (apenas categoria principal)'}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">
                Nenhuma (apenas categoria principal)
              </SelectItem>
              {availableSubcategories.map((sub) => (
                <SelectItem key={sub.id} value={sub.id}>
                  {sub.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-3 rounded-xl border border-app-border bg-app-bg/35 px-3 py-2.5">
        <div className="min-w-0">
          <Label className="block text-sm font-medium text-app-text">
            Recorrência ativa
          </Label>
          <p className="text-xs text-app-muted">
            {isActive
              ? 'Cobranças futuras continuam sendo geradas normalmente.'
              : 'Pausada: cobranças futuras em aberto serão suspensas.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          aria-label="Alternar status ativo da recorrência"
          onClick={() => setIsActive((current) => !current)}
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
            isActive ? 'bg-brand-500' : 'bg-app-elevated',
          )}
        >
          <span
            className={cn(
              'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
              isActive ? 'translate-x-6' : 'translate-x-1',
            )}
          />
        </button>
      </div>

      <div className="flex items-center justify-end gap-3 pt-3">
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancelar
        </Button>
        <Button type="submit" loading={submitting}>
          Salvar alterações
        </Button>
      </div>
    </form>
  );
}
