import { logger } from './logger.ts';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isEmailDeliveryEnabled(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export async function sendBrandedEmail(params: {
  to: string;
  subject: string;
  heading: string;
  bodyParagraphs: string[];
  actionUrl?: string;
  actionLabel?: string;
}): Promise<{ delivered: boolean; mode: 'live' | 'disabled' }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || 'Oriental Digital Services <hello@orientalservices.com.ng>';

  if (!apiKey) {
    logger.info('Email skipped (no RESEND_API_KEY configured)', {
      to: params.to,
      subject: params.subject,
    });
    return { delivered: false, mode: 'disabled' };
  }

  const safeHeading = escapeHtml(params.heading);
  const safeBody = params.bodyParagraphs
    .map((p) => `<p style="margin:0 0 12px;color:#334155;font-size:14px;line-height:1.6">${escapeHtml(p)}</p>`)
    .join('');

  const cta =
    params.actionUrl && /^https?:\/\//i.test(params.actionUrl)
      ? `<p style="margin:20px 0 0"><a href="${escapeHtml(params.actionUrl)}" style="display:inline-block;background:#0A1128;color:#ffffff;padding:10px 20px;border-radius:6px;text-decoration:none;font-size:13px;font-weight:600">${escapeHtml(params.actionLabel || 'Open Dashboard')}</a></p>`
      : '';

  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,sans-serif;background:#F7F6F2;padding:24px"><div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden"><div style="background:#0A1128;padding:20px 24px;color:#ffffff"><strong style="font-size:16px">Oriental Digital Services</strong><div style="font-size:11px;color:#EAB308;margin-top:4px;letter-spacing:0.12em">I DESIGN. I EDIT. I DELIVER.</div></div><div style="padding:24px"><h1 style="margin:0 0 14px;color:#0A1128;font-size:20px">${safeHeading}</h1>${safeBody}${cta}</div><div style="padding:14px 24px;background:#F7F6F2;font-size:11px;color:#64748b">Oriental Digital Services · www.orientalservices.com.ng · WhatsApp +234 706 812 8334</div></div></body></html>`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html,
        text: `${params.heading}\n\n${params.bodyParagraphs.join('\n\n')}`,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      logger.warn('Resend email delivery returned non-OK', { status: res.status });
      return { delivered: false, mode: 'live' };
    }
    return { delivered: true, mode: 'live' };
  } catch (err) {
    logger.warn('Email delivery failed', { error: err instanceof Error ? err.message : 'unknown' });
    return { delivered: false, mode: 'live' };
  } finally {
    clearTimeout(timeout);
  }
}
