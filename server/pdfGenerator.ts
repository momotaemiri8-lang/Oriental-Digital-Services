import { jsPDF } from 'jspdf';
import { saveLocalFile } from './storage.ts';
import { generateId, type OdsDatabase, type WatermarkConfig } from './store.ts';

export const DEFAULT_WATERMARK_CONFIG: WatermarkConfig = {
  wording: 'TRIAL SAMPLE',
  supportingText: 'UNPAID PREVIEW COPY',
  fontFamily: 'helvetica',
  fontSize: 52,
  fontWeight: 'bold',
  color: '#B91C1C',
  opacity: 0.28,
  rotationAngle: 40,
  horizontalOffset: 0,
  verticalOffset: 0,
  repeatCount: 3,
  coverage: 'tiled',
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '').replace(/[^0-9a-fA-F]/g, '');
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  return [185, 28, 28];
}

export function normalizeWatermarkConfig(input?: Partial<WatermarkConfig>): WatermarkConfig {
  const d = DEFAULT_WATERMARK_CONFIG;
  const opacity = Number(input?.opacity);
  const fontSize = Number(input?.fontSize);
  const rotationAngle = Number(input?.rotationAngle);
  const repeatCount = Number(input?.repeatCount);
  const hOffset = Number(input?.horizontalOffset);
  const vOffset = Number(input?.verticalOffset);

  return {
    wording: (input?.wording?.trim() || d.wording).slice(0, 48),
    supportingText: (input?.supportingText?.trim() ?? d.supportingText).slice(0, 64),
    fontFamily:
      input?.fontFamily === 'times' || input?.fontFamily === 'courier'
        ? input.fontFamily
        : 'helvetica',
    fontSize: Number.isFinite(fontSize) ? Math.min(96, Math.max(18, Math.round(fontSize))) : d.fontSize,
    fontWeight: input?.fontWeight === 'normal' ? 'normal' : 'bold',
    color: /^#[0-9a-fA-F]{3,6}$/.test(input?.color || '') ? input!.color! : d.color,
    opacity: Number.isFinite(opacity) ? Math.min(0.85, Math.max(0.08, opacity)) : d.opacity,
    rotationAngle: Number.isFinite(rotationAngle)
      ? Math.min(75, Math.max(-75, Math.round(rotationAngle)))
      : d.rotationAngle,
    horizontalOffset: Number.isFinite(hOffset) ? Math.min(200, Math.max(-200, Math.round(hOffset))) : 0,
    verticalOffset: Number.isFinite(vOffset) ? Math.min(300, Math.max(-300, Math.round(vOffset))) : 0,
    repeatCount: Number.isFinite(repeatCount) ? Math.min(6, Math.max(1, Math.round(repeatCount))) : d.repeatCount,
    coverage: input?.coverage === 'center' ? 'center' : 'tiled',
  };
}

