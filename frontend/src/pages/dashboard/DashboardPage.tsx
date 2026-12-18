import { lazy, Suspense } from 'react';

import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useNewPurchaseDialog } from '@/hooks/useNewPurchaseDialog';

import { DashboardMobileView } from './DashboardMobileView';
import { useDashboardPageData } from './useDashboardPageData';

const DashboardDesktopView = lazy(() =>
  import('./DashboardDesktopView').then((module) => ({
    default: module.DashboardDesktopView,
  })),
);

export function DashboardPage() {
  const isDesktopViewport = useIsDesktop();

  const dashboardData = useDashboardPageData({
    enableCategoryExpenses: isDesktopViewport,
  });
  const { openNewPurchaseDialog } = useNewPurchaseDialog();

  if (isDesktopViewport) {
    return (
      <Suspense fallback={<DashboardDesktopViewLoadingFallback />}>
        <DashboardDesktopView
          {...dashboardData}
          onNewPurchase={openNewPurchaseDialog}
        />
      </Suspense>
    );
  }

  return <DashboardMobileView {...dashboardData} />;
}

function DashboardDesktopViewLoadingFallback() {
  return (
    <div className="space-y-6" aria-label="Carregando visualização desktop">
      <div className="h-20 animate-pulse rounded-2xl bg-app-surface/45" />
      <div className="grid gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-32 animate-pulse rounded-2xl bg-app-surface/45"
          />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <div className="h-72 animate-pulse rounded-2xl bg-app-surface/45" />
          <div className="h-72 animate-pulse rounded-2xl bg-app-surface/45" />
        </div>
        <div className="h-96 animate-pulse rounded-2xl bg-app-surface/45" />
      </div>
    </div>
  );
}
