import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/RadixSelect";
import { cn } from "@/lib/utils";
import {
  CalendarDays,
  CreditCard,
  Tag,
  type LucideIcon,
} from "lucide-react";

export type InvoiceFilterOption = {
  id: string;
  label: string;
};

type InvoiceFiltersProps = {
  monthOptions: InvoiceFilterOption[];
  cardOptions: InvoiceFilterOption[];
  categoryOptions: InvoiceFilterOption[];
  selectedMonthId: string;
  selectedCardId: string;
  selectedCategoryId: string;
  onMonthChange: (value: string) => void;
  onCardChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
};

type FilterSelectConfig = {
  value: string;
  options: InvoiceFilterOption[];
  icon: LucideIcon;
  ariaLabel: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

const EMPTY_VALUE = "__EMPTY__";

export function InvoiceFilters({
  monthOptions,
  cardOptions,
  categoryOptions,
  selectedMonthId,
  selectedCardId,
  selectedCategoryId,
  onMonthChange,
  onCardChange,
  onCategoryChange,
}: InvoiceFiltersProps) {
  const options: FilterSelectConfig[] = [
    {
      value: selectedMonthId,
      options: monthOptions,
      icon: CalendarDays,
      ariaLabel: "Filtrar por mês",
      onChange: onMonthChange,
    },
    {
      value: selectedCardId,
      options: cardOptions,
      icon: CreditCard,
      ariaLabel: "Filtrar por cartão",
      disabled: cardOptions.length === 0,
      onChange: onCardChange,
    },
    {
      value: selectedCategoryId,
      options: categoryOptions,
      icon: Tag,
      ariaLabel: "Filtrar por categoria",
      onChange: onCategoryChange,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2">
      {options.map((option, index) => (
        <InvoiceFilterSelect
          key={option.ariaLabel}
          config={option}
          className={index === 2 ? "col-span-2" : ""}
        />
      ))}
    </div>
  );
}

type InvoiceFilterSelectProps = {
  config: FilterSelectConfig;
  className?: string;
};

function InvoiceFilterSelect({ config, className }: InvoiceFilterSelectProps) {
  const Icon = config.icon;
  const selectedOption = config.options.find(
    (option) => option.id === config.value,
  );
  const normalizedValue = config.value === "" ? EMPTY_VALUE : config.value;
  const selectValue = selectedOption ? normalizedValue : undefined;

  return (
    <div className={cn("min-w-0", className)}>
      <Select
        value={selectValue}
        disabled={config.disabled}
        onValueChange={(nextValue) =>
          config.onChange(nextValue === EMPTY_VALUE ? "" : nextValue)
        }
      >
        <SelectTrigger
          aria-label={config.ariaLabel}
          className="h-11 gap-1.5 bg-app-surface/70 px-2.5 text-[0.72rem] font-medium shadow-sm shadow-black/10"
        >
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-text" />
          <span className="min-w-0 flex-1 truncate text-left">
            {selectedOption?.label ?? "Selecione"}
          </span>
        </SelectTrigger>

        <SelectContent aria-label={`${config.ariaLabel}: opções`}>
          {config.options.map((option) => {
            const itemValue = option.id === "" ? EMPTY_VALUE : option.id;

            return (
              <SelectItem key={itemValue} value={itemValue}>
                {option.label}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
    </div>
  );
}