function paintEmbeddedWatermark(
  doc: jsPDF,
  pageWidth: number,
  pageHeight: number,
  cfg: WatermarkConfig
) {
  const [r, g, b] = hexToRgb(cfg.color);

  // Use PDF Graphics State transparency so watermark sits visibly over/under text permanently
  try {
    const gs = new (doc as unknown as { GState: new (opts: { opacity: number }) => object }).GState({
      opacity: cfg.opacity,
    });
    (doc as unknown as { setGState: (s: object) => void }).setGState(gs);
  } catch {
    // Fallback lighter RGB blend if GState unavailable
    doc.setTextColor(
      Math.round(r + (255 - r) * (1 - cfg.opacity)),
      Math.round(g + (255 - g) * (1 - cfg.opacity)),
      Math.round(b + (255 - b) * (1 - cfg.opacity))
    );
  }

  doc.setTextColor(r, g, b);
  doc.setFont(cfg.fontFamily, cfg.fontWeight);

  const positions: Array<{ x: number; y: number; scale: number }> = [];
  if (cfg.coverage === 'center' || cfg.repeatCount <= 1) {
    positions.push({
      x: pageWidth / 2 + cfg.horizontalOffset,
      y: pageHeight / 2 + cfg.verticalOffset,
      scale: 1,
    });
  } else {
    // Center primary stamp + evenly spaced tiled diagonal stamps across the full page
    const rows = Math.max(2, Math.min(5, cfg.repeatCount));
    const stepY = (pageHeight - 160) / (rows - 1);
    for (let i = 0; i < rows; i++) {
      const y = 110 + i * stepY + cfg.verticalOffset;
      const isCenter = i === Math.floor(rows / 2);
      positions.push({
        x: pageWidth / 2 + cfg.horizontalOffset,
        y,
        scale: isCenter ? 1.05 : 0.72,
      });
    }
  }

  for (const pos of positions) {
    const mainSize = Math.round(cfg.fontSize * pos.scale);
    doc.setFont(cfg.fontFamily, cfg.fontWeight);
    doc.setFontSize(mainSize);
    doc.text(cfg.wording, pos.x, pos.y, {
      align: 'center',
      angle: cfg.rotationAngle,
    });

    if (cfg.supportingText) {
      const subSize = Math.max(10, Math.round(mainSize * 0.24));
      doc.setFont(cfg.fontFamily, 'bold');
      doc.setFontSize(subSize);
      const rad = ((cfg.rotationAngle + 90) * Math.PI) / 180;
      const offsetDist = Math.round(mainSize * 0.56);
      const subX = pos.x + Math.cos(rad) * offsetDist;
      const subY = pos.y - Math.sin(rad) * offsetDist;
      doc.text(cfg.supportingText, subX, subY, {
        align: 'center',
        angle: cfg.rotationAngle,
      });
    }
  }

  // Restore opaque graphics state for subsequent content
  try {
    const resetGs = new (doc as unknown as { GState: new (opts: { opacity: number }) => object }).GState({
      opacity: 1,
    });
    (doc as unknown as { setGState: (s: object) => void }).setGState(resetGs);
  } catch {
    // ignore
  }
}

export interface ServerPdfOptions {
  title: string;
  category: string;
  body: string;
  disclaimer: string;
  companyName?: string;
  isTrialWatermarked: boolean;
  isDraftLegalWatermark?: boolean;
  watermarkConfig?: Partial<WatermarkConfig>;
  referenceCode?: string;
}

