import { registerViaSignup } from './signupHelper.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ods-trial-test-'));
const tmpDbPath = path.join(tmpDir, 'test-ods-data.json');
process.env.ODS_DATA_FILE = tmpDbPath;
process.env.NODE_ENV = 'test';

import type { Server } from 'node:http';
import { createApp } from '../server.ts';
import { renderDocumentPdfBuffer } from '../server/pdfGenerator.ts';

describe('AI Document Trial, Permanent Watermark & Payment Verification', () => {
  let server: Server;
  let baseUrl = '';
  let adminToken = '';
  let cust1Token = '';
  let cust2Token = '';

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Claim first admin account
    const claimRes = await fetch(`${baseUrl}/api/auth/claim-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'ODS Admin',
        email: 'admin@ods-trial.test',
        password: 'AdminPassword!123',
      }),
    });
    assert.equal(claimRes.status, 201);
    adminToken = ((await claimRes.json()) as { token: string }).token;

    // Register customer 1
    const c1Res = await registerViaSignup(baseUrl, {
        name: 'Customer One',
        email: 'c1@ods-trial.test',
        phone: '+2348011111111',
        password: 'CustomerPassword!1',
      });
    assert.equal(c1Res.status, 201);
    cust1Token = ((await c1Res.json()) as { token: string }).token;

    // Register customer 2
    const c2Res = await registerViaSignup(baseUrl, {
        name: 'Customer Two',
        email: 'c2@ods-trial.test',
        phone: '+2348022222222',
        password: 'CustomerPassword!2',
      });
    assert.equal(c2Res.status, 201);
    cust2Token = ((await c2Res.json()) as { token: string }).token;
  });

  after(() => {
    server?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('embeds permanent TRIAL SAMPLE and UNPAID PREVIEW COPY across multi-page trial PDF bytes', () => {
    const longBody = Array.from(
      { length: 90 },
      (_, i) => `Clause ${i + 1}: Parties agree to professional digital service terms and verification procedures.`
    ).join('\n');

    const trialBuf = renderDocumentPdfBuffer({
      title: 'Multi-Page Trial Agreement',
      category: 'Business Documents',
      body: longBody,
      disclaimer: 'Review carefully before ordering the clean final copy.',
      isTrialWatermarked: true,
    });
    const trialText = trialBuf.toString('latin1');
    assert.ok(trialText.includes('TRIAL SAMPLE'), 'Trial PDF must embed TRIAL SAMPLE in bytes');
    assert.ok(
      trialText.includes('UNPAID PREVIEW COPY'),
      'Trial PDF must embed UNPAID PREVIEW COPY in bytes'
    );
    const pageMatches = trialText.match(/\/Type\s*\/Page\b/g) || [];
    assert.ok(pageMatches.length >= 2, 'Expected multi-page trial PDF');
    const wmOccurrences = trialText.match(/TRIAL SAMPLE/g) || [];
    assert.ok(
      wmOccurrences.length >= pageMatches.length * 2,
      'Watermark must repeat across all pages'
    );

    const cleanBuf = renderDocumentPdfBuffer({
      title: 'Multi-Page Clean Agreement',
      category: 'Business Documents',
      body: longBody,
      disclaimer: 'Final verified document.',
      isTrialWatermarked: false,
      referenceCode: 'DOC-TEST-001',
    });
    const cleanText = cleanBuf.toString('latin1');
    assert.equal(cleanText.includes('TRIAL SAMPLE'), false, 'Clean PDF must NOT contain TRIAL SAMPLE');
    assert.equal(
      cleanText.includes('UNPAID PREVIEW COPY'),
      false,
      'Clean PDF must NOT contain UNPAID PREVIEW COPY'
    );
  });

  it('enforces end-to-end trial creation, 403 unpaid clean gate, IDOR block, proof upload, manual admin confirmation, and idempotency', async () => {
    // 1. Fetch public bootstrap to get active payment method & template
    const bootRes = await fetch(`${baseUrl}/api/public/bootstrap`);
    assert.equal(bootRes.status, 200);
    const boot = (await bootRes.json()) as {
      siteConfig: { paymentMethods: Array<{ id: string; name: string }> };
      documentTemplates: Array<{ id: string; title: string; priceNgn?: number }>;
    };
    assert.ok(boot.siteConfig.paymentMethods.length > 0, 'Active payment methods seeded');
    assert.ok(boot.documentTemplates.length > 0, 'Document templates seeded');
    const methodId = boot.siteConfig.paymentMethods[0].id;
    const templateId = boot.documentTemplates[0].id;

    // 2. Customer 1 saves a trial document (simulating saved AI trial output)
    const createRes = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cust1Token}`,
      },
      body: JSON.stringify({
        templateId,
        title: 'Partnership Proposal Draft',
        category: 'Business Documents',
        classification: 'business',
        content: 'This partnership proposal outlines joint venture deliverables and milestones.',
      }),
    });
    assert.equal(createRes.status, 201);
    const { document: doc } = (await createRes.json()) as {
      document: { id: string; paymentStatus: string; trialPdfFileId: string; finalStatus: string };
    };
    assert.equal(doc.paymentStatus, 'unpaid');
    assert.equal(doc.finalStatus, 'awaiting_payment');
    assert.ok(doc.trialPdfFileId);

    // 3. Downloading trial PDF returns permanently watermarked PDF bytes
    const trialDl = await fetch(`${baseUrl}/api/documents/${doc.id}/download?variant=trial`, {
      headers: { Authorization: `Bearer ${cust1Token}` },
    });
    assert.equal(trialDl.status, 200);
    const trialBytes = Buffer.from(await trialDl.arrayBuffer()).toString('latin1');
    assert.ok(trialBytes.includes('TRIAL SAMPLE'));

    // 4. Clean download MUST be blocked (403) before payment confirmation
    const unpaidCleanDl = await fetch(`${baseUrl}/api/documents/${doc.id}/download?variant=clean`, {
      headers: { Authorization: `Bearer ${cust1Token}` },
    });
    assert.equal(unpaidCleanDl.status, 403);

    // 5. Cross-customer IDOR attempt MUST be blocked (403)
    const idorDl = await fetch(`${baseUrl}/api/documents/${doc.id}/download?variant=trial`, {
      headers: { Authorization: `Bearer ${cust2Token}` },
    });
    assert.equal(idorDl.status, 403);

    // 6. Customer submits payment proof -> strictly pending_verification (never paid!)
    const payRes = await fetch(`${baseUrl}/api/documents/${doc.id}/submit-payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cust1Token}`,
      },
      body: JSON.stringify({
        paymentMethodId: methodId,
        paymentRef: 'NIP-REF-998877',
        paymentNote: 'Sent from GTBank',
      }),
    });
    assert.equal(payRes.status, 201);
    const payJson = (await payRes.json()) as {
      document: { paymentStatus: string; finalStatus: string };
      invoice: { id: string; status: string; amountNgn: number };
    };
    assert.equal(payJson.document.paymentStatus, 'pending_verification');
    assert.equal(payJson.document.finalStatus, 'awaiting_payment');
    assert.equal(payJson.invoice.status, 'awaiting_verification');

    // 7. Customer MUST be blocked from confirming their own payment
    const selfConfirm = await fetch(`${baseUrl}/api/admin/invoices/${payJson.invoice.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cust1Token}`,
      },
      body: JSON.stringify({ status: 'paid' }),
    });
    assert.equal(selfConfirm.status, 403);

    // 8. Admin confirms payment -> auto-generates clean unwatermarked PDF
    const confirmRes = await fetch(`${baseUrl}/api/admin/invoices/${payJson.invoice.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'paid', verificationNote: 'Verified on bank statement.' }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmJson = (await confirmRes.json()) as {
      invoice: { status: string };
      document: { paymentStatus: string; finalStatus: string; cleanPdfFileId: string };
      cleanFileId: string;
      alreadyConfirmed: boolean;
    };
    assert.equal(confirmJson.invoice.status, 'paid');
    assert.equal(confirmJson.document.paymentStatus, 'confirmed');
    assert.equal(confirmJson.document.finalStatus, 'ready');
    assert.equal(confirmJson.alreadyConfirmed, false);
    assert.ok(confirmJson.cleanFileId);

    // 9. Duplicate confirmation MUST be idempotent
    const dupRes = await fetch(`${baseUrl}/api/admin/invoices/${payJson.invoice.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'paid' }),
    });
    assert.equal(dupRes.status, 200);
    const dupJson = (await dupRes.json()) as { alreadyConfirmed: boolean; cleanFileId: string };
    assert.equal(dupJson.alreadyConfirmed, true);
    assert.equal(dupJson.cleanFileId, confirmJson.cleanFileId);

    // 10. Clean PDF download now succeeds (200) and has NO TRIAL SAMPLE watermark
    const cleanDl = await fetch(`${baseUrl}/api/documents/${doc.id}/download?variant=clean`, {
      headers: { Authorization: `Bearer ${cust1Token}` },
    });
    assert.equal(cleanDl.status, 200);
    const cleanBytes = Buffer.from(await cleanDl.arrayBuffer()).toString('latin1');
    assert.equal(cleanBytes.includes('TRIAL SAMPLE'), false);

    // 11. Other customer still blocked from downloading customer 1's clean PDF
    const idorClean = await fetch(`${baseUrl}/api/documents/${doc.id}/download?variant=clean`, {
      headers: { Authorization: `Bearer ${cust2Token}` },
    });
    assert.equal(idorClean.status, 403);
  });

  it('supports admin payment methods CRUD, pricing updates, and watermark config live preview', async () => {
    // Create payment method
    const pmRes = await fetch(`${baseUrl}/api/admin/payment-methods`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'Zenith Corporate Transfer',
        type: 'bank_transfer',
        active: true,
        bankName: 'Zenith Bank',
        accountName: 'Oriental Digital Services',
        accountNumber: '1234567890',
        instructions: 'Use invoice reference as transfer narration.',
      }),
    });
    assert.equal(pmRes.status, 201);
    const { paymentMethod } = (await pmRes.json()) as { paymentMethod: { id: string } };

    // Verify visible in public bootstrap
    const bootRes = await fetch(`${baseUrl}/api/public/bootstrap`);
    const boot = (await bootRes.json()) as {
      siteConfig: { paymentMethods: Array<{ id: string; name: string }> };
      documentTemplates: Array<{ id: string }>;
    };
    assert.ok(boot.siteConfig.paymentMethods.some((m) => m.id === paymentMethod.id));

    // Update template price & trial toggle
    const tplId = boot.documentTemplates[0].id;
    const tplPatch = await fetch(`${baseUrl}/api/admin/templates/${tplId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ priceNgn: 15000, discountPercent: 10, trialEnabled: true }),
    });
    assert.equal(tplPatch.status, 200);
    const tplJson = (await tplPatch.json()) as {
      template: { priceNgn: number; discountPercent: number; trialEnabled: boolean };
    };
    assert.equal(tplJson.template.priceNgn, 15000);
    assert.equal(tplJson.template.discountPercent, 10);

    // Update watermark config & verify live PDF preview
    const wmPatch = await fetch(`${baseUrl}/api/admin/watermark-config`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        wording: 'TRIAL SAMPLE',
        supportingText: 'UNPAID PREVIEW COPY',
        opacity: 0.35,
        rotationAngle: 45,
      }),
    });
    assert.equal(wmPatch.status, 200);

    const previewRes = await fetch(`${baseUrl}/api/admin/watermark-preview`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ wording: 'TRIAL SAMPLE', supportingText: 'UNPAID PREVIEW COPY' }),
    });
    assert.equal(previewRes.status, 200);
    const previewBytes = Buffer.from(await previewRes.arrayBuffer()).toString('latin1');
    assert.ok(previewBytes.includes('TRIAL SAMPLE'));
  });
});
