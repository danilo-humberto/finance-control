import { lazy, Suspense, useEffect, useState } from 'react';

import { useNewPurchaseDialog } from '@/hooks/useNewPurchaseDialog';

import { DashboardMobileView } from './DashboardMobileView';
import { useDashboardPageData } from './useDashboardPageData';

const DashboardDesktopView = lazy(() =>
  import('./DashboardDesktopView').then((module) => ({
    default: module.DashboardDesktopView,
  })),
);

export function DashboardPage() {
  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    window.matchMedia('(min-width: 1024px)').matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 1024px)');
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktopViewport(event.matches);
    };

    setIsDesktopViewport(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);

    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  const dashboardData = useDashboardPageData({
    enableCategoryExpenses: isDesktopViewport,
  });
  const { openNewPurchaseDialog } = useNewPurchaseDialog();

  return (
    <>
      <div className="lg:hidden">
        <DashboardMobileView {...dashboardData} />
      </div>
      <div className="hidden lg:block">
        {isDesktopViewport ? (
          <Suspense fallback={<DashboardDesktopViewLoadingFallback />}>
            <DashboardDesktopView
              {...dashboardData}
              onNewPurchase={openNewPurchaseDialog}
            />
          </Suspense>
        ) : null}
      </div>
    </>
  );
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
