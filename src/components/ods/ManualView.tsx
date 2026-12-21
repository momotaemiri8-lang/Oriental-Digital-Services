import { useState } from 'react';

type Audience = 'customer' | 'owner';

interface Section {
  id: string;
  audience: Audience;
  title: string;
  intro: string;
  steps?: string[];
  notes?: string[];
}

/** Kept in step with docs/OWNER_GUIDE.md. Update both when a workflow changes. */
const SECTIONS: Section[] = [
  {
    id: 'create-account',
    audience: 'customer',
    title: 'Create your account',
    intro: 'Accounts are verified by email before they exist, so the code you receive is the proof that the address is yours.',
    steps: [
      'Open Sign in, choose Create account, and enter your name, email, and a password of at least 8 characters with a letter and a number.',
      'Solve the quick puzzle: tap every tile that matches the prompt, then verify.',
      'Enter the 6-digit code sent to your email. It expires after 10 minutes, and you have five attempts.',
    ],
    notes: [
      'If the code does not arrive, check your spam folder, then use Resend code once the timer ends. Each resend needs a fresh puzzle.',
    ],
  },
  {
    id: 'sign-in',
    audience: 'customer',
    title: 'Sign in and protect your account',
    intro: 'Sign in with your email and password. For extra protection, switch on two-factor authentication.',
    steps: [
      'Go to Dashboard, then Settings, then Two-Factor Authentication (TOTP).',
      'Scan the code with an authenticator app and enter the 6-digit code to confirm.',
      'Save the recovery codes somewhere safe. Each one works once if you lose your phone.',
    ],
  },
  {
    id: 'order',
    audience: 'customer',
    title: 'Place an order',
    intro: 'Choose a service, describe what you need, and attach your files. Files are stored privately and are visible only to you and our team.',
    steps: [
      'Open Services and select the service you need, or start from the Photo Editing Centre or Document Centre.',
      'Attach files by dragging them onto the upload area, pasting an image, or choosing a file. On phones you can use the camera button to take a photo.',
      'Submit the order. You can track its status from your dashboard.',
    ],
    notes: [
      'Accepted files: JPEG, PNG, WebP and PDF for images and documents. Maximum 10 MB per file.',
    ],
  },
  {
    id: 'payment',
    audience: 'customer',
    title: 'Pay for an order',
    intro: 'Pay by bank transfer or online, whichever the invoice offers.',
    steps: [
      'Open the invoice from your dashboard and transfer the amount to the account shown.',
      'Enter your transfer reference and attach the receipt if you have one.',
      'We confirm payment and update your invoice. A paid invoice can be downloaded as a receipt.',
    ],
  },
  {
    id: 'delivery',
    audience: 'customer',
    title: 'Approve delivery, request revisions, or cancel',
    intro: 'You stay in control of every order from your dashboard.',
    steps: [
      'When a deliverable is ready, review it and approve it, or request a revision with notes.',
      'You can cancel an order only before work has started.',
    ],
  },
  {
    id: 'install',
    audience: 'customer',
    title: 'Install the app and turn on alerts',
    intro: 'The site can be installed on your phone or computer and works better with alerts turned on.',
    steps: [
      'On Chrome or Edge, select Install app when it appears at the bottom left of the page.',
      'On iPhone, open the site in Safari, tap Share, then Add to Home Screen.',
      'In your dashboard, open Notifications and choose Enable alerts. Alerts appear when a new notification arrives while the tab is in the background.',
    ],
  },
  {
    id: 'ai-tools',
    audience: 'customer',
    title: 'Use the AI tools',
    intro: 'The assistant, design brief studio, photo editing plan and document drafts use AI. Their output is a starting point for you to check, not professional or legal advice.',
    notes: [
      'Document drafts are prepared for legitimate use only. Review every draft before you sign or submit it.',
      'If the assistant is paused, use WhatsApp support from the Support page.',
    ],
  },
  {
    id: 'claim-admin',
    audience: 'owner',
    title: 'Claim the owner account',
    intro: 'The first administrator account is created once, from the sign-in page, and protected by the setup code.',
    steps: [
      'Open the sign-in page and select First-time Admin Setup.',
      'Enter your name, owner email, a strong password of at least 10 characters, and the setup code from your server settings (ADMIN_SETUP_CODE).',
      'Immediately enable two-factor authentication and store the recovery codes offline.',
    ],
  },
  {
    id: 'website-cms',
    audience: 'owner',
    title: 'Edit the website',
    intro: 'Most of the public site is managed from the Admin Console without a redeploy.',
    steps: [
      'Website CMS: company name, slogan, WhatsApp number, bank details, announcement banner, and section visibility.',
      'Services: add, price, feature, or hide services. New services start hidden until you publish them.',
      'FAQs and client testimonials. Testimonials appear only when marked verified. Use the import endpoint for bulk loading of genuine reviews.',
      'Images: upload a replacement for any slot, edit its alt text, or revert it to the original. See docs/MEDIA_LIBRARY.md.',
    ],
    notes: [
      'Page copy and legal text are part of the site code and are changed by a developer.',
    ],
  },
  {
    id: 'staff-orders',
    audience: 'owner',
    title: 'Run orders with your team',
    intro: 'Staff work from their own desk. Customers never see internal notes.',
    steps: [
      'Assign staff under Admin Console, then Users and Staff, with a department for each.',
      'Staff claim unassigned orders, download customer files, post internal notes, upload deliverables, and post verified flight quotes.',
      'Review open orders and payments from the Admin Console each day.',
    ],
  },
  {
    id: 'payments-owner',
    audience: 'owner',
    title: 'Confirm payments and issue receipts',
    intro: 'Bank transfers are confirmed by hand unless an online gateway is connected.',
    steps: [
      'Open Admin Console, then Payments, and check the transfer reference and receipt against your bank.',
      'Select Mark Paid. Unpaid invoices export as proforma invoices; paid invoices export as receipts.',
    ],
  },
  {
    id: 'ai-controls',
    audience: 'owner',
    title: 'Control the AI features',
    intro: 'You decide which AI features are on, and you can pause the assistant at any time.',
    steps: [
      'Use the AI section of the Admin Console to pause the assistant or switch individual features on or off.',
      'Review the AI queue for requests that need staff follow-up.',
    ],
    notes: [
      'AI features need the Gemini API key on the server. Without it, the assistant shows a neutral unavailable message and nothing is sent to the AI service.',
    ],
  },
  {
    id: 'backups',
    audience: 'owner',
    title: 'Keep your data safe',
    intro: 'All records live in one data file on the server, with rotating backups and private uploads beside it.',
    notes: [
      'Mount a persistent disk for the data folder in production. The last seven backups are kept automatically.',
      'Before any major change, copy the data folder. See docs/DEPLOYMENT.md for the restore steps.',
    ],
  },
];

