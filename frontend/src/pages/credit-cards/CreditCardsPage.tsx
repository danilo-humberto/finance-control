import { Edit3, Trash2 } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { CardFormDialog } from '@/components/credit-cards/CardFormDialog';
import { ActionSheet } from '@/components/modals/ActionSheet';
import { ConfirmDialog } from '@/components/modals/ConfirmDialog';
import { CardFormSheet } from '@/components/sheets/CardFormSheet';
import { useIsDesktop } from '@/hooks/useIsDesktop';

import { CreditCardsDesktopView } from './CreditCardsDesktopView';
import { CreditCardsMobileView } from './CreditCardsMobileView';
import { useCreditCardsPageData } from './useCreditCardsPageData';

export function CreditCardsPage() {
  const creditCardsData = useCreditCardsPageData();
  const isDesktopViewport = useIsDesktop();
  const previousViewportRef = useRef(isDesktopViewport);

  useEffect(() => {
    if (previousViewportRef.current !== isDesktopViewport) {
      previousViewportRef.current = isDesktopViewport;
      creditCardsData.onCardSheetOpenChange(false);
    }
  }, [isDesktopViewport, creditCardsData.onCardSheetOpenChange]);

  return (
    <>
      {isDesktopViewport ? (
        <CreditCardsDesktopView {...creditCardsData} />
      ) : (
        <CreditCardsMobileView {...creditCardsData} />
      )}

      <ActionSheet
        open={creditCardsData.actionSheetOpen}
        onOpenChange={creditCardsData.onActionSheetOpenChange}
        title={
          creditCardsData.selectedCard
            ? creditCardsData.selectedCard.name
            : 'Cartão'
        }
        actions={[
          {
            label: 'Editar cartão',
            description: 'Alterar dados e limite do cartão',
            icon: Edit3,
            onClick: () => creditCardsData.onEditCard(),
          },
          {
            label: 'Excluir cartão',
            description: 'Remover este cartão da lista',
            icon: Trash2,
            variant: 'danger',
            onClick: () => creditCardsData.onDeleteCard(),
          },
        ]}
      />

      {isDesktopViewport ? (
        <CardFormDialog
          open={creditCardsData.cardSheetOpen}
          onOpenChange={creditCardsData.onCardSheetOpenChange}
          mode={creditCardsData.cardFormMode}
          submitting={creditCardsData.submittingCard}
          submitError={creditCardsData.cardSubmitError}
          initialData={creditCardsData.cardFormInitialData}
          onSubmit={creditCardsData.onCardSubmit}
          onDelete={creditCardsData.onCardFormDelete}
        />
      ) : (
        <CardFormSheet
          open={creditCardsData.cardSheetOpen}
          onOpenChange={creditCardsData.onCardSheetOpenChange}
          mode={creditCardsData.cardFormMode}
          closeOnSubmit={false}
          submitting={creditCardsData.submittingCard}
          submitError={creditCardsData.cardSubmitError}
          initialData={creditCardsData.cardFormInitialData}
          onSubmit={creditCardsData.onCardSubmit}
          onDelete={creditCardsData.onCardFormDelete}
        />
      )}

      <ConfirmDialog
        open={creditCardsData.deleteDialogOpen}
        onOpenChange={creditCardsData.onDeleteDialogOpenChange}
        title="Excluir cartão"
        description="Tem certeza que deseja excluir este cartão?"
        confirmText="Excluir"
        cancelText="Cancelar"
        variant="danger"
        confirming={creditCardsData.deletingCard}
        onConfirm={creditCardsData.onConfirmDelete}
      />
    </>
  );
}
