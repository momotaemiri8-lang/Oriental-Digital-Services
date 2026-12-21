import { fileDropProps } from '../../utils/fileDrop';
import { copyToClipboard } from '../../utils/device';
import {
  Check,
  Copy,
  CreditCard,
  Download,
  FileText,
  Lock,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  apiRequest,
  downloadPdfBase64,
  downloadProtectedDocumentPdf,
  formatNgn,
  uploadRealFile,
} from '../../services/apiClient';
import type {
  AppRoute,
  CustomerDocument,
  DocumentTemplate,
  PublicUser,
  ServiceCategory,
  SiteConfig,
  WatermarkConfig,
} from '../../types';

interface GeneratedDraft {
  documentTitle: string;
  disclaimer: string;
  formattedBody: string;
  missingItems: string[];
}

interface DocumentCentreViewProps {
  templates: DocumentTemplate[];
  siteConfig: SiteConfig;
  user: PublicUser | null;
  onNavigate: (
    route: AppRoute,
    options?: { category?: ServiceCategory | 'all'; serviceSlug?: string; subTab?: string }
  ) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

function getEffectiveTemplatePrice(tpl?: DocumentTemplate, includeOptional = false): number {
  if (!tpl) return 0;
  const base = Math.max(0, Math.round(Number(tpl.priceNgn) || 0));
  const disc = Math.min(90, Math.max(0, Number(tpl.discountPercent) || 0));
  const discounted = Math.round(base * (1 - disc / 100));
  const opt = includeOptional ? Math.max(0, Math.round(Number(tpl.optionalFeeNgn) || 0)) : 0;
  return discounted + opt;
}

export function DocumentCentreView({
  templates,
  siteConfig,
  user,
  onNavigate,
  onNotify,
}: DocumentCentreViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(templates[0]?.id ?? '');
  const activeTemplate = templates.find((t) => t.id === selectedId) ?? templates[0];
  const [fields, setFields] = useState<Record<string, string>>({});
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [draft, setDraft] = useState<GeneratedDraft | null>(null);
  const [createdDoc, setCreatedDoc] = useState<CustomerDocument | null>(null);
  const [guestPdfBase64, setGuestPdfBase64] = useState<string | null>(null);
  const [wmConfig, setWmConfig] = useState<WatermarkConfig | null>(
    siteConfig.watermarkConfig ?? null
  );
  const [editedTitle, setEditedTitle] = useState('');
  const [editedBody, setEditedBody] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Payment submission panel state
  const activeMethods = useMemo(
    () => (siteConfig.paymentMethods || []).filter((m) => m.active),
    [siteConfig.paymentMethods]
  );
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedMethodId, setSelectedMethodId] = useState('');
  const [applyOptionalFee, setApplyOptionalFee] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [proofFile, setProofFile] = useState<{ id: string; name: string } | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const selectedMethod =
    activeMethods.find((m) => m.id === selectedMethodId) ?? activeMethods[0] ?? null;

