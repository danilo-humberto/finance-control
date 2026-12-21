import { ProfileCard } from '@/components/settings/ProfileCard';
import { SettingsItem } from '@/components/settings/SettingsItem';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { useAuth } from '@/hooks/useAuth';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { usePreferences } from '@/hooks/usePreferences';
import { useTheme } from '@/hooks/useTheme';
import {
  ChevronRight,
  FileText,
  LayoutGrid,
  LogOut,
  Moon,
  Repeat,
  SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import {
  SettingsDesktopView,
  type SettingsDialogKey,
} from './SettingsDesktopView';

type SettingsLocationState = {
  settingsDialog?: Exclude<SettingsDialogKey, null>;
} | null;

function getInitials(name: string, fallback: string) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return initials || fallback;
}

type SettingsMobileViewProps = {
  isLoggingOut: boolean;
  onLogout: () => void;
  onNavigate: (path: string) => void;
  themeLabel: string;
  userEmail: string;
  userInitials: string;
  userName: string;
  userPhotoUrl?: string | null;
};

function SettingsMobileView({
  isLoggingOut,
  onLogout,
  onNavigate,
  themeLabel,
  userEmail,
  userInitials,
  userName,
  userPhotoUrl,
}: SettingsMobileViewProps) {
  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <header className="space-y-1">
        <h1 className="text-[1.36rem] font-bold leading-tight text-app-text">
          Configurações
        </h1>
        <p className="text-[0.8rem] leading-5 text-app-muted">
          Personalize sua experiência
        </p>
      </header>

      <ProfileCard
        name={userName}
        email={userEmail}
        initials={userInitials}
        photoUrl={userPhotoUrl}
        onClick={() => onNavigate('/settings/profile')}
      />

      <SettingsSection title="Financeiro">
        <SettingsItem
          title="Faturas"
          description="Acompanhe e pague as faturas dos cartões"
          icon={FileText}
          onClick={() => onNavigate('/invoices')}
        />
        <SettingsItem
          title="Categorias"
          description="Organize gastos e receitas"
          icon={LayoutGrid}
          onClick={() => onNavigate('/categories')}
        />
        <SettingsItem
          title="Recorrências"
          description="Assinaturas e despesas fixas"
          icon={Repeat}
          onClick={() => onNavigate('/recurring')}
        />
      </SettingsSection>

      <SettingsSection title="Preferências">
        <SettingsItem
          title="Tema"
          description="Escolha entre claro, escuro ou automático"
          icon={Moon}
          badge={themeLabel}
          onClick={() => onNavigate('/settings/theme')}
        />
        <SettingsItem
          title="Preferências gerais"
          description="Moeda e datas"
          icon={SlidersHorizontal}
          onClick={() => onNavigate('/settings/preferences')}
        />
      </SettingsSection>

      <button
        type="button"
        onClick={onLogout}
        disabled={isLoggingOut}
        className="flex h-14 w-full items-center justify-center gap-3 rounded-2xl border border-danger-border bg-danger-surface/60 px-4 text-[0.9rem] font-semibold text-danger-text shadow-lg shadow-black/15 transition-colors hover:bg-danger-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <LogOut aria-hidden="true" className="h-5 w-5" />
        <span>{isLoggingOut ? 'Saindo...' : 'Sair da conta'}</span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 opacity-0" />
      </button>
    </div>
  );
}

export function SettingsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, user } = useAuth();
  const { preferences } = usePreferences();
  const { theme } = useTheme();
  const isDesktopViewport = useIsDesktop();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const locationState = location.state as SettingsLocationState;
  const initialDialog: SettingsDialogKey =
    locationState?.settingsDialog ?? null;

  const userName = user?.displayName || user?.email?.split('@')[0] || 'Usuário';
  const userEmail = user?.email || 'E-mail não informado';
  const userInitials = getInitials(userName, 'U');
  const userPhotoUrl = user?.photoURL;
  const themeLabel =
    theme === 'system' ? 'Automático' : theme === 'dark' ? 'Escuro' : 'Claro';
  const preferencesSummary = `${preferences.currency} • ${preferences.dateFormat}`;

  async function handleLogout() {
    setIsLoggingOut(true);

    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  }

  const sharedProps = {
    isLoggingOut,
    onLogout: handleLogout,
    preferencesSummary,
    themeLabel,
    userEmail,
    userInitials,
    userName,
    userPhotoUrl,
  };

  if (isDesktopViewport) {
    return (
      <SettingsDesktopView {...sharedProps} initialDialog={initialDialog} />
    );
  }

  return (
    <SettingsMobileView
      {...sharedProps}
      onNavigate={(path) => navigate(path)}
    />
  );
}
