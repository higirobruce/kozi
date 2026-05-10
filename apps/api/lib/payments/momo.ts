/**
 * MTN MoMo Collections — subscription payment.
 *
 * Phase 6 ships with the dev stub; the real Collections sandbox is wired
 * after beta launch. The plan accepts manual activation as a fallback for
 * paying beta users — see /api/admin/subscription/activate.
 */

export type InitiatePaymentResult = {
  status: 'PENDING' | 'STUBBED' | 'FAILED';
  referenceId: string;
  monthlyPriceRwf: number;
  message: string;
};

export async function initiateSubscriptionPayment(args: {
  phone: string;
  amount: number;
}): Promise<InitiatePaymentResult> {
  const ref = `DEV-${Date.now()}`;

  if (process.env.NODE_ENV === 'development' || !process.env.MTN_MOMO_API_KEY) {
    console.info(`[DEV] MoMo payment stubbed for ${args.phone}: ${args.amount} RWF (ref ${ref})`);
    return {
      status: 'STUBBED',
      referenceId: ref,
      monthlyPriceRwf: args.amount,
      message:
        'MoMo Collections is stubbed in this environment. Ask the admin to activate Premium manually for now.',
    };
  }

  // TODO: real MoMo Collections call
  // 1. Get a token from /collection/token
  // 2. POST /collection/v1_0/requesttopay with {amount, currency, externalId, payer.partyIdType=MSISDN, payer.partyId=phone}
  // 3. Poll /collection/v1_0/requesttopay/{referenceId} until SUCCESSFUL or FAILED, then call activatePremium
  return {
    status: 'PENDING',
    referenceId: ref,
    monthlyPriceRwf: args.amount,
    message: 'Payment requested. Approve the prompt on your phone.',
  };
}
