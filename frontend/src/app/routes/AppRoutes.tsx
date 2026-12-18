import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from '../../layouts/AppLayout';
import { AuthLayout } from '../../layouts/AuthLayout';
import { PrivateRoute } from './PrivateRoute';
import { ScrollToTop } from './ScrollToTop';

const ForgotPasswordPage = lazy(() =>
  import('../../pages/auth/ForgotPasswordPage').then((module) => ({
    default: module.ForgotPasswordPage,
  })),
);
const LoginPage = lazy(() =>
  import('../../pages/auth/LoginPage').then((module) => ({
    default: module.LoginPage,
  })),
);
const RegisterPage = lazy(() =>
  import('../../pages/auth/RegisterPage').then((module) => ({
    default: module.RegisterPage,
  })),
);
const CategoriesPage = lazy(() =>
  import('../../pages/categories/CategoriesPage').then((module) => ({
    default: module.CategoriesPage,
  })),
);
const RecurringPage = lazy(() =>
  import('../../pages/recurring/RecurringPage').then((module) => ({
    default: module.RecurringPage,
  })),
);
const CreditCardsPage = lazy(() =>
  import('../../pages/credit-cards/CreditCardsPage').then((module) => ({
    default: module.CreditCardsPage,
  })),
);
const DashboardPage = lazy(() =>
  import('../../pages/dashboard/DashboardPage').then((module) => ({
    default: module.DashboardPage,
  })),
);
const InvoicesPage = lazy(() =>
  import('../../pages/invoices/InvoicesPage').then((module) => ({
    default: module.InvoicesPage,
  })),
);
const GeneralPreferencesPage = lazy(() =>
  import('../../pages/settings/GeneralPreferencesPage').then((module) => ({
    default: module.GeneralPreferencesPage,
  })),
);
const ProfileSettingsPage = lazy(() =>
  import('../../pages/settings/ProfileSettingsPage').then((module) => ({
    default: module.ProfileSettingsPage,
  })),
);
const SettingsPage = lazy(() =>
  import('../../pages/settings/SettingsPage').then((module) => ({
    default: module.SettingsPage,
  })),
);
const ThemeSettingsPage = lazy(() =>
  import('../../pages/settings/ThemeSettingsPage').then((module) => ({
    default: module.ThemeSettingsPage,
  })),
);
const NewTransactionPage = lazy(() =>
  import('../../pages/transactions/NewTransactionPage').then((module) => ({
    default: module.NewTransactionPage,
  })),
);
const TransactionsPage = lazy(() =>
  import('../../pages/transactions/TransactionsPage').then((module) => ({
    default: module.TransactionsPage,
  })),
);
const UiPreviewPage = import.meta.env.DEV
  ? lazy(() =>
      import('../../pages/ui-preview/UiPreviewPage').then((module) => ({
        default: module.UiPreviewPage,
      })),
    )
  : null;

function RouteFallback() {
  return (
    <div
      className="flex min-h-[40vh] items-center justify-center"
      role="status"
      aria-live="polite"
    >
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-app-border border-t-brand-500" />
      <span className="sr-only">Carregando tela...</span>
    </div>
  );
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          <Route element={<PrivateRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/invoices" element={<InvoicesPage />} />
              <Route path="/transactions" element={<TransactionsPage />} />
              <Route path="/transactions/new" element={<NewTransactionPage />} />
              <Route
                path="/transactions/:transactionId/edit"
                element={<NewTransactionPage />}
              />
              <Route path="/credit-cards" element={<CreditCardsPage />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/recurring" element={<RecurringPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route
                path="/settings/profile"
                element={<ProfileSettingsPage />}
              />
              <Route
                path="/settings/preferences"
                element={<GeneralPreferencesPage />}
              />
              <Route path="/settings/theme" element={<ThemeSettingsPage />} />
              {UiPreviewPage ? (
                <Route path="/ui-preview" element={<UiPreviewPage />} />
              ) : null}
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
