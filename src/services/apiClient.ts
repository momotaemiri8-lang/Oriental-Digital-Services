// Session token held strictly in JS memory; HttpOnly session cookie also authenticates same-origin requests
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (options.body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  const text = await res.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { error: text };
    }
  }

  if (!res.ok) {
    const errMsg =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `Request failed (HTTP ${res.status})`;
    throw new Error(errMsg);
  }

  return payload as T;
}

export async function uploadRealFile(
  file: File,
  options?: { kind?: 'customer_upload' | 'deliverable' | 'payment_proof'; orderId?: string }
): Promise<{
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: string;
  uploadedAt: string;
}> {
  const fd = new FormData();
  fd.append('file', file);
  if (options?.kind) fd.append('kind', options.kind);
  if (options?.orderId) fd.append('orderId', options.orderId);
  const res = await apiRequest<{
    file: {
      id: string;
      name: string;
      mimeType: string;
      sizeBytes: number;
      kind: string;
      uploadedAt: string;
    };
  }>('/api/files/upload', { method: 'POST', body: fd });
  return res.file;
}

export async function downloadProtectedFile(fileId: string, filename: string): Promise<void> {
  const headers = new Headers();
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
  const res = await fetch(`/api/files/${encodeURIComponent(fileId)}`, {
    headers,
    credentials: 'same-origin',
  });
  if (!res.ok) {
    throw new Error('Could not download file. Please verify you are signed in.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadProtectedDocumentPdf(
  documentId: string,
  variant: 'trial' | 'clean',
  filename: string
): Promise<void> {
  const headers = new Headers();
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
  const res = await fetch(
    `/api/documents/${encodeURIComponent(documentId)}/download?variant=${variant}`,
    { headers, credentials: 'same-origin' }
  );
  if (!res.ok) {
    let msg = 'Could not download document PDF.';
    try {
      const errJson = (await res.json()) as { error?: string };
      if (errJson?.error) msg = errJson.error;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadPdfBase64(base64: string, filename: string): void {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function csvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatNgn(amount: number): string {
  return `₦${Number(amount || 0).toLocaleString('en-NG')}`;
}

export function buildWhatsAppUrl(whatsappNumber: string, message: string): string {
  const digits = (whatsappNumber || '2347068128334').replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
