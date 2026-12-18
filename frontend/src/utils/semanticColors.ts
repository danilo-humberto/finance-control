export type SemanticToneLevel = 'healthy' | 'warning' | 'danger';

export type LimitUsageTone = {
  level: SemanticToneLevel;
  barClass: string;
  textClass: string;
  cssColor: string;
  badgeVariant: 'success' | 'warning' | 'danger';
};

export function getLimitUsageTone(usedPercentage: number): LimitUsageTone {
  const safePercentage = Number.isFinite(usedPercentage) ? usedPercentage : 0;

  if (safePercentage > 90) {
    return {
      level: 'danger',
      barClass: 'bg-danger',
      textClass: 'text-danger-text',
      cssColor: 'rgb(var(--color-danger))',
      badgeVariant: 'danger',
    };
  }

  if (safePercentage > 70) {
    return {
      level: 'warning',
      barClass: 'bg-warning',
      textClass: 'text-warning-text',
      cssColor: 'rgb(var(--color-warning))',
      badgeVariant: 'warning',
    };
  }

  return {
    level: 'healthy',
    barClass: 'bg-success',
    textClass: 'text-accent-text',
    cssColor: 'rgb(var(--color-success))',
    badgeVariant: 'success',
  };
}

export function getBalanceTextClass(value: number): string {
  if (value < 0) {
    return 'text-danger-text';
  }

  if (value > 0) {
    return 'text-success-text';
  }

  return 'text-app-text';
}

export function getTransactionTone(type: 'INCOME' | 'EXPENSE') {
  if (type === 'INCOME') {
    return {
      textClass: 'text-success-text',
      iconClass: 'text-success',
      surfaceClass: 'bg-success-surface',
      borderClass: 'border-success-border',
    };
  }

  return {
    textClass: 'text-danger-text',
    iconClass: 'text-danger',
    surfaceClass: 'bg-danger-surface',
    borderClass: 'border-danger-border',
  };
}
