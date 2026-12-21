import { CameraCapture } from './CameraCapture';
import { fileDropProps } from '../../utils/fileDrop';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Download,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { apiRequest, formatNgn, uploadRealFile } from '../../services/apiClient';
import type { AppRoute, PublicUser, ServiceItem } from '../../types';
import { downloadDocumentPdf } from '../../utils/pdf';

interface PhotoPlan {
  assessment: string;
  editingSteps: string[];
  exportSpec: string;
  complianceStatus: string;
}

interface PhotoEditingCentreViewProps {
  services: ServiceItem[];
  user: PublicUser | null;
  onNavigate: (route: AppRoute) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const DIMENSION_PRESETS = [
  { label: 'ID / Passport (35×45mm)', value: '35 × 45 mm · 300 DPI JPEG/PNG (plain backdrop)' },
  { label: 'Square Social', value: '1080 × 1080 px · sRGB PNG' },
  { label: 'A4 / A5 Print', value: '2480 × 3508 px · 300 DPI Print PDF/PNG' },
  { label: 'LinkedIn Headshot', value: '800 × 800 px · Studio neutral crop' },
];

export function PhotoEditingCentreView({
  services,
  user,
  onNavigate,
  onNotify,
}: PhotoEditingCentreViewProps) {
  const photoServices = services.filter((s) => s.category === 'photo');
  const [serviceId, setServiceId] = useState(photoServices[0]?.id ?? '');
  const selected = photoServices.find((s) => s.id === serviceId) ?? photoServices[0];

  const [style, setStyle] = useState('Clean studio light gray backdrop');
  const [dimensions, setDimensions] = useState('2000 × 2500 px · High-res PNG');
  const [instructions, setInstructions] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMimeType, setImageMimeType] = useState<string>('');
  const [fileMeta, setFileMeta] = useState<{
    fileId?: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
  } | null>(null);
  const [uploading, setUploading] = useState(false);

  const [planning, setPlanning] = useState(false);
  const [plan, setPlan] = useState<PhotoPlan | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [orderRef, setOrderRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isHeadSwap = selected?.id === 'srv_head_swap';
  const isIdPhoto = selected?.id === 'srv_id_photo_prep';
  const lowResolution = naturalSize ? naturalSize.w < 600 || naturalSize.h < 600 : false;

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleImageFile(file);
  };

