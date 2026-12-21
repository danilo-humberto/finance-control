import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { usePreferences } from '@/hooks/usePreferences';
import {
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  Diamond,
} from 'lucide-react';
import {
  lazy,
  Suspense,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

const PurchaseDesktopDatePicker = lazy(() =>
  import('./PurchaseDesktopDatePicker').then((module) => ({
    default: module.PurchaseDesktopDatePicker,
  })),
);

type PurchaseInfoCardProps = {
  compact?: boolean;
  description: string;
  amount: string;
  purchaseDate: string;
  useDesktopControls?: boolean;
  onDescriptionChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onPurchaseDateChange: (value: string) => void;
};

export function PurchaseInfoCard({
  compact = false,
  description,
  amount,
  purchaseDate,
  useDesktopControls = false,
  onDescriptionChange,
  onAmountChange,
  onPurchaseDateChange,
}: PurchaseInfoCardProps) {
  const { formatCurrency, formatDateLabel, preferences } = usePreferences();
  const formattedPurchaseDate = formatDateLabel(formatIsoDateToBr(purchaseDate));

  const dateControl = useDesktopControls ? (
    <Suspense
      fallback={
        <PurchaseDateControlFallback formattedValue={formattedPurchaseDate} />
      }
    >
      <PurchaseDesktopDatePicker
        value={purchaseDate}
        formattedValue={formattedPurchaseDate}
        onChange={onPurchaseDateChange}
      />
    </Suspense>
  ) : (
    <label
      htmlFor="purchase-date"
      className="relative flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-app-border bg-app-bg/35 px-3 text-left text-[0.8rem] font-semibold text-app-text transition-colors hover:bg-app-elevated focus-within:outline-none focus-within:ring-2 focus-within:ring-brand-500"
    >
      <CalendarDays
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-brand-400"
      />
      <span className="min-w-0 flex-1 truncate">{formattedPurchaseDate}</span>
      <ChevronDown
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-app-muted"
      />
      <input
        id="purchase-date"
        type="date"
        value={purchaseDate}
        aria-label="Data do lançamento"
        onChange={(event) => onPurchaseDateChange(event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );

  return (
    <section className="space-y-1.5" aria-labelledby="purchase-info-title">
      <h2
        id="purchase-info-title"
        className="text-[0.94rem] font-semibold leading-tight"
      >
        Informações do lançamento
      </h2>

      <div className="overflow-hidden rounded-2xl border border-app-border bg-app-surface/75 shadow-lg shadow-black/15">
        {compact ? (
          <div className="space-y-2.5 p-2.5">
            <PurchaseTextField
              id="purchase-description"
              label="Descrição"
              value={description}
              placeholder="Ex.: Mercado Extra"
              icon={<Diamond aria-hidden="true" className="h-4 w-4" />}
              onChange={onDescriptionChange}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <PurchaseTextField
                id="purchase-amount"
                label={`Valor (${preferences.currency})`}
                value={amount}
                placeholder={formatCurrency(0)}
                inputMode="numeric"
                icon={<CircleDollarSign aria-hidden="true" className="h-4 w-4" />}
                onChange={onAmountChange}
              />

              <div className="min-w-0 space-y-1.5">
                <Label className="block text-[0.72rem] font-medium leading-none text-app-muted">
                  Data
                </Label>
                {dateControl}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-4 p-2.5">
              <PurchaseTextField
                id="purchase-description"
                label="Descrição"
                value={description}
                placeholder="Ex.: Mercado Extra"
                icon={<Diamond aria-hidden="true" className="h-4 w-4" />}
                onChange={onDescriptionChange}
              />

              <PurchaseTextField
                id="purchase-amount"
                label={`Valor (${preferences.currency})`}
                value={amount}
                placeholder={formatCurrency(0)}
                inputMode="numeric"
                icon={<CircleDollarSign aria-hidden="true" className="h-4 w-4" />}
                onChange={onAmountChange}
              />
            </div>

            <div className="border-t border-app-border p-2.5">
              <Label className="mb-1.5 block text-[0.72rem] font-medium leading-none text-app-muted">
                Data do lançamento
              </Label>
              {dateControl}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function PurchaseDateControlFallback({
  formattedValue,
}: {
  formattedValue: string;
}) {
  return (
    <div
      aria-busy="true"
      className="flex h-10 w-full items-center gap-2.5 rounded-xl border border-app-border bg-app-bg/35 px-3 text-left text-[0.8rem] font-semibold text-app-text"
    >
      <CalendarDays
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-brand-400"
      />
      <span className="min-w-0 flex-1 truncate">{formattedValue}</span>
      <ChevronDown
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-app-muted"
      />
    </div>
  );
}

function formatIsoDateToBr(value: string) {
  const [year, month, day] = value.split('-');

  if (!year || !month || !day) {
    return value;
  }

  return `${day}/${month}/${year}`;
}

type PurchaseTextFieldProps = {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  icon: ReactNode;
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode'];
  onChange: (value: string) => void;
};

function PurchaseTextField({
  id,
  label,
  value,
  placeholder,
  icon,
  inputMode,
  onChange,
}: PurchaseTextFieldProps) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label
        htmlFor={id}
        className="block text-[0.72rem] font-medium leading-none text-app-muted"
      >
        {label}
      </Label>
      <Input
        id={id}
        value={value}
        inputMode={inputMode}
        placeholder={placeholder}
        leftIcon={<span className="text-brand-400">{icon}</span>}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 rounded-xl bg-app-bg/35 pl-9 pr-3 text-[0.8rem]"
      />
    </div>
  );
}
