'use client';

import { PLCard } from './PLCard';
import { TaxCard } from './TaxCard';
import { LoanReadinessCard } from './LoanReadinessCard';
import { InvoicePreviewCard } from './InvoicePreviewCard';
import { ConfirmTxnCard } from './ConfirmTxnCard';
import { TxnSavedCard } from './TxnSavedCard';
import { InvoiceSavedCard } from './InvoiceSavedCard';
import { ConfirmTaxFilingCard } from './ConfirmTaxFilingCard';
import { TaxFiledCard } from './TaxFiledCard';
import type { ChatCard } from '@/lib/chat/types';

export function CardDispatcher({
  card,
  onAction,
  actionsDisabled,
}: {
  card: ChatCard;
  onAction?: (text: string) => void;
  actionsDisabled?: boolean;
}) {
  switch (card.kind) {
    case 'PL':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <PLCard pl={card.data as any} />;
    case 'TAX':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <TaxCard data={card.data as any} />;
    case 'LOAN':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <LoanReadinessCard score={card.data as any} />;
    case 'INVOICE_PREVIEW':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <InvoicePreviewCard data={card.data as any} />;
    case 'CONFIRM_TXN':
      return (
        <ConfirmTxnCard
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          data={card.data as any}
          onAction={onAction}
          actionsDisabled={actionsDisabled}
        />
      );
    case 'TXN_SAVED':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <TxnSavedCard data={card.data as any} />;
    case 'INVOICE_SAVED':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <InvoiceSavedCard data={card.data as any} />;
    case 'CONFIRM_TAX_FILING':
      return (
        <ConfirmTaxFilingCard
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          data={card.data as any}
          onAction={onAction}
          actionsDisabled={actionsDisabled}
        />
      );
    case 'TAX_FILED':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <TaxFiledCard data={card.data as any} />;
    default:
      return null;
  }
}
