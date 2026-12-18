import { cn } from '@/lib/utils';
import { CreditCard, Layers3, Minus, Plus, Repeat } from 'lucide-react';
import { type ReactNode } from 'react';

export type PaymentMode = 'cash' | 'installments' | 'recurring';

const maxInstallments = 48;

type PaymentMethodCardProps = {
  allowInstallments?: boolean;
  paymentMode: PaymentMode;
  installmentCount: number;
  onPaymentModeChange: (mode: PaymentMode) => void;
  onInstallmentCountChange: (count: number) => void;
};

export function PaymentMethodCard({
  allowInstallments = true,
  paymentMode,
  installmentCount,
  onPaymentModeChange,
  onInstallmentCountChange,
}: PaymentMethodCardProps) {
  const isCash = paymentMode === 'cash';
  const isRecurring = paymentMode === 'recurring';
  const visibleInstallments = isCash || isRecurring ? 1 : installmentCount;

  function updateInstallments(nextCount: number) {
    onInstallmentCountChange(Math.min(Math.max(nextCount, 1), maxInstallments));
  }

  return (
    <section className="space-y-2" aria-labelledby="payment-title">
      <h2 id="payment-title" className="text-[0.94rem] font-semibold leading-tight">
        Pagamento
      </h2>

      <div className="overflow-hidden rounded-2xl border border-app-border bg-app-surface/75 shadow-lg shadow-black/15">
        <div
          className={cn(
            'grid gap-1 p-1.5',
            allowInstallments ? 'grid-cols-3' : 'grid-cols-2',
          )}
        >
          <PaymentModeButton
            active={isCash}
            icon={<CreditCard aria-hidden="true" className="h-4 w-4 shrink-0" />}
            label="À vista"
            onClick={() => onPaymentModeChange('cash')}
          />
          {allowInstallments ? (
            <PaymentModeButton
              active={paymentMode === 'installments'}
              icon={<Layers3 aria-hidden="true" className="h-4 w-4 shrink-0" />}
              label="Parcelado"
              onClick={() => onPaymentModeChange('installments')}
            />
          ) : null}
          <PaymentModeButton
            active={isRecurring}
            icon={<Repeat aria-hidden="true" className="h-4 w-4 shrink-0" />}
            label="Recorrente"
            onClick={() => onPaymentModeChange('recurring')}
          />
        </div>

        {isRecurring ? (
          <div className="flex items-center gap-2.5 border-t border-app-border p-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-brand-400">
              <Repeat aria-hidden="true" className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[0.72rem] font-medium leading-none text-app-muted">
                Tipo de cobrança
              </p>
              <p className="mt-1 truncate text-[0.8rem] font-semibold text-app-text">
                Mensal (12 meses projetados na fatura)
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2.5 border-t border-app-border p-2.5">
            <div className="min-w-0">
              <p className="text-[0.72rem] font-medium leading-none text-app-muted">
                Número de parcelas
              </p>
              <div className="mt-2 flex min-w-0 items-center gap-2.5">
                <Layers3 aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-400" />
                <p className="truncate text-[0.8rem] font-semibold text-app-text">
                  {visibleInstallments}{' '}
                  {visibleInstallments === 1 ? 'parcela' : 'parcelas'}
                  {isCash ? ' (à vista)' : null}
                </p>
              </div>
            </div>

            <div className="grid h-9 w-[7rem] shrink-0 grid-cols-3 overflow-hidden rounded-xl bg-app-elevated/65">
              <StepperButton
                label="Diminuir parcelas"
                disabled={isCash || visibleInstallments <= 1}
                onClick={() => updateInstallments(visibleInstallments - 1)}
              >
                <Minus aria-hidden="true" className="h-4 w-4" />
              </StepperButton>
              <span className="flex items-center justify-center text-sm font-semibold text-app-text">
                {visibleInstallments}
              </span>
              <StepperButton
                label="Aumentar parcelas"
                disabled={isCash || visibleInstallments >= maxInstallments}
                onClick={() => updateInstallments(visibleInstallments + 1)}
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
              </StepperButton>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

type PaymentModeButtonProps = {
  active: boolean;
  icon: ReactNode;
  label: string;
  onClick: () => void;
};

function PaymentModeButton({ active, icon, label, onClick }: PaymentModeButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-xl px-1 text-[0.74rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
        active
          ? 'border border-accent-border bg-accent-surface text-accent-text'
          : 'bg-app-bg/25 text-app-muted hover:bg-app-elevated hover:text-app-text',
      )}
    >
      <span className={active ? 'text-accent-text' : 'text-app-muted'}>{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}

type StepperButtonProps = {
  label: string;
  disabled: boolean;
  children: ReactNode;
  onClick: () => void;
};

function StepperButton({ label, disabled, children, onClick }: StepperButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex items-center justify-center text-app-muted transition-colors hover:bg-app-icon hover:text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-35"
    >
      {children}
    </button>
  );
}
