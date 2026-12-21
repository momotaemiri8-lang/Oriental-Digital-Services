import crypto from 'crypto';

export function getActivePaymentProvider(): 'paystack' | 'flutterwave' | null {
  if (process.env.PAYSTACK_SECRET_KEY?.trim()) return 'paystack';
  if (process.env.FLUTTERWAVE_SECRET_KEY?.trim()) return 'flutterwave';
  return null;
}

export async function initializePaystackPayment(params: {
  email: string;
  amountNgn: number;
  reference: string;
  callbackUrl: string;
}): Promise<{ authorizationUrl: string; reference: string }> {
  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) throw new Error('PAYSTACK_SECRET_KEY is not configured.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: params.email,
        amount: Math.round(params.amountNgn * 100), // Paystack expects kobo
        currency: 'NGN',
        reference: params.reference,
        callback_url: params.callbackUrl,
      }),
      signal: controller.signal,
    });
    const data = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; reference?: string };
    };
    if (!res.ok || !data.status || !data.data?.authorization_url) {
      throw new Error(data.message || 'Unable to initialize payment gateway.');
    }
    return {
      authorizationUrl: data.data.authorization_url,
      reference: data.data.reference || params.reference,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function verifyPaystackSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret || !signatureHeader) return false;
  const computed = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  const a = Buffer.from(computed);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function verifyPaystackTransaction(reference: string): Promise<{
  paid: boolean;
  amountNgn: number;
  currency: string;
}> {
  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) throw new Error('PAYSTACK_SECRET_KEY is not configured.');
  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const data = (await res.json()) as {
    status?: boolean;
    data?: { status?: string; amount?: number; currency?: string };
  };
  return {
    paid: Boolean(data.status && data.data?.status === 'success'),
    amountNgn: Math.round((data.data?.amount ?? 0) / 100),
    currency: String(data.data?.currency || 'NGN'),
  };
}