export function ManualView() {
  const [audience, setAudience] = useState<Audience>('customer');
  const visible = SECTIONS.filter((s) => s.audience === audience);

  return (
    <div className="bg-[#0A0A0A] py-14 text-white">
      <div className="mx-auto max-w-[900px] px-5 sm:px-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#D4AF37]">Manual</p>
        <h1 className="mt-2 font-display text-4xl font-normal text-white">User &amp; owner guide</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#A3A3A3]">
          Short, practical steps for everyday use. For server setup and deployment, see the guides in the docs folder.
        </p>

        <div className="mt-8 flex border border-white/20 w-fit" role="tablist" aria-label="Manual audience">
          {(['customer', 'owner'] as Audience[]).map((a) => (
            <button
              key={a}
              role="tab"
              aria-selected={audience === a}
              type="button"
              onClick={() => setAudience(a)}
              className={`min-h-[44px] px-5 font-mono text-[11px] uppercase tracking-[0.1em] transition ${
                audience === a ? 'bg-[#FACC15] text-[#0A0A0A]' : 'text-[#A3A3A3] hover:text-white'
              }`}
            >
              {a === 'customer' ? 'Customers' : 'Owner & staff'}
            </button>
          ))}
        </div>

        <nav aria-label="Sections" className="mt-8 flex flex-wrap gap-2">
          {visible.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="min-h-[44px] border border-white/15 px-3 py-2 text-xs text-[#A3A3A3] hover:border-[#D4AF37] hover:text-white"
            >
              {s.title}
            </a>
          ))}
        </nav>

        <div className="mt-10 space-y-12">
          {visible.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-28 border-t border-[#2A2A2A] pt-8">
              <h2 className="font-display text-2xl text-white">{s.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#A3A3A3]">{s.intro}</p>
              {s.steps && (
                <ol className="mt-5 list-decimal space-y-3 pl-5 text-sm leading-relaxed text-white marker:text-[#D4AF37]">
                  {s.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              )}
              {s.notes && (
                <div className="mt-5 space-y-2 border border-[#D4AF37]/25 bg-[#121212] px-4 py-3">
                  {s.notes.map((note) => (
                    <p key={note} className="text-xs leading-relaxed text-[#F5D76E]">
                      {note}
                    </p>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
