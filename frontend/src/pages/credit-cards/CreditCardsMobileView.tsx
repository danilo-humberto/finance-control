import {
  CardsSummary,
} from '@/components/credit-cards/CardsSummary';
import { CreditCardListItem } from '@/components/credit-cards/CreditCardListItem';
import { AuthMessage } from '@/components/auth/AuthMessage';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  CreditCard as CreditCardIcon,
  LoaderCircle,
  Plus,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { type CreditCardsPageData } from './useCreditCardsPageData';

type CreditCardsMobileViewProps = CreditCardsPageData;

function CreditCardsLoadingState() {
  return (
    <div className="space-y-2.5" aria-label="Carregando cartões">
      {[0, 1, 2].map((item) => (
        <article
          key={item}
          className="grid grid-cols-[5.75rem_1fr] gap-2.5 rounded-2xl border border-app-border bg-app-surface/75 p-2.5 shadow-lg shadow-black/15"
        >
          <div className="h-[4.05rem] animate-pulse rounded-xl bg-app-elevated" />
          <div className="space-y-2 py-1">
            <div className="h-3.5 w-24 animate-pulse rounded-full bg-app-elevated" />
            <div className="h-2.5 w-20 animate-pulse rounded-full bg-app-elevated" />
            <div className="mt-3 h-3 w-32 animate-pulse rounded-full bg-app-elevated" />
            <div className="h-2.5 w-28 animate-pulse rounded-full bg-app-elevated" />
          </div>
        </article>
      ))}
    </div>
  );
}

export function CreditCardsMobileView({
  cardItems,
  feedbackMessage,
  loadError,
  loading,
  onCardMenuClick,
  onCreateClick,
  onRetryLoad,
  summary,
}: CreditCardsMobileViewProps) {
  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <header className="space-y-3">
        <div className="min-w-0">
          <h1 className="text-[1.36rem] font-bold leading-tight text-app-text">
            Cartões
          </h1>
          <p className="mt-1 text-[0.8rem] leading-5 text-app-muted">
            Gerencie seus cartões de crédito
          </p>
        </div>

        <nav
          aria-label="Alternar entre cartões e faturas"
          className="grid grid-cols-2 rounded-xl border border-app-border bg-app-surface/75 p-1"
        >
          <span
            aria-current="page"
            className="flex min-h-[40px] items-center justify-center rounded-lg bg-accent-surface text-xs font-semibold text-accent-text shadow-sm"
          >
            Meus cartões
          </span>
          <Link
            to="/invoices"
            className="flex min-h-[40px] items-center justify-center rounded-lg text-xs font-semibold text-app-muted transition-colors hover:text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            Faturas
          </Link>
        </nav>
      </header>

      {feedbackMessage ? (
        <AuthMessage tone={feedbackMessage.tone}>
          {feedbackMessage.message}
        </AuthMessage>
      ) : null}

      <CardsSummary summary={summary} loading={loading} />

      <section className="space-y-2" aria-labelledby="credit-cards-title">
        <h2
          id="credit-cards-title"
          className="text-[0.94rem] font-semibold leading-tight"
        >
          Meus cartões
        </h2>

        {loading ? (
          <CreditCardsLoadingState />
        ) : loadError ? (
          <EmptyState
            icon={
              <LoaderCircle
                aria-hidden="true"
                className="h-5 w-5 text-brand-400"
              />
            }
            title="Não foi possível carregar os cartões"
            description={loadError}
            action={
              <Button type="button" onClick={onRetryLoad}>
                Tentar novamente
              </Button>
            }
          />
        ) : cardItems.length === 0 ? (
          <EmptyState
            icon={<CreditCardIcon aria-hidden="true" className="h-5 w-5" />}
            title="Nenhum cartão cadastrado"
            description="Cadastre seu primeiro cartão para acompanhar suas faturas."
            action={
              <Button
                type="button"
                leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
                onClick={onCreateClick}
              >
                Adicionar cartão
              </Button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {cardItems.map((cardItem) => (
              <CreditCardListItem
                key={cardItem.id}
                card={cardItem}
                onMenuClick={() => onCardMenuClick(cardItem.source)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