  const categories = useMemo(
    () => ['all', ...Array.from(new Set(templates.map((t) => t.category)))],
    [templates]
  );

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (!q) return true;
      return `${t.title} ${t.summary} ${t.category}`.toLowerCase().includes(q);
    });
  }, [templates, search, categoryFilter]);

  const isDraftWatermark =
    activeTemplate?.classification === 'draft_legal' ||
    activeTemplate?.classification === 'draft_property';

  const watermarkWording = wmConfig?.wording || 'TRIAL SAMPLE';
  const watermarkSub = wmConfig?.supportingText || 'UNPAID PREVIEW COPY';
  const watermarkAngle = wmConfig?.rotationAngle ?? 40;
  const watermarkColor = wmConfig?.color || '#B91C1C';

  const handleSelectTemplate = (id: string) => {
    setSelectedId(id);
    setFields({});
    setDraft(null);
    setCreatedDoc(null);
    setGuestPdfBase64(null);
    setEditedTitle('');
    setEditedBody('');
    setSavedOk(false);
    setPayModalOpen(false);
    setApplyOptionalFee(false);
    setPaymentRef('');
    setPaymentNote('');
    setProofFile(null);
    setError(null);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTemplate) return;
    setGenerating(true);
    setError(null);
    setSavedOk(false);
    try {
      const res = await apiRequest<{
        draft: GeneratedDraft;
        document?: CustomerDocument;
        watermarkedPdfBase64?: string;
        watermarkConfig?: WatermarkConfig;
      }>('/api/ai/document', {
        method: 'POST',
        body: JSON.stringify({
          templateId: activeTemplate.id,
          fields,
        }),
      });
      setDraft(res.draft);
      setEditedTitle(res.draft.documentTitle);
      setEditedBody(res.draft.formattedBody);
      if (res.document) {
        setCreatedDoc(res.document);
        setSavedOk(true);
        setGuestPdfBase64(null);
      } else if (res.watermarkedPdfBase64) {
        setCreatedDoc(null);
        setGuestPdfBase64(res.watermarkedPdfBase64);
      }
      if (res.watermarkConfig) setWmConfig(res.watermarkConfig);
      onNotify(
        res.document
          ? 'Trial sample generated and saved to My Documents with TRIAL SAMPLE watermark.'
          : 'Watermarked trial sample generated. Sign in to save or purchase the clean final PDF.',
        'success'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate document.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadTrialPdf = async () => {
    if (!draft || !activeTemplate) return;
    const safeFile = `${(editedTitle || draft.documentTitle)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'oriental-document'}-TRIAL-SAMPLE.pdf`;

    try {
      if (createdDoc) {
        await downloadProtectedDocumentPdf(createdDoc.id, 'trial', safeFile);
        onNotify('Watermarked TRIAL SAMPLE PDF downloaded.', 'success');
      } else if (guestPdfBase64) {
        downloadPdfBase64(guestPdfBase64, safeFile);
        onNotify('Watermarked TRIAL SAMPLE PDF downloaded.', 'success');
      } else {
        onNotify('Please regenerate the trial sample to download its PDF.', 'info');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not download trial PDF.', 'error');
    }
  };

  const handleSaveChanges = async () => {
    if (!draft || !activeTemplate) return;
    if (!user) {
      onNotify('Please sign in to save documents and unlock the clean final version.', 'info');
      onNavigate('auth');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (createdDoc) {
        const res = await apiRequest<{ document: CustomerDocument }>(
          `/api/documents/${createdDoc.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              title: editedTitle || draft.documentTitle,
              content: editedBody || draft.formattedBody,
            }),
          }
        );
        setCreatedDoc(res.document);
        setSavedOk(true);
        onNotify('Trial draft updates saved & trial PDF updated.', 'success');
      } else {
        const res = await apiRequest<{ document: CustomerDocument }>('/api/documents', {
          method: 'POST',
          body: JSON.stringify({
            templateId: activeTemplate.id,
            title: editedTitle || draft.documentTitle,
            category: activeTemplate.category,
            classification: activeTemplate.classification,
            content: editedBody || draft.formattedBody,
            disclaimer: draft.disclaimer,
          }),
        });
        setCreatedDoc(res.document);
        setSavedOk(true);
        onNotify('Saved as Trial Sample in My Documents.', 'success');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save document.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenPayment = async () => {
    if (!user) {
      onNotify('Please sign in or create an account to purchase the clean final document.', 'info');
      onNavigate('auth');
      return;
    }
    if (!createdDoc && draft && activeTemplate) {
      // Save draft first so payment attaches to a persistent server record
      await handleSaveChanges();
    }
    if (activeMethods.length > 0 && !selectedMethodId) {
      setSelectedMethodId(activeMethods[0].id);
    }
    setPayModalOpen(true);
  };

  const handleUploadProof = async (file: File) => {
    setUploadingProof(true);
    try {
      const stored = await uploadRealFile(file, { kind: 'payment_proof' });
      setProofFile({ id: stored.id, name: stored.name });
      onNotify('Payment receipt uploaded securely.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Receipt upload failed.', 'error');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdDoc) {
      onNotify('Save your trial document first before submitting payment.', 'error');
      return;
    }
    if (!selectedMethod) {
      onNotify('Select an active payment method.', 'error');
      return;
    }
    if (selectedMethod.requiresProof && !paymentRef.trim()) {
      onNotify('Enter your transfer reference or payment confirmation ID.', 'error');
      return;
    }
    setSubmittingPayment(true);
    try {
      const res = await apiRequest<{ document: CustomerDocument }>(
        `/api/documents/${createdDoc.id}/submit-payment`,
        {
          method: 'POST',
          body: JSON.stringify({
            paymentMethodId: selectedMethod.id,
            paymentRef: paymentRef.trim(),
            paymentNote: paymentNote.trim(),
            proofFileId: proofFile?.id,
            applyOptionalFee,
          }),
        }
      );
      setCreatedDoc(res.document);
      setPayModalOpen(false);
      onNotify(
        'Payment submitted! Status is now Pending Verification. Once confirmed, your clean PDF will unlock automatically.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Payment submission failed.', 'error');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const copyText = (text: string, label: string) => {
    void copyToClipboard(text).then((ok) =>
      onNotify(ok ? `${label} copied` : 'Could not copy to clipboard', ok ? 'success' : 'error')
    );
  };

  const expectedAmount = activeTemplate
    ? getEffectiveTemplatePrice(activeTemplate, applyOptionalFee)
    : 0;
  const trialAllowed = activeTemplate?.trialEnabled !== false || user?.role === 'admin';

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-14 sm:px-8 lg:px-12">
      <div className="max-w-3xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#D4AF37]">
          AI Document Preparation Centre
        </p>
        <h1 className="mt-3 font-display text-[clamp(2.4rem,4.5vw,3.9rem)] font-normal leading-[1.05] text-white">
          Try free with <span className="italic text-[#F5D76E]">trial watermark</span>, unlock clean PDF on payment.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#A3A3A3]">
          Generate a full preview of any eligible AI document category before paying. Every unpaid trial PDF carries a permanently embedded <strong className="text-white">TRIAL SAMPLE</strong> watermark. Submit payment proof to receive the clean final PDF once confirmed by our team.
        </p>
      </div>

      {/* Compliance Guardrail Banner */}
      <div className="mt-7 flex items-start gap-3 border border-[#D4AF37]/40 bg-[#1C1608] px-5 py-4 text-xs leading-relaxed text-[#F5D76E]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F5D76E]" />
        <span>
          Oriental Digital Services never fabricates or alters official passports, visas, driver’s licences, government IDs, bank statements, transaction histories, proof of funds, property titles, customs approvals, or airline tickets. Legal &amp; property templates carry a DRAFT watermark and require professional review.
        </span>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        {/* Template Selector */}
        <aside className="space-y-3 lg:col-span-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A3A3A3]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates..."
              aria-label="Search document templates"
              className="w-full border border-[#2A2A2A] bg-[#121212] py-2 pl-9 pr-3 text-xs text-white placeholder:text-[#A3A3A3] focus:border-[#D4AF37]/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition ${
                  categoryFilter === cat
                    ? 'border-[#FACC15] bg-[#FACC15] text-[#0A0A0A]'
                    : 'border-[#2A2A2A] bg-[#121212] text-[#A3A3A3] hover:border-[#D4AF37]/60 hover:text-white'
                }`}
              >
                {cat === 'all' ? 'All' : cat}
              </button>
            ))}
          </div>

          <div className="space-y-2 pt-1">
            {filteredTemplates.map((tpl) => {
              const active = tpl.id === activeTemplate?.id;
              const finalPrice = getEffectiveTemplatePrice(tpl, false);
              const hasDiscount = (tpl.discountPercent ?? 0) > 0;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.id)}
                  className={`w-full border p-4 text-left transition ${
                    active
                      ? 'border-[#D4AF37] bg-[#15120A]'
                      : 'border-[#2A2A2A] bg-[#0A0A0A] hover:border-[#D4AF37]/50 hover:bg-[#121212]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                      {tpl.category}
                    </p>
                    <span
                      className={`font-mono text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 border ${
                        tpl.trialEnabled !== false
                          ? 'border-emerald-500/40 bg-[#0A1F14] text-emerald-300'
                          : 'border-rose-500/40 bg-[#220D10] text-rose-200'
                      }`}
                    >
                      {tpl.trialEnabled !== false ? 'Free Trial' : 'Paid Only'}
                    </span>
                  </div>
                  <p className="mt-1.5 font-display text-sm font-medium text-white">{tpl.title}</p>
                  <p className="mt-1 text-xs text-[#A3A3A3]">{tpl.summary}</p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#222] pt-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#F5D76E]">
                        {finalPrice > 0 ? formatNgn(finalPrice) : 'Custom Quote'}
                      </span>
                      {hasDiscount && (
                        <>
                          <span className="font-mono text-[10px] text-[#737373] line-through">
                            {formatNgn(tpl.priceNgn || 0)}
                          </span>
                          <span className="bg-[#FACC15] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#0A0A0A]">
                            -{tpl.discountPercent}%
                          </span>
                        </>
                      )}
                    </div>
                    {tpl.requiresReview && (
                      <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[#D4AF37]">
                        Draft Review
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
            {filteredTemplates.length === 0 && (
              <p className="border border-[#2A2A2A] bg-[#121212] p-4 text-xs text-[#A3A3A3]">
                No templates match your search.
              </p>
            )}
          </div>
        </aside>

        {/* Form + Live Watermarked Preview */}
        <div className="space-y-6 lg:col-span-8">
          {activeTemplate && (
            <form
              onSubmit={(e) => void handleGenerate(e)}
              className="space-y-5 border border-[#2A2A2A] bg-[#121212] p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2A2A2A] pb-4">
                <div>
                  <h2 className="font-display text-3xl font-normal text-white">
                    {activeTemplate.title}
                  </h2>
                  <p className="mt-1 text-xs text-[#A3A3A3]">
                    {activeTemplate.requiresReview
                      ? 'Draft output — carries a TRIAL SAMPLE watermark (and DRAFT legal review mark). Review with a licensed professional before signing or filing.'
                      : 'Generate a watermarked TRIAL SAMPLE free, review the content & formatting, then submit payment for the clean final PDF.'}
                  </p>
                </div>
                <div className="border border-[#D4AF37]/40 bg-[#0A0A0A] px-4 py-2.5 text-right">
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#A3A3A3]">
                    Clean Final PDF Price
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-[#F5D76E]">
                    {formatNgn(getEffectiveTemplatePrice(activeTemplate, false))}
                  </p>
                  {(activeTemplate.optionalFeeNgn ?? 0) > 0 && (
                    <p className="text-[10px] text-[#A3A3A3]">
                      +{formatNgn(activeTemplate.optionalFeeNgn || 0)}{' '}
                      {activeTemplate.optionalFeeLabel || 'optional fee'}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {activeTemplate.fields.map((f) => (
                  <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                      {f.label}
                      {f.required && <span className="ml-1 text-[#FACC15]">*</span>}
                    </label>
                    {f.type === 'textarea' ? (
                      <textarea
                        rows={3}
                        required={f.required}
                        placeholder={f.placeholder}
                        value={fields[f.key] ?? ''}
                        onChange={(e) => setFields((prev) => ({ ...prev, [f.key]: e.target.value }))}
                        className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
                      />
                    ) : f.type === 'select' ? (
                      <select
                        required={f.required}
                        value={fields[f.key] ?? ''}
                        onChange={(e) => setFields((prev) => ({ ...prev, [f.key]: e.target.value }))}
                        className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
                      >
                        <option value="">Select an option...</option>
                        {(f.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={f.type}
                        required={f.required}
                        placeholder={f.placeholder}
                        value={fields[f.key] ?? ''}
                        onChange={(e) => setFields((prev) => ({ ...prev, [f.key]: e.target.value }))}
                        className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>

              {!trialAllowed && (
                <div className="border border-rose-500/40 bg-[#220D10] px-4 py-3 text-xs text-rose-200">
                  Free trial sample generation is currently turned off for this category. Please request this document through our Services Desk.
                </div>
              )}

              {error && (
                <div className="border border-rose-500/40 bg-[#220D10] px-4 py-3 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={generating || !trialAllowed}
                  className="inline-flex items-center gap-2 rounded-full border border-[#FACC15] bg-[#FACC15] px-6 py-3 text-sm font-semibold text-[#0A0A0A] transition hover:border-[#FDE047] hover:bg-[#FDE047] disabled:opacity-45"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {generating ? 'Generating trial sample...' : 'Generate Free Trial Sample'}
                </button>
                {!user && (
                  <p className="text-[11px] text-[#A3A3A3]">
                    Tip: <button type="button" onClick={() => onNavigate('auth')} className="text-[#F5D76E] underline">Sign in</button> to automatically save your trial sample and unlock the clean PDF after payment.
                  </p>
                )}
              </div>
            </form>
          )}

          {draft && (
            <div className="overflow-hidden border border-[#D4AF37]/50 bg-[#121212]">
              {/* Top Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2A2A] bg-[#181818] px-6 py-4 text-white">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-[#F5D76E]" />
                  <input
                    type="text"
                    value={editedTitle}
                    onChange={(e) => {
                      setEditedTitle(e.target.value);
                      setSavedOk(false);
                    }}
                    aria-label="Edit document title"
                    className="min-w-0 flex-1 border border-white/15 bg-[#0A0A0A] px-2.5 py-1 font-display text-sm font-medium text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveChanges()}
                    disabled={saving || (savedOk && Boolean(createdDoc))}
                    className="inline-flex items-center gap-1.5 border border-[#3A3A3A] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white transition hover:border-[#D4AF37] disabled:opacity-55"
                  >
                    {savedOk && createdDoc ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    {savedOk && createdDoc ? 'Saved' : saving ? 'Saving...' : 'Save Changes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadTrialPdf()}
                    className="inline-flex items-center gap-1.5 border border-rose-500/50 bg-[#2A0E12] px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-rose-200 transition hover:bg-[#3A1419]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Trial PDF
                  </button>
                </div>
              </div>

              {/* Status Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/40 bg-[#220D10] px-6 py-3 text-xs text-rose-200">
                <div className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                  <span>
                    <strong>{watermarkWording}</strong> ({watermarkSub}) — This watermark is permanently embedded inside the server-generated PDF.
                  </span>
                </div>
                {createdDoc?.paymentStatus === 'pending_verification' && (
                  <span className="border border-amber-400/50 bg-[#1C1608] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#FACC15]">
                    Pending Verification
                  </span>
                )}
                {createdDoc?.paymentStatus === 'confirmed' && (
                  <span className="border border-emerald-400/50 bg-[#0A1F14] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-300">
                    Confirmed — Clean PDF Ready
                  </span>
                )}
              </div>

              {/* Watermarked Live Preview Canvas */}
              <div className="relative p-6">
                <label className="mb-2 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                  Review &amp; refine draft before downloading or submitting payment
                </label>

                <div className="relative overflow-hidden border border-[#2A2A2A] bg-[#0A0A0A]">
                  {/* Diagonal visual indicator matching embedded PDF watermark */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10 flex select-none flex-col items-center justify-around overflow-hidden"
                  >
                    {[0, 1, 2].map((idx) => (
                      <div
                        key={idx}
                        style={{
                          transform: `rotate(-${watermarkAngle}deg)`,
                          color: watermarkColor,
                          opacity: Math.max(0.18, wmConfig?.opacity ?? 0.28),
                        }}
                        className="text-center font-sans font-extrabold uppercase tracking-[0.18em]"
                      >
                        <div className="text-3xl sm:text-5xl">{watermarkWording}</div>
                        <div className="text-[10px] font-bold tracking-[0.25em]">
                          {watermarkSub}
                        </div>
                      </div>
                    ))}
                  </div>

                  <textarea
                    rows={14}
                    value={editedBody}
                    onChange={(e) => {
                      setEditedBody(e.target.value);
                      setSavedOk(false);
                    }}
                    className="relative z-0 w-full bg-transparent p-5 font-sans text-sm leading-relaxed text-white focus:outline-none"
                  />
                </div>

                {/* Purchase Clean Final PDF Action Card */}
                <div className="mt-6 border border-[#D4AF37]/50 bg-[#15120A] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-[#D4AF37]">
                        Satisfied with your trial preview?
                      </p>
                      <h3 className="mt-1 font-display text-xl text-white">
                        Unlock Clean Unwatermarked Final PDF
                      </h3>
                      <p className="mt-1 text-xs text-[#A3A3A3]">
                        Price: <strong className="text-[#F5D76E]">{formatNgn(expectedAmount)}</strong>. Once our team confirms your payment proof, your clean PDF is generated automatically in <strong className="text-white">My Documents</strong>.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {createdDoc?.paymentStatus === 'confirmed' ? (
                        <button
                          type="button"
                          onClick={() =>
                            void downloadProtectedDocumentPdf(
                              createdDoc.id,
                              'clean',
                              `${editedTitle || 'document'}-CLEAN-FINAL.pdf`
                            ).catch((err) => onNotify(err.message, 'error'))
                          }
                          className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 text-xs font-bold text-[#0A0A0A] hover:bg-emerald-400"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download Clean Final PDF
                        </button>
                      ) : createdDoc?.paymentStatus === 'pending_verification' ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('dashboard', { subTab: 'documents' })}
                          className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37] bg-[#1C1608] px-5 py-2.5 text-xs font-semibold text-[#F5D76E] hover:bg-[#261E0B]"
                        >
                          Track Status in Dashboard →
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleOpenPayment()}
                          className="inline-flex items-center gap-2 rounded-full bg-[#FACC15] px-5 py-2.5 text-xs font-bold text-[#0A0A0A] hover:bg-[#FDE047]"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Pay for Clean Document ({formatNgn(expectedAmount)})
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {draft.missingItems.length > 0 && (
                  <div className="mt-5 border-t border-[#2A2A2A] pt-4 text-xs text-[#A3A3A3]">
                    <p className="font-semibold text-white">Items to double-check before finalizing</p>
                    <ul className="mt-1.5 space-y-1">
                      {draft.missingItems.map((item) => (
                        <li key={item}>· {item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#2A2A2A] pt-4">
                  <p className="text-xs text-[#A3A3A3]">
                    Need human formatting, proofreading, or an official submission pack?
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('services', { category: 'document' })}
                    className="inline-flex items-center gap-1.5 border border-[#3A3A3A] px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] text-white transition hover:border-[#D4AF37]/60"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Request Human Review
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Payment Submission Modal */}
      {payModalOpen && createdDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto border border-[#D4AF37]/50 bg-[#121212] p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#2A2A2A] pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#D4AF37]">
                  Step 2 — Payment Submission
                </p>
                <h3 className="mt-1 font-display text-2xl text-white">
                  Unlock Clean Final PDF
                </h3>
                <p className="mt-0.5 text-xs text-[#A3A3A3]">{createdDoc.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="text-[#A3A3A3] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitPayment(e)} className="mt-5 space-y-5 text-xs">
              {/* Optional fee toggle */}
              {(activeTemplate?.optionalFeeNgn ?? 0) > 0 && (
                <label className="flex cursor-pointer items-center justify-between border border-[#2A2A2A] bg-[#0A0A0A] p-3">
                  <div>
                    <p className="font-semibold text-white">
                      {activeTemplate?.optionalFeeLabel || 'Optional Express Formatting Fee'}
                    </p>
                    <p className="text-[11px] text-[#A3A3A3]">
                      Add optional service upgrade to your final document
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#F5D76E]">
                      +{formatNgn(activeTemplate?.optionalFeeNgn || 0)}
                    </span>
                    <input
                      type="checkbox"
                      checked={applyOptionalFee}
                      onChange={(e) => setApplyOptionalFee(e.target.checked)}
                    />
                  </div>
                </label>
              )}

              {/* Locked Amount Summary */}
              <div className="flex items-center justify-between border border-[#D4AF37]/40 bg-[#1C1608] px-4 py-3">
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#F5D76E]">
                  Total Amount Payable
                </span>
                <span className="font-mono text-xl font-bold text-[#FACC15]">
                  {formatNgn(expectedAmount)}
                </span>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                  Select Payment Method
                </label>
                {activeMethods.length === 0 ? (
                  <p className="mt-2 border border-rose-500/40 bg-[#220D10] p-3 text-rose-200">
                    No active payment methods configured yet. Contact support on WhatsApp.
                  </p>
                ) : (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {activeMethods.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMethodId(m.id)}
                        className={`border p-3 text-left transition ${
                          selectedMethod?.id === m.id
                            ? 'border-[#FACC15] bg-[#1C1608] text-white'
                            : 'border-[#2A2A2A] bg-[#0A0A0A] text-[#A3A3A3] hover:border-[#D4AF37]/50'
                        }`}
                      >
                        <p className="font-semibold text-white">{m.name}</p>
                        <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-[#D4AF37]">
                          {m.type.replace(/_/g, ' ')}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Selected Method Instructions */}
              {selectedMethod && (
                <div className="space-y-2 border border-[#2A2A2A] bg-[#0A0A0A] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4AF37]">
                    Payment Instructions
                  </p>
                  {selectedMethod.bankName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#A3A3A3]">Bank Name:</span>
                      <span className="font-semibold text-white">{selectedMethod.bankName}</span>
                    </div>
                  )}
                  {selectedMethod.accountName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#A3A3A3]">Account Name:</span>
                      <span className="font-semibold text-white">{selectedMethod.accountName}</span>
                    </div>
                  )}
                  {selectedMethod.accountNumber && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#A3A3A3]">Account Number:</span>
                      <button
                        type="button"
                        onClick={() => copyText(selectedMethod.accountNumber!, 'Account number')}
                        className="inline-flex items-center gap-1.5 font-mono font-bold text-[#FACC15] hover:underline"
                      >
                        {selectedMethod.accountNumber}
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                  {selectedMethod.instructions && (
                    <p className="mt-2 border-t border-[#222] pt-2 leading-relaxed text-[#D4D4D4]">
                      {selectedMethod.instructions}
                    </p>
                  )}
                  {selectedMethod.additionalInfo && (
                    <p className="text-[11px] text-[#A3A3A3]">{selectedMethod.additionalInfo}</p>
                  )}
                </div>
              )}

              {/* Proof Submission Fields */}
              <div className="space-y-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                    Payment / Transaction Reference {selectedMethod?.requiresProof && <span className="text-[#FACC15]">*</span>}
                  </label>
                  <input
                    type="text"
                    required={Boolean(selectedMethod?.requiresProof)}
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="e.g., GTB/NIP/20261220/00481"
                    className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                    Sender Name / Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    placeholder="Name on sending bank account or extra note"
                    className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                    Upload Receipt / Transfer Screenshot (Recommended)
                  </label>
                  <label {...fileDropProps((f) => void handleUploadProof(f), 'image/jpeg,image/png,image/webp,application/pdf', uploadingProof)} className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 border border-dashed border-[#D4AF37]/50 bg-[#0A0A0A] px-4 py-3 text-xs font-medium text-[#F5D76E] transition hover:bg-[#1C1608]">
                    <Upload className="h-4 w-4" />
                    <span>
                      {uploadingProof
                        ? 'Uploading receipt...'
                        : proofFile
                          ? `Attached: ${proofFile.name}`
                          : 'Choose JPEG, PNG, WebP, or PDF receipt'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadProof(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="rounded border border-[#2A2A2A] bg-[#0A0A0A] p-3 text-[11px] text-[#A3A3A3]">
                Submitting proof places your document into <strong className="text-[#F5D76E]">Pending Verification</strong>. An administrator verifies every transfer manually before your clean unwatermarked PDF is released.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModalOpen(false)}
                  className="border border-[#3A3A3A] px-4 py-2 text-xs font-semibold text-white hover:border-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPayment || !selectedMethod}
                  className="rounded-full bg-[#FACC15] px-6 py-2 text-xs font-bold text-[#0A0A0A] hover:bg-[#FDE047] disabled:opacity-50"
                >
                  {submittingPayment ? 'Submitting...' : 'Submit Payment Proof'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
