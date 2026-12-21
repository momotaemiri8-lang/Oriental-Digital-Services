import type {
  MailAccount,
  MailDomain,
  MailMessageDetail,
  MailMessageSummary,
} from '../types';
import { getApiEndpoints } from './apiConfig';

function getMailApi(): string {
  return getApiEndpoints().mailBase;
}

function randomString(length: number): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as {
      'hydra:description'?: string;
      message?: string;
      detail?: string;
    };
    return data['hydra:description'] || data.detail || data.message || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchDomains(): Promise<MailDomain[]> {
  const res = await fetch(`${getMailApi()}/domains`, {
    headers: { Accept: 'application/ld+json' },
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Could not load available email domains.'));
  }
  const data = (await res.json()) as { 'hydra:member'?: MailDomain[] };
  const active = (data['hydra:member'] ?? []).filter((d) => d.isActive !== false);
  if (active.length === 0) {
    throw new Error('No active temporary email domains are available right now.');
  }
  return active;
}

export async function createMailbox(options?: {
  domain?: string;
  customPrefix?: string;
}): Promise<MailAccount> {
  const domains = await fetchDomains();
  const chosenDomain =
    options?.domain && domains.some((d) => d.domain === options.domain)
      ? options.domain
      : domains[0].domain;

  const isCustom = Boolean(options?.customPrefix && options.customPrefix.trim().length > 0);
  const attempts = isCustom ? 1 : 3;

  for (let i = 0; i < attempts; i++) {
    const localPart = isCustom
      ? options!.customPrefix!.trim().toLowerCase()
      : `vb${randomString(8)}`;
    const address = `${localPart}@${chosenDomain}`;
    const password = `Vb!${randomString(14)}`;

    const accountRes = await fetch(`${getMailApi()}/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, password }),
    });

    if (!accountRes.ok) {
      if (accountRes.status === 422 && !isCustom && i < attempts - 1) {
        continue;
      }
      const msg = await parseErrorMessage(
        accountRes,
        isCustom
          ? 'That username is already taken or invalid. Try a different prefix.'
          : 'Failed to create a disposable email address.'
      );
      throw new Error(msg);
    }

    const accountData = (await accountRes.json()) as {
      id: string;
      address: string;
      createdAt?: string;
    };

    const tokenRes = await fetch(`${getMailApi()}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, password }),
    });

    if (!tokenRes.ok) {
      throw new Error(await parseErrorMessage(tokenRes, 'Mailbox created, but sign-in failed.'));
    }

    const tokenData = (await tokenRes.json()) as { token: string };

    return {
      id: accountData.id,
      address: accountData.address,
      password,
      token: tokenData.token,
      domain: chosenDomain,
      createdAt: accountData.createdAt || new Date().toISOString(),
    };
  }

  throw new Error('Could not generate a unique email address. Please try again.');
}

export async function refreshToken(address: string, password: string): Promise<string> {
  const res = await fetch(`${getMailApi()}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address, password }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Session expired. Generate a new address.'));
  }
  const data = (await res.json()) as { token: string };
  return data.token;
}

export async function listMessages(token: string): Promise<MailMessageSummary[]> {
  const res = await fetch(`${getMailApi()}/messages?page=1`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/ld+json',
    },
  });
  if (res.status === 401) {
    const err = new Error('UNAUTHORIZED');
    err.name = 'UnauthorizedError';
    throw err;
  }
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Could not fetch inbox messages.'));
  }
  const data = (await res.json()) as { 'hydra:member'?: MailMessageSummary[] };
  return data['hydra:member'] ?? [];
}

export async function getMessageDetail(
  token: string,
  id: string
): Promise<MailMessageDetail> {
  const res = await fetch(`${getMailApi()}/messages/${encodeURIComponent(id)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/ld+json',
    },
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Could not load message contents.'));
  }
  return (await res.json()) as MailMessageDetail;
}

export async function deleteMessage(token: string, id: string): Promise<void> {
  const res = await fetch(`${getMailApi()}/messages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok && res.status !== 204 && res.status !== 404) {
    throw new Error(await parseErrorMessage(res, 'Could not delete message.'));
  }
}
