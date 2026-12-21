export async function downloadDocumentPdf(params: {
  title: string;
  category: string;
  body: string;
  disclaimer: string;
  companyName?: string;
  isDraftWatermark?: boolean;
}): Promise<void> {
  // Dynamically import jsPDF only when exporting to keep initial bundle lean
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 52;
  const maxWidth = pageWidth - margin * 2;

  const paintDraftStamp = () => {
    if (!params.isDraftWatermark) return;
    doc.setTextColor(226, 232, 240);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(34);
    doc.text('DRAFT — REVIEW BEFORE SIGNING', pageWidth / 2, pageHeight / 2, {
      align: 'center',
      angle: 35,
    });
  };

  paintDraftStamp();

  // Obsidian black header bar with metallic gold accent
  doc.setFillColor(10, 10, 10);
  doc.rect(0, 0, pageWidth, 64, 'F');
  doc.setFillColor(212, 175, 55);
  doc.rect(0, 62, pageWidth, 2.5, 'F');
  doc.setTextColor(250, 204, 21);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text((params.companyName || 'ORIENTAL DIGITAL SERVICES').toUpperCase(), margin, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(212, 175, 55);
  doc.text('I DESIGN. I EDIT. I DELIVER.  ·  www.orientalservices.com.ng', margin, 48);

  let y = 104;

  doc.setTextColor(180, 134, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(params.category.toUpperCase(), margin, y);
  y += 20;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  const titleLines = doc.splitTextToSize(params.title, maxWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 22 + 10;

  doc.setFillColor(241, 245, 249);
  const discLines = doc.splitTextToSize(params.disclaimer, maxWidth - 24);
  const discHeight = discLines.length * 13 + 18;
  doc.rect(margin, y, maxWidth, discHeight, 'F');
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.text(discLines, margin + 12, y + 18);
  y += discHeight + 24;

  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const bodyLines = doc.splitTextToSize(params.body, maxWidth);

  for (const line of bodyLines) {
    if (y > pageHeight - 64) {
      doc.addPage();
      paintDraftStamp();
      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      y = 56;
    }
    doc.text(line, margin, y);
    y += 16;
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 40, pageWidth - margin, pageHeight - 40);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Prepared via Oriental Digital Services  ·  ${new Date().toLocaleDateString()}`,
      margin,
      pageHeight - 24
    );
    doc.text(`Page ${i} of ${pages}`, pageWidth - margin - 48, pageHeight - 24);
  }

  const safeSlug = params.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  doc.save(`${safeSlug || 'oriental-document'}.pdf`);
}

export async function downloadReceiptPdf(params: {
  reference: string;
  customerName: string;
  serviceTitle: string;
  amountNgn: number;
  status: string;
  paymentMethod: string;
  date: string;
  companyName?: string;
}): Promise<void> {
  const isPaid = params.status === 'paid';
  const isRefunded = params.status === 'refunded';
  const heading = isPaid
    ? `Payment Receipt ${params.reference}`
    : isRefunded
      ? `Refund Record ${params.reference}`
      : `Proforma Invoice ${params.reference} (UNPAID)`;

  const body = [
    `Reference: ${params.reference}`,
    `Customer: ${params.customerName}`,
    `Service: ${params.serviceTitle}`,
    `Amount: NGN ${params.amountNgn.toLocaleString('en-NG')}`,
    `Payment Status: ${params.status.replace(/_/g, ' ').toUpperCase()}`,
    `Payment Method: ${params.paymentMethod}`,
    `Issued Date: ${new Date(params.date).toLocaleString()}`,
    '',
    isPaid
      ? 'Thank you. This payment has been verified in Oriental Digital Services records.'
      : isRefunded
        ? 'This invoice has been marked refunded in Oriental Digital Services records.'
        : 'This is a proforma invoice awaiting payment verification. It is NOT a receipt of payment.',
    '',
    'For billing assistance, contact Oriental Digital Services on WhatsApp at +234 706 812 8334.',
  ].join('\n');

  await downloadDocumentPdf({
    title: heading,
    category: isPaid ? 'Verified Payment Receipt' : isRefunded ? 'Refund Record' : 'Proforma Invoice',
    body,
    companyName: params.companyName,
    disclaimer:
      'Generated directly from Oriental Digital Services account records. Pending transfers are marked Paid only after verification.',
  });
}
