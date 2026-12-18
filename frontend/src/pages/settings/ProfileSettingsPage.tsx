import { AuthMessage } from '@/components/auth/AuthMessage';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { UserAvatar } from '@/components/user/UserAvatar';
import { useAuth } from '@/hooks/useAuth';
import { getFirebaseErrorMessage } from '@/utils/firebaseErrors';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';

const desktopMediaQuery = '(min-width: 1024px)';

type FeedbackMessage = {
  tone: 'error' | 'success' | 'info';
  message: string;
} | null;

type ProfileSettingsContentProps = {
  presentation?: 'page' | 'dialog';
};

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

function getProviderLabel(providerId?: string) {
  if (providerId === 'google.com') {
    return 'Google';
  }

  if (providerId === 'password') {
    return 'E-mail e senha';
  }

  return providerId || 'Firebase Auth';
}

function ProfilePasswordField({
  label,
  placeholder,
  value,
  onChange,
  leftIcon,
  autoComplete,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  leftIcon: ReactNode;
  autoComplete: string;
}) {
  const inputId = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      <Label
        htmlFor={inputId}
        className="block text-[0.76rem] font-medium text-app-text"
      >
        {label}
      </Label>
      <div className="relative">
        <Input
          id={inputId}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          leftIcon={leftIcon}
          autoComplete={autoComplete}
          className="pr-10"
        />
        <button
          type="button"
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          onClick={() => setVisible((current) => !current)}
          className="absolute right-2 top-0 flex h-11 items-center rounded-lg px-2 text-app-muted transition-colors hover:text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Eye aria-hidden="true" className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}

function ProfileColumn({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function ProfileSettingsContent({
  presentation = 'page',
}: ProfileSettingsContentProps) {
  const { changePassword, updateDisplayName, user } = useAuth();
  const userName = user?.displayName || user?.email?.split('@')[0] || 'Usuário';
  const userEmail = user?.email || 'E-mail não informado';
  const userPhotoUrl = user?.photoURL;
  const userInitials = getInitials(userName, 'U');
  const primaryProvider = user?.providerData[0];
  const providerLabel = getProviderLabel(primaryProvider?.providerId);
  const canChangePassword =
    user?.providerData.some((provider) => provider.providerId === 'password') ??
    false;
  const [name, setName] = useState(userName);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileMessage, setProfileMessage] = useState<FeedbackMessage>(null);
  const [passwordMessage, setPasswordMessage] = useState<FeedbackMessage>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  useEffect(() => {
    setName(userName);
  }, [userName]);

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileMessage(null);

    const nextName = name.trim();

    if (nextName.length < 2) {
      setProfileMessage({
        tone: 'error',
        message: 'Informe um nome com pelo menos 2 caracteres.',
      });
      return;
    }

    if (nextName === userName) {
      setProfileMessage({
        tone: 'info',
        message: 'Nenhuma alteração de nome para salvar.',
      });
      return;
    }

    try {
      setIsSavingProfile(true);
      await updateDisplayName(nextName);
      setProfileMessage({
        tone: 'success',
        message: 'Nome atualizado com sucesso.',
      });
    } catch (error) {
      setProfileMessage({
        tone: 'error',
        message: getFirebaseErrorMessage(error),
      });
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage(null);

    if (!canChangePassword) {
      setPasswordMessage({
        tone: 'info',
        message: 'A senha desta conta é gerenciada pelo provedor de login.',
      });
      return;
    }

    if (!currentPassword) {
      setPasswordMessage({
        tone: 'error',
        message: 'Informe sua senha atual.',
      });
      return;
    }

    if (newPassword.length < 6) {
      setPasswordMessage({
        tone: 'error',
        message: 'A nova senha deve ter pelo menos 6 caracteres.',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMessage({
        tone: 'error',
        message: 'A confirmação precisa ser igual à nova senha.',
      });
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordMessage({
        tone: 'error',
        message: 'A nova senha precisa ser diferente da senha atual.',
      });
      return;
    }

    try {
      setIsSavingPassword(true);
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage({
        tone: 'success',
        message: 'Senha atualizada com sucesso.',
      });
    } catch (error) {
      setPasswordMessage({
        tone: 'error',
        message: getFirebaseErrorMessage(error),
      });
    } finally {
      setIsSavingPassword(false);
    }
  }

  const profileSummary = (
    <section
      className="rounded-2xl border border-app-border bg-app-surface/75 p-3 text-center shadow-lg shadow-black/15"
      aria-label="Resumo do perfil"
    >
      <UserAvatar
        name={userName}
        email={userEmail}
        photoUrl={userPhotoUrl}
        fallback={userInitials}
        ariaLabel={`Avatar de ${userName || 'usuário'}`}
        className="mx-auto h-20 w-20 bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 text-[1.45rem] font-bold"
      />

      <h2 className="mt-3 truncate text-[1rem] font-semibold leading-5 text-app-text">
        {userName}
      </h2>
      <p className="mt-1 truncate text-[0.74rem] leading-4 text-app-muted">
        {userEmail}
      </p>

      <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-brand-500/15 px-2.5 py-1 text-[0.68rem] font-semibold text-brand-400">
        <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
        {providerLabel}
      </div>
    </section>
  );

  const editProfile = (
    <section className="space-y-2" aria-labelledby="profile-edit-title">
      <h2
        id="profile-edit-title"
        className="text-[0.94rem] font-semibold leading-tight text-app-muted"
      >
        Editar perfil
      </h2>

      <form
        className="space-y-3 rounded-2xl border border-app-border bg-app-surface/75 p-3 shadow-lg shadow-black/15"
        onSubmit={handleProfileSubmit}
      >
        <Input
          label="Nome completo"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Seu nome completo"
          leftIcon={<User aria-hidden="true" className="h-4 w-4" />}
          autoComplete="name"
        />

        {profileMessage ? (
          <AuthMessage tone={profileMessage.tone}>
            {profileMessage.message}
          </AuthMessage>
        ) : null}

        <Button
          type="submit"
          className="h-10 w-full rounded-xl"
          loading={isSavingProfile}
          leftIcon={<Save aria-hidden="true" className="h-4 w-4" />}
        >
          Salvar nome
        </Button>
      </form>
    </section>
  );

  const passwordSettings = (
    <section className="space-y-2" aria-labelledby="profile-password-title">
      <h2
        id="profile-password-title"
        className="text-[0.94rem] font-semibold leading-tight text-app-muted"
      >
        Senha
      </h2>

      {canChangePassword ? (
        <form
          className="space-y-3 rounded-2xl border border-app-border bg-app-surface/75 p-3 shadow-lg shadow-black/15"
          onSubmit={handlePasswordSubmit}
        >
          <ProfilePasswordField
            label="Senha atual"
            placeholder="Digite sua senha atual"
            value={currentPassword}
            onChange={setCurrentPassword}
            leftIcon={<Lock aria-hidden="true" className="h-4 w-4" />}
            autoComplete="current-password"
          />

          <ProfilePasswordField
            label="Nova senha"
            placeholder="Mínimo de 6 caracteres"
            value={newPassword}
            onChange={setNewPassword}
            leftIcon={<KeyRound aria-hidden="true" className="h-4 w-4" />}
            autoComplete="new-password"
          />

          <ProfilePasswordField
            label="Confirmar nova senha"
            placeholder="Repita a nova senha"
            value={confirmPassword}
            onChange={setConfirmPassword}
            leftIcon={<KeyRound aria-hidden="true" className="h-4 w-4" />}
            autoComplete="new-password"
          />

          {passwordMessage ? (
            <AuthMessage tone={passwordMessage.tone}>
              {passwordMessage.message}
            </AuthMessage>
          ) : null}

          <Button
            type="submit"
            className="h-10 w-full rounded-xl"
            loading={isSavingPassword}
            leftIcon={<Save aria-hidden="true" className="h-4 w-4" />}
          >
            Atualizar senha
          </Button>
        </form>
      ) : (
        <div className="rounded-2xl border border-app-border bg-app-surface/75 p-3 shadow-lg shadow-black/15">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-app-icon text-brand-400">
              <KeyRound aria-hidden="true" className="h-4 w-4" />
            </span>

            <div className="min-w-0">
              <p className="text-[0.86rem] font-semibold leading-5 text-app-text">
                Senha gerenciada pelo provedor
              </p>
              <p className="mt-1 text-[0.72rem] leading-5 text-app-muted">
                Essa conta usa {providerLabel}. Para trocar a senha, acesse as
                configurações desse provedor de login.
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );

  if (presentation === 'dialog') {
    return (
      <div className="grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <ProfileColumn>{profileSummary}</ProfileColumn>
        <ProfileColumn>
          {editProfile}
          {passwordSettings}
        </ProfileColumn>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {profileSummary}
      {editProfile}
      {passwordSettings}
    </div>
  );
}

export function ProfileSettingsPage() {
  const navigate = useNavigate();
  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    window.matchMedia(desktopMediaQuery).matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia(desktopMediaQuery);
    const handleViewportChange = (event: MediaQueryListEvent) => {
      setIsDesktopViewport(event.matches);
    };

    mediaQuery.addEventListener('change', handleViewportChange);

    return () => {
      mediaQuery.removeEventListener('change', handleViewportChange);
    };
  }, []);

  if (isDesktopViewport) {
    return (
      <Navigate
        to="/settings"
        replace
        state={{ settingsDialog: 'profile' }}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <header className="flex items-start gap-3">
        <button
          type="button"
          aria-label="Voltar para configurações"
          onClick={() => navigate('/settings')}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-app-border bg-app-surface text-app-text shadow-lg shadow-black/15 transition-colors hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <h1 className="text-[1.36rem] font-bold leading-tight text-app-text">
            Perfil
          </h1>
          <p className="mt-1 text-[0.8rem] leading-5 text-app-muted">
            Dados pessoais e informações da conta
          </p>
        </div>
      </header>

      <ProfileSettingsContent />
    </div>
  );
}