  const handleImageFile = async (file: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 4_500_000) {
      setError('Image must be 4.5MB or smaller for AI inspection.');
      return;
    }
    setError(null);
    setNaturalSize(null);
    setImageMimeType(file.type);

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setPreviewUrl(result);
      setImageBase64(result);
    };
    reader.readAsDataURL(file);

    if (user) {
      setUploading(true);
      try {
        const stored = await uploadRealFile(file, { kind: 'customer_upload' });
        setFileMeta({
          fileId: stored.id,
          name: stored.name,
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
        });
        onNotify('Original image stored securely', 'success');
      } catch (err) {
        setFileMeta({ name: file.name, mimeType: file.type, sizeBytes: file.size });
        setError(err instanceof Error ? err.message : 'Could not store file on server.');
      } finally {
        setUploading(false);
      }
    } else {
      setFileMeta({ name: file.name, mimeType: file.type, sizeBytes: file.size });
    }
  };

  const handleAnalyze = async () => {
    if (!selected) return;
    if (isHeadSwap && !consentConfirmed) {
      setError('Please confirm consent before submitting a creative head swap request.');
      return;
    }
    setPlanning(true);
    setError(null);
    try {
      const res = await apiRequest<{ plan: PhotoPlan }>('/api/ai/photo-plan', {
        method: 'POST',
        body: JSON.stringify({
          serviceTitle: selected.title,
          style,
          dimensions,
          instructions,
          consentConfirmed,
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageMimeType || undefined,
        }),
      });
      setPlan(res.plan);
      onNotify('Retouching plan generated', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze image.');
    } finally {
      setPlanning(false);
    }
  };

  const handleExportPlanPdf = async () => {
    if (!plan || !selected) return;
    const body = [
      `SERVICE: ${selected.title}`,
      `STYLE / BACKDROP: ${style}`,
      `EXPORT SPEC: ${plan.exportSpec}`,
      naturalSize ? `ORIGINAL DIMENSIONS: ${naturalSize.w} × ${naturalSize.h} px` : '',
      '',
      `ASSESSMENT\n${plan.assessment}`,
      '',
      `EDITING STEPS\n${plan.editingSteps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
      '',
      `COMPLIANCE STATUS\n${plan.complianceStatus}`,
    ]
      .filter(Boolean)
      .join('\n');

    await downloadDocumentPdf({
      title: `${selected.title} — Production Plan`,
      category: 'Photo Editing Production Spec',
      body,
      disclaimer:
        'Prepared via Oriental Digital Services Photo Editing Centre. Authentic identity features are always preserved.',
    });
    onNotify('Editing plan PDF downloaded', 'success');
  };

  const handleOrder = async () => {
    if (!selected) return;
    if (isHeadSwap && !consentConfirmed) {
      setError('Explicit consent confirmation is required for creative head swap requests.');
      return;
    }
    if (!user) {
      onNotify('Please sign in to submit your photo editing order.', 'info');
      onNavigate('auth');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{ order: { reference: string } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          serviceId: selected.id,
          details: {
            style,
            dimensions,
            instructions,
            consentConfirmed: String(consentConfirmed),
            sourceResolution: naturalSize ? `${naturalSize.w}x${naturalSize.h}px` : 'Unknown',
          },
          aiOutput: plan ? JSON.stringify(plan, null, 2) : undefined,
          attachments: fileMeta ? [fileMeta] : [],
        }),
      });
      setOrderRef(res.order.reference);
      onNotify(`Order ${res.order.reference} submitted`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-14 sm:px-8 lg:px-12">
      <div className="max-w-2xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
          AI Photo Editing Centre
        </p>
        <h1 className="mt-3 font-display text-[clamp(2.4rem,4.5vw,3.9rem)] font-normal leading-[1.05] text-white">
          Studio retouching &amp; <span className="italic">image preparation</span>.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#A3A3A3]">
          Upload an original photo for multimodal AI editing guidance—covering background replacement, compliant ID photo framing, retouching, cleanup, and print-ready resizing.
        </p>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        <div className="space-y-5 border border-[#2A2A2A] bg-[#121212] p-6 sm:p-8 lg:col-span-7">
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Editing service</label>
            <select
              value={serviceId}
              onChange={(e) => {
                setServiceId(e.target.value);
                setPlan(null);
                setOrderRef(null);
              }}
              className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm font-medium text-white focus:border-[#D4AF37]/60 focus:outline-none"
            >
              {photoServices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} — {formatNgn(s.priceNgn)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
              1. Original image upload (JPEG, PNG, WebP · max 4.5MB)
            </label>
            <label {...fileDropProps((f) => void handleImageFile(f), 'image/jpeg,image/png,image/webp', uploading)} className="mt-1.5 flex cursor-pointer flex-col items-center justify-center border border-dashed border-[#3A3A3A] bg-[#0A0A0A] px-4 py-8 text-center text-xs text-[#A3A3A3] transition hover:border-[#D4AF37]/60">
              <Upload className="mb-2 h-5 w-5 text-white" />
              <span className="font-medium text-white">
                {uploading
                  ? 'Uploading securely...'
                  : fileMeta
                    ? `${fileMeta.name} (${Math.round(fileMeta.sizeBytes / 1024)} KB${fileMeta.fileId ? ' · stored' : ''})`
                    : 'Click to choose an original photograph'}
              </span>
              <span className="mt-1 text-[11px]">Used for AI quality assessment and order handoff</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={(e) => void handleImagePick(e)}
              />
            </label>
            <CameraCapture onFile={(f) => void handleImageFile(f)} disabled={uploading} />
            {lowResolution && naturalSize && (
              <div className="mt-2 flex items-center gap-2 rounded-md border border-[#D4AF37]/40 bg-[#1C1608] px-3 py-2 text-[11px] text-[#F5D76E]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Low source resolution detected ({naturalSize.w} × {naturalSize.h} px). Print enlargement may look soft — consider sharing a higher-resolution original if available.
                </span>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                2. Background / visual style
              </label>
              <input
                type="text"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                3. Output dimensions &amp; format
              </label>
              <input
                type="text"
                value={dimensions}
                onChange={(e) => setDimensions(e.target.value)}
                className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#A3A3A3]">Quick dimension presets</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DIMENSION_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setDimensions(p.value)}
                  className="border border-[#2A2A2A] bg-[#0A0A0A] px-2.5 py-1 text-[11px] font-medium text-[#D4D4D4] transition hover:border-[#D4AF37]/60 hover:text-white"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
              4. Additional editing instructions
            </label>
            <textarea
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Describe objects to remove, lighting tone, crop rules, or file size limits..."
              className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
            />
          </div>

          {(isHeadSwap || isIdPhoto) && (
            <div className="border border-[#D4AF37]/40 bg-[#1C1608] p-4 text-xs text-[#F5D76E]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F5D76E]" />
                <div>
                  <p className="font-semibold">
                    {isHeadSwap ? 'Consensual creative photography policy' : 'Identity preservation standard'}
                  </p>
                  <p className="mt-1 leading-relaxed">
                    {isHeadSwap
                      ? 'Creative head swaps are strictly restricted to consensual group, family, or marketing photography—never for ID documents, impersonation, or bypassing verification.'
                      : 'Professional ID photos preserve the subject’s authentic facial features and adhere to standard framing and background guidelines.'}
                  </p>
                </div>
              </div>
              {isHeadSwap && (
                <label className="mt-3 flex items-center gap-2 font-medium text-white">
                  <input
                    type="checkbox"
                    checked={consentConfirmed}
                    onChange={(e) => setConsentConfirmed(e.target.checked)}
                    className="h-4 w-4 accent-[#FACC15]"
                  />
                  I confirm all subjects consented and this is strictly creative photography (not an ID document).
                </label>
              )}
            </div>
          )}

          {error && <div className="border border-rose-500/40 bg-[#220D10] px-4 py-3 text-xs text-rose-200">{error}</div>}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleAnalyze()}
              disabled={planning}
              className="inline-flex items-center gap-2 border border-[#FACC15] bg-[#FACC15] px-5 py-3 text-xs font-medium uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:bg-[#FDE047] hover:border-[#FDE047] hover:text-[#0A0A0A] disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {planning ? 'Analyzing photo...' : 'Generate AI editing plan'}
            </button>
            <button
              type="button"
              onClick={() => void handleOrder()}
              disabled={submitting || uploading || !selected}
              className="inline-flex items-center gap-2 border border-[#3A3A3A] bg-[#121212] px-5 py-3 text-xs font-medium uppercase tracking-[0.12em] text-white transition hover:border-[#D4AF37]/60 disabled:opacity-45"
            >
              {submitting ? 'Submitting...' : `Submit edit order · ${selected ? formatNgn(selected.priceNgn) : ''}`}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Preview + Plan */}
        <div className="space-y-6 lg:col-span-5">
          <div className="overflow-hidden border border-[#2A2A2A] bg-[#121212]">
            <div className="flex items-center justify-between border-b border-[#2A2A2A] px-5 py-3 font-mono text-[11px] uppercase tracking-[0.1em] text-white">
              <span>Image Preview</span>
              <span className="text-[#A3A3A3]">
                {naturalSize ? `${naturalSize.w} × ${naturalSize.h} px` : dimensions}
              </span>
            </div>
            <div className="flex min-h-[240px] items-center justify-center bg-[#0A0A0A] p-4">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Uploaded photo preview"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                  }}
                  className="max-h-[300px] w-auto object-contain"
                />
              ) : (
                <div className="text-center font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                  <ImageIcon className="mx-auto mb-2 h-5 w-5" />
                  No image uploaded yet
                </div>
              )}
            </div>
          </div>

          <div className="bg-[#181818] p-7 text-white">
            <div className="flex items-center justify-between gap-2 border-b border-white/12 pb-3.5">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#8A8A8A]">
                AI Production Plan
              </p>
              {plan && !orderRef && (
                <button
                  type="button"
                  onClick={() => void handleExportPlanPdf()}
                  className="inline-flex items-center gap-1 border border-white/25 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#0A0A0A] transition hover:bg-[#FACC15] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                >
                  <Download className="h-3 w-3" />
                  PDF
                </button>
              )}
            </div>
            {orderRef ? (
              <div className="mt-5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-300">
                  <Check className="h-4 w-4" />
                  <span className="font-mono text-xs">Order queued: {orderRef}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="bg-[#0A0A0A] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-white"
                >
                  Open Dashboard
                </button>
              </div>
            ) : !plan ? (
              <p className="mt-4 text-xs leading-relaxed text-[#8A8A8A]">
                Generate an editing plan to inspect recommended lighting, background extraction steps, export specs, and compliance checks before ordering.
              </p>
            ) : (
              <div className="mt-4 space-y-4 text-xs">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8A8A8A]">Assessment</p>
                  <p className="mt-1 leading-relaxed text-white">{plan.assessment}</p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8A8A8A]">Editing Steps</p>
                  <ul className="mt-1 space-y-1 text-slate-200">
                    {plan.editingSteps.map((step) => (
                      <li key={step}>· {step}</li>
                    ))}
                  </ul>
                </div>
                <div className="border-t border-white/12 pt-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8A8A8A]">Export Spec</p>
                  <p className="mt-0.5 text-slate-100">{plan.exportSpec}</p>
                </div>
                <div className="border border-white/15 bg-[#121212]/5 p-3 text-slate-100">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-white">Compliance check</p>
                  <p className="mt-0.5">{plan.complianceStatus}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