export function renderDocumentPdfBuffer(opts: ServerPdfOptions): Buffer {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: false });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 52;
  const maxWidth = pageWidth - margin * 2;
  const wm = normalizeWatermarkConfig(opts.watermarkConfig);

  // Obsidian black header bar with metallic gold accent rule
  doc.setFillColor(10, 10, 10);
  doc.rect(0, 0, pageWidth, 68, 'F');
  doc.setFillColor(212, 175, 55);
  doc.rect(0, 65, pageWidth, 3, 'F');
  doc.setTextColor(250, 204, 21);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text((opts.companyName || 'ORIENTAL DIGITAL SERVICES').toUpperCase(), margin, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(212, 175, 55);
  doc.text('I DESIGN. I EDIT. I DELIVER.  |  www.orientalservices.com.ng', margin, 49);

  if (opts.isTrialWatermarked) {
    // Corner red status stamp embedded in header stream
    doc.setFillColor(185, 28, 28);
    doc.roundedRect(pageWidth - margin - 132, 20, 132, 28, 4, 4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(wm.wording.slice(0, 20), pageWidth - margin - 66, 37, { align: 'center' });
  } else if (opts.referenceCode) {
    doc.setTextColor(245, 215, 110);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`VERIFIED FINAL · ${opts.referenceCode}`, pageWidth - margin, 38, { align: 'right' });
  }

  let y = 106;

  doc.setTextColor(180, 134, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(opts.category.toUpperCase(), margin, y);
  y += 20;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17.5);
  const titleLines = doc.splitTextToSize(opts.title, maxWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 22 + 10;

  doc.setFillColor(245, 243, 235);
  const discText = opts.isTrialWatermarked
    ? `${wm.wording} — ${wm.supportingText || 'UNPAID PREVIEW COPY'}. ${opts.disclaimer}`
    : opts.disclaimer;
  const discLines = doc.splitTextToSize(discText, maxWidth - 24);
  const discHeight = discLines.length * 13 + 18;
  doc.rect(margin, y, maxWidth, discHeight, 'F');
  doc.setTextColor(opts.isTrialWatermarked ? 153 : 71, opts.isTrialWatermarked ? 27 : 85, opts.isTrialWatermarked ? 27 : 105);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.text(discLines, margin + 12, y + 17);
  y += discHeight + 24;

  // Body prose across pages
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const bodyLines = doc.splitTextToSize(opts.body, maxWidth);

  for (const line of bodyLines) {
    if (y > pageHeight - 68) {
      doc.addPage();
      doc.setTextColor(24, 24, 27);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      y = 58;
    }
    doc.text(line, margin, y);
    y += 16;
  }

  // Stamp footer + PERMANENT embedded watermark ON TOP of every page so it cannot be hidden behind content
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);

    if (opts.isTrialWatermarked) {
      paintEmbeddedWatermark(doc, pageWidth, pageHeight, wm);
      // Persistent footer banner warning on every trial page
      doc.setFillColor(185, 28, 28);
      doc.rect(0, pageHeight - 24, pageWidth, 24, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(
        `${wm.wording}  |  ${wm.supportingText || 'UNPAID PREVIEW COPY'}  |  PAY & VERIFY TO DOWNLOAD CLEAN COPY  |  PAGE ${i} OF ${pages}`,
        pageWidth / 2,
        pageHeight - 9,
        { align: 'center' }
      );
    } else {
      if (opts.isDraftLegalWatermark) {
        paintEmbeddedWatermark(doc, pageWidth, pageHeight, {
          ...wm,
          wording: 'DRAFT — FOR REVIEW',
          supportingText: 'SEEK PROFESSIONAL COUNSEL BEFORE SIGNING',
          color: '#64748B',
          opacity: 0.14,
          fontSize: 34,
          repeatCount: 2,
          coverage: 'tiled',
        });
      }
      doc.setDrawColor(212, 175, 55);
      doc.line(margin, pageHeight - 40, pageWidth - margin, pageHeight - 40);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Oriental Digital Services · Issued ${new Date().toLocaleDateString()}${opts.referenceCode ? ` · Ref ${opts.referenceCode}` : ''}`,
        margin,
        pageHeight - 24
      );
      doc.text(`Page ${i} of ${pages}`, pageWidth - margin - 48, pageHeight - 24);
    }
  }

  return Buffer.from(doc.output('arraybuffer'));
}

export function generateAndStoreDocumentPdf(
  db: OdsDatabase,
  params: {
    ownerId: string;
    documentId?: string;
    title: string;
    category: string;
    body: string;
    disclaimer: string;
    isTrialWatermarked: boolean;
    isDraftLegalWatermark?: boolean;
    referenceCode?: string;
  }
): { fileId: string; originalName: string; sizeBytes: number } {
  const buffer = renderDocumentPdfBuffer({
    title: params.title,
    category: params.category,
    body: params.body,
    disclaimer: params.disclaimer,
    companyName: db.siteConfig.companyName,
    isTrialWatermarked: params.isTrialWatermarked,
    isDraftLegalWatermark: params.isDraftLegalWatermark,
    watermarkConfig: db.siteConfig.watermarkConfig,
    referenceCode: params.referenceCode,
  });

  const safeSlug = params.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const suffix = params.isTrialWatermarked ? 'TRIAL-SAMPLE' : 'CLEAN-FINAL';
  const originalName = `${safeSlug || 'oriental-document'}-${suffix}.pdf`;
  const storageKey = saveLocalFile(buffer);
  const fileId = generateId('fil');

  db.files.unshift({
    id: fileId,
    ownerId: params.ownerId,
    orderId: params.documentId,
    kind: params.isTrialWatermarked ? 'document_trial' : 'document_clean',
    originalName,
    storageKey,
    mimeType: 'application/pdf',
    sizeBytes: buffer.length,
    createdAt: new Date().toISOString(),
  });

  return { fileId, originalName, sizeBytes: buffer.length };
}
