import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.resolve(__dirname, '..', 'data');
function getDataFile(): string {
  return process.env.ODS_DATA_FILE
    ? path.resolve(process.env.ODS_DATA_FILE)
    : path.join(DEFAULT_DATA_DIR, 'ods-data.json');
}
function getBackupDir(): string {
  return path.join(path.dirname(getDataFile()), 'backups');
}

export type UserRole = 'customer' | 'staff' | 'admin';

export type ServiceCategory = 'design' | 'photo' | 'document' | 'travel' | 'internal';

export type OrderStatus =
  | 'submitted'
  | 'in_review'
  | 'in_progress'
  | 'revision_requested'
  | 'completed'
  | 'cancelled';

export type AiFeatureMode = 'auto' | 'manual_approval';
export type AiRequestStatus = 'auto_completed' | 'needs_manual_review' | 'in_progress' | 'delivered';

export interface SectionVisibility {
  aiHub: boolean;
  portfolio: boolean;
  services: boolean;
  testimonials: boolean;
  partnerLogos: boolean;
  process: boolean;
  faq: boolean;
}

export interface AiFeatureModes {
  chat: AiFeatureMode;
  brief: AiFeatureMode;
  document: AiFeatureMode;
  photo: AiFeatureMode;
}

export interface PartnerLogoItem {
  id: string;
  name: string;
  subtitle?: string;
}

export interface WatermarkConfig {
  wording: string;
  supportingText: string;
  fontFamily: 'helvetica' | 'times' | 'courier';
  fontSize: number;
  fontWeight: 'bold' | 'normal';
  color: string;
  opacity: number;
  rotationAngle: number;
  horizontalOffset: number;
  verticalOffset: number;
  repeatCount: number;
  coverage: 'tiled' | 'center';
}

export type PaymentMethodType = 'bank_transfer' | 'bank_deposit' | 'payment_gateway' | 'other';

export interface PaymentMethodConfig {
  id: string;
  name: string;
  type: PaymentMethodType;
  active: boolean;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  instructions?: string;
  additionalInfo?: string;
  gatewayProvider?: string;
  requiresProof: boolean;
  order: number;
}

export interface SiteConfig {
  companyName: string;
  slogan: string;
  website: string;
  whatsappNumber: string;
  contactEmail: string;
  officeLocation: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl?: string;
  aboutText?: string;
  currencyDisplay?: string;
  announcement: string;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  primaryColor: string;
  accentColor: string;
  animationsEnabled: boolean;
  aiAssistantEnabled: boolean;
  aiSystemInstructions: string;
  logoUrl?: string;
  faviconUrl?: string;
  flyerHighlightUrls?: string[];
  sectionVisibility?: SectionVisibility;
  aiFeatureModes?: AiFeatureModes;
  partnerLogos?: PartnerLogoItem[];
  watermarkConfig?: WatermarkConfig;
  paymentMethods?: PaymentMethodConfig[];
  bankDetails?: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    instructions: string;
  };
  socialLinks?: {
    instagram?: string;
    facebook?: string;
    x?: string;
    linkedin?: string;
  };
  integrations: {
    geminiConnected: boolean;
    paymentGateway: string;
    flightGdsProvider: string;
    cloudStorageProvider: string;
    emailProvider: string;
  };
}

export interface ServiceItem {
  id: string;
  slug: string;
  title: string;
  category: ServiceCategory;
  shortDescription: string;
  fullDescription: string;
  priceNgn: number;
  expressFeeNgn?: number;
  discountPercent?: number;
  turnaround: string;
  deliverables: string[];
  requiredFields: string[];
  workflowType: 'design' | 'photo' | 'document' | 'travel' | 'internal';
  complianceNote?: string;
  isDraftTemplate?: boolean;
  requiresProfessionalReview?: boolean;
  published: boolean;
  status: 'active' | 'inactive' | 'pending_confirmation';
  featured: boolean;
}

export interface PortfolioItem {
  id: string;
  title: string;
  category: string;
  turnaround: string;
  summary: string;
  imageUrl: string;
  targetRoute: 'services' | 'photo-centre' | 'document-centre' | 'travel' | 'ai-design';
  targetCategory?: ServiceCategory | 'all';
  order: number;
  visible: boolean;
  createdAt: string;
}

export interface AiRequestRecord {
  id: string;
  feature: 'chat' | 'brief' | 'document' | 'photo';
  title: string;
  inputSummary: string;
  inputData?: string;
  aiOutput: string;
  manualOverrideOutput?: string;
  status: AiRequestStatus;
  userId?: string;
  userName?: string;
  userEmail?: string;
  quotedPriceNgn?: number;
  finalFileId?: string;
  finalFileName?: string;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentTemplate {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  classification: 'business' | 'draft_legal' | 'draft_property' | 'assistance_checklist';
  requiresReview: boolean;
  priceNgn?: number;
  discountPercent?: number;
  optionalFeeNgn?: number;
  optionalFeeLabel?: string;
  trialEnabled?: boolean;
  fields: Array<{
    key: string;
    label: string;
    type: 'text' | 'textarea' | 'date' | 'select';
    required: boolean;
    placeholder?: string;
    options?: string[];
  }>;
  active: boolean;
}

export interface KnowledgeEntry {
  id: string;
  title: string;
  category: string;
  content: string;
  updatedAt: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
}

export interface TestimonialItem {
  id: string;
  clientName: string;
  role: string;
  company: string;
  quote: string;
  serviceUsed: string;
  verified: boolean;
  /** Star rating, 1 to 5. Optional so existing records remain valid. */
  rating?: number;
  createdAt: string;
}

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  department?: string;
  passwordSalt: string;
  passwordHash: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  totpSecret?: string;
  pendingMfaSecret?: string;
  totpBackupHashes?: string[];
  active: boolean;
  createdAt: string;
  notes?: string;
  /** The single super-admin account. Always role 'admin'; only the owner can change roles. */
  ownerAccount?: boolean;
}

export interface StoredSession {
  id: string;
  tokenHash: string;
  userId: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: number;
}

export interface StoredAuthToken {
  id: string;
  tokenHash: string;
  userId: string;
  purpose: 'password_reset' | 'email_verify' | 'mfa_challenge';
  expiresAt: number;
  used: boolean;
  createdAt: string;
}

export interface StoredFileRecord {
  id: string;
  ownerId: string;
  orderId?: string;
  kind: 'customer_upload' | 'deliverable' | 'payment_proof' | 'document_trial' | 'document_clean';
  originalName: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface OrderAttachment {
  id: string;
  fileId?: string;
  kind?: 'customer_upload' | 'deliverable' | 'payment_proof';
  name: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface OrderMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  text: string;
  createdAt: string;
}

export interface OrderInternalNote {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface TravelQuoteOption {
  airline: string;
  route: string;
  departureTime: string;
  arrivalTime: string;
  stops: string;
  baggage: string;
  fareNgn: number;
}

export interface TravelQuoteRecord {
  options: TravelQuoteOption[];
  validUntil: string;
  supplierNote?: string;
  postedAt: string;
  postedBy: string;
}

export interface ServiceOrder {
  id: string;
  reference: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  serviceId: string;
  serviceTitle: string;
  category: ServiceCategory;
  status: OrderStatus;
  amountNgn: number;
  details: Record<string, string>;
  aiOutput?: string;
  attachments: OrderAttachment[];
  messages: OrderMessage[];
  internalNotes?: OrderInternalNote[];
  travelQuote?: TravelQuoteRecord;
  verifiedBookingRef?: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  deliverableSummary?: string;
  revisionCount: number;
  createdAt: string;
  updatedAt: string;
}

export type DocumentPaymentStatus =
  | 'free'
  | 'unpaid'
  | 'pending_verification'
  | 'confirmed'
  | 'rejected'
  | 'more_info_required';

export interface CustomerDocument {
  id: string;
  orderId?: string;
  userId: string;
  templateId?: string;
  submittedFields?: Record<string, string>;
  title: string;
  category: string;
  classification: 'business' | 'draft_legal' | 'draft_property' | 'assistance_checklist';
  content: string;
  disclaimer: string;
  status: 'draft' | 'in_review' | 'approved';
  version?: number;
  priceNgn?: number;
  discountPercent?: number;
  optionalFeeApplied?: boolean;
  optionalFeeNgn?: number;
  optionalFeeLabel?: string;
  trialEnabled?: boolean;
  isDraftWatermark?: boolean;
  trialPdfFileId?: string;
  cleanPdfFileId?: string;
  paymentStatus?: DocumentPaymentStatus;
  finalStatus?: 'awaiting_payment' | 'generating' | 'ready';
  invoiceId?: string;
  paymentMethodId?: string;
  paymentMethodName?: string;
  paymentRef?: string;
  paymentProofFileId?: string;
  paymentProofNote?: string;
  adminVerificationNote?: string;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  cleanGeneratedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceRecord {
  id: string;
  reference: string;
  orderId: string;
  documentId?: string;
  userId: string;
  customerName: string;
  serviceTitle: string;
  amountNgn: number;
  currency: 'NGN';
  status:
    | 'pending'
    | 'awaiting_verification'
    | 'paid'
    | 'rejected'
    | 'more_info_required'
    | 'refunded';
  paymentMethod: string;
  paymentMethodId?: string;
  paymentNote?: string;
  proofReference?: string;
  proofFileId?: string;
  verificationNote?: string;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  cleanDocumentTriggered?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: 'new' | 'replied' | 'archived';
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  target: string;
  createdAt: string;
}

export interface AiUsageLog {
  id: string;
  feature: 'chat' | 'brief' | 'document' | 'photo';
  userId?: string;
  ok: boolean;
  latencyMs: number;
  error?: string;
  createdAt: string;
}

export interface OdsDatabase {
  siteConfig: SiteConfig;
  services: ServiceItem[];
  portfolioItems: PortfolioItem[];
  documentTemplates: DocumentTemplate[];
  knowledgeBase: KnowledgeEntry[];
  faqs: FaqItem[];
  testimonials: TestimonialItem[];
  users: StoredUser[];
  sessions: StoredSession[];
  authTokens: StoredAuthToken[];
  pendingSignups: PendingSignup[];
  files: StoredFileRecord[];
  inquiries: ContactInquiry[];
  orders: ServiceOrder[];
  documents: CustomerDocument[];
  invoices: InvoiceRecord[];
  notifications: NotificationItem[];
  auditLogs: AuditLogItem[];
  aiLogs: AiUsageLog[];
  aiRequests: AiRequestRecord[];
}

export function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateRef(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

const DEFAULT_SERVICES: ServiceItem[] = [
  // A. Graphic Design & Branding
  {
    id: 'srv_event_flyers',
    slug: 'event-flyers',
    title: 'Event Flyers',
    category: 'design',
    shortDescription: 'Print-ready and social-first promotional flyers tailored to conferences, launches, concerts, and corporate events.',
    fullDescription: 'Structured creative briefs converted into striking editorial flyers in Instagram, WhatsApp, and print-ready A4/A5 specifications.',
    priceNgn: 15000,
    turnaround: '24–48 hours',
    deliverables: ['High-resolution PNG/JPG', 'Print-ready PDF (CMYK)', '2 revision rounds'],
    requiredFields: ['Event title', 'Date & time', 'Venue', 'Contact details', 'Preferred colours'],
    workflowType: 'design',
    published: true,
    status: 'active',
    featured: true,
  },
  {
    id: 'srv_business_cards',
    slug: 'business-cards',
    title: 'Business Cards',
    category: 'design',
    shortDescription: 'Front-and-back executive business card systems ready for matte, gloss, or foil printing.',
    fullDescription: 'Clean typographic hierarchy with bleeds, trim marks, and QR contact integration built for modern professionals.',
    priceNgn: 12000,
    turnaround: '24 hours',
    deliverables: ['Print-ready PDF with bleed', 'Digital preview PNG', 'QR code layout option'],
    requiredFields: ['Full name', 'Role / title', 'Phone & email', 'Website', 'Brand colours'],
    workflowType: 'design',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_company_branding',
    slug: 'company-branding',
    title: 'Company Branding',
    category: 'design',
    shortDescription: 'Complete visual identity systems including palette, typography rules, social kits, and brand guidelines.',
    fullDescription: 'A cohesive visual architecture that aligns your logo, stationery, digital collateral, and promotional campaigns.',
    priceNgn: 85000,
    turnaround: '5–7 business days',
    deliverables: ['Brand style guide PDF', 'Primary & secondary marks', 'Social media kit', 'Stationery suite'],
    requiredFields: ['Business name', 'Industry', 'Target audience', 'Brand values', 'Colour direction'],
    workflowType: 'design',
    published: true,
    status: 'active',
    featured: true,
  },
  {
    id: 'srv_logos',
    slug: 'business-website-logos',
    title: 'Business & Website Logos',
    category: 'design',
    shortDescription: 'Distinctive vector brand marks engineered for websites, signage, stationery, and mobile apps.',
    fullDescription: 'Concept development grounded in your positioning, delivered in scalable vector and transparent web formats.',
    priceNgn: 35000,
    turnaround: '2–4 business days',
    deliverables: ['SVG / PDF vector masters', 'Transparent PNG light & dark', 'Favicon mark'],
    requiredFields: ['Brand name', 'Tagline (optional)', 'Industry', 'Style preference'],
    workflowType: 'design',
    published: true,
    status: 'active',
    featured: true,
  },
  {
    id: 'srv_letterheads',
    slug: 'company-letterheads',
    title: 'Company Letterheads',
    category: 'design',
    shortDescription: 'Editable corporate letterheads and official memo stationery formatted for digital and print use.',
    fullDescription: 'Consistent margins, header marks, and footer contact blocks supplied in print PDF and editable formats.',
    priceNgn: 15000,
    turnaround: '24–48 hours',
    deliverables: ['A4 Print PDF', 'Editable template layout', 'Header/footer web assets'],
    requiredFields: ['Company name', 'Address', 'Email & phone', 'Registration number (optional)'],
    workflowType: 'design',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_promo_graphics',
    slug: 'promotional-graphics',
    title: 'Promotional Graphics',
    category: 'design',
    shortDescription: 'Campaign banners, product launch visuals, and WhatsApp/Instagram promotional assets.',
    fullDescription: 'Consistent multi-size creative packages built to communicate offers clearly across mobile and web.',
    priceNgn: 18000,
    turnaround: '24–48 hours',
    deliverables: ['Square & Story exports', 'Web banner format', 'Source layout brief'],
    requiredFields: ['Campaign headline', 'Key offer', 'Call to action', 'Dimensions'],
    workflowType: 'design',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_company_id_card',
    slug: 'company-id-card-design',
    title: 'Company ID Card Design',
    category: 'design',
    shortDescription: 'Genuine private company-issued staff ID badge layouts clearly marked as organizational identification.',
    fullDescription: 'Custom front/back corporate ID templates with staff photo frame, department coding, and optional QR verification link. Strictly for genuine private company use—not government ID.',
    priceNgn: 14000,
    turnaround: '24–48 hours',
    deliverables: ['CR80 print-ready PDF', 'Digital badge preview', 'Batch layout specification'],
    requiredFields: ['Organization name', 'Staff role fields', 'Logo upload', 'Brand colours'],
    workflowType: 'design',
    complianceNote: 'Private company identification only. Strictly distinct from government-issued ID documents.',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_work_id_card',
    slug: 'work-id-card-design',
    title: 'Work ID Card Design',
    category: 'design',
    shortDescription: 'Clean workplace access and employee identification card layouts for verified businesses and teams.',
    fullDescription: 'Professional workplace badge systems designed with clear corporate branding, validity windows, and print bleed specs.',
    priceNgn: 14000,
    turnaround: '24–48 hours',
    deliverables: ['Front & back CR80 PDF', 'Editable badge layout guide'],
    requiredFields: ['Employer name', 'Authorized department', 'Staff details', 'Logo upload'],
    workflowType: 'design',
    complianceNote: 'Genuine private workplace badges only. Official government identification is never produced or altered.',
    published: true,
    status: 'active',
    featured: false,
  },

  // B. Photo Editing & Image Services
  {
    id: 'srv_bg_replacement',
    slug: 'background-replacement',
    title: 'Background Replacement',
    category: 'photo',
    shortDescription: 'Clean subject extraction with natural lighting matching for studio, office, or neutral backdrops.',
    fullDescription: 'High-precision cutout and lighting balance suitable for portraits, e-commerce products, and corporate profiles.',
    priceNgn: 5000,
    turnaround: '12–24 hours',
    deliverables: ['High-res PNG/JPG', 'Transparent PNG cutout'],
    requiredFields: ['Original photo', 'Target background style', 'Output dimensions'],
    workflowType: 'photo',
    published: true,
    status: 'active',
    featured: true,
  },
  {
    id: 'srv_id_photo_prep',
    slug: 'professional-id-photo',
    title: 'Professional ID Photo Preparation',
    category: 'photo',
    shortDescription: 'Passport-size cropping, neutral background cleanup, and lighting adjustment that strictly preserves identity.',
    fullDescription: 'Formats existing photos to standard biometric crop ratios and clean backgrounds without altering facial features or identity.',
    priceNgn: 4500,
    turnaround: '12 hours',
    deliverables: ['Single digital portrait', 'Printable grid sheet PDF'],
    requiredFields: ['Clear front-facing photo', 'Target dimension standard', 'Background colour'],
    workflowType: 'photo',
    complianceNote: 'Strictly preserves the subject’s natural identity and complies with standard photo framing rules.',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_head_swap',
    slug: 'creative-head-swap',
    title: 'Consensual Creative Head Swap',
    category: 'photo',
    shortDescription: 'Consensual creative photo compositing strictly for family portraits, group shots, and marketing concepts.',
    fullDescription: 'Combines approved poses from consensual photos (for example fixing a blink in a group portrait). Strictly prohibited for ID documents, impersonation, or identity verification bypass.',
    priceNgn: 8000,
    turnaround: '24 hours',
    deliverables: ['Composited high-res photo', 'Preview before delivery'],
    requiredFields: ['Source & target images', 'Explicit consent confirmation', 'Editing instructions'],
    workflowType: 'photo',
    complianceNote: 'Consensual creative photography only. Never used for ID documents, impersonation, or verification bypass.',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_photo_enhancement',
    slug: 'photo-enhancement',
    title: 'Personal Photo Enhancement',
    category: 'photo',
    shortDescription: 'Exposure, colour grading, sharpness, and noise reduction for personal and executive portraits.',
    fullDescription: 'Balanced studio finishing that restores clarity and warmth while keeping natural skin texture intact.',
    priceNgn: 4000,
    turnaround: '12–24 hours',
    deliverables: ['Enhanced JPG/PNG', 'Original vs. edited preview'],
    requiredFields: ['Original image', 'Tone preference', 'Additional notes'],
    workflowType: 'photo',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_bg_cleanup',
    slug: 'background-cleanup',
    title: 'Background Cleanup',
    category: 'photo',
    shortDescription: 'Remove stray objects, wires, distractions, and uneven shadows from photography.',
    fullDescription: 'Focused retouching to turn candid photos and product shots into clean, presentation-ready assets.',
    priceNgn: 4500,
    turnaround: '12–24 hours',
    deliverables: ['Cleaned high-res image'],
    requiredFields: ['Original image', 'Items to remove'],
    workflowType: 'photo',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_retouching',
    slug: 'image-retouching',
    title: 'Image Retouching',
    category: 'photo',
    shortDescription: 'Editorial blemish, dust, lighting, and colour harmony refinement for portraits and products.',
    fullDescription: 'Detailed manual and AI-assisted finishing suitable for corporate directories, websites, and campaigns.',
    priceNgn: 6000,
    turnaround: '24 hours',
    deliverables: ['Retouched high-res master'],
    requiredFields: ['Original image', 'Retouching level'],
    workflowType: 'photo',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_resize_format',
    slug: 'image-resizing-formatting',
    title: 'Image Resizing & Formatting',
    category: 'photo',
    shortDescription: 'Exact pixel dimensions, compression targets, and format conversion for portals, print, and social channels.',
    fullDescription: 'Accurate aspect-ratio preparation (WebP, PNG, JPG, PDF) matching web upload caps and print DPI requirements.',
    priceNgn: 3000,
    turnaround: '6–12 hours',
    deliverables: ['Formatted image package'],
    requiredFields: ['Original image', 'Target dimensions & format', 'Max file size'],
    workflowType: 'photo',
    published: true,
    status: 'active',
    featured: false,
  },

  // C. Document Preparation & Application Assistance
  {
    id: 'srv_law_docs',
    slug: 'law-documents',
    title: 'Law Documents (Draft Prep)',
    category: 'document',
    shortDescription: 'Structured draft preparation for NDAs, service agreements, letters, and corporate templates.',
    fullDescription: 'Organizes your facts into professionally formatted draft documents ready for review by a qualified legal practitioner.',
    priceNgn: 25000,
    turnaround: '24–48 hours',
    deliverables: ['Formatted draft PDF', 'Editable text copy'],
    requiredFields: ['Document type', 'Party details', 'Key terms', 'Jurisdiction'],
    workflowType: 'document',
    isDraftTemplate: true,
    requiresProfessionalReview: true,
    complianceNote: 'Draft preparation only — must be reviewed by a licensed lawyer before formal execution.',
    published: true,
    status: 'active',
    featured: true,
  },
  {
    id: 'srv_property_docs',
    slug: 'property-documents',
    title: 'Property Documents (Draft Prep)',
    category: 'document',
    shortDescription: 'Draft tenancy agreements, offer letters, inspection summaries, and property correspondence packs.',
    fullDescription: 'Prepares organized draft documentation and transaction checklists for landlords, agents, and buyers. Official title certificates are issued solely by the relevant land registry.',
    priceNgn: 25000,
    turnaround: '24–48 hours',
    deliverables: ['Formatted draft PDF', 'Document checklist'],
    requiredFields: ['Property address', 'Parties involved', 'Agreement type', 'Key terms'],
    workflowType: 'document',
    isDraftTemplate: true,
    requiresProfessionalReview: true,
    complianceNote: 'Draft only. Official land titles and statutory deeds must be processed and issued by authorized registries and legal counsel.',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_banking_assist',
    slug: 'banking-document-assistance',
    title: 'Banking Document Assistance',
    category: 'document',
    shortDescription: 'Application checklists, request letters, and compliance document organization for genuine bank submissions.',
    fullDescription: 'Helps clients compile verified supporting paperwork and formal bank correspondence. We never create, edit, or alter bank statements, transaction histories, or proof of funds.',
    priceNgn: 20000,
    turnaround: '24 hours',
    deliverables: ['Application readiness checklist', 'Formal cover letter draft PDF'],
    requiredFields: ['Institution type', 'Request purpose', 'Checklist notes'],
    workflowType: 'document',
    complianceNote: 'Assistance and cover letters only. We never fabricate or alter bank statements, balances, transaction histories, or proof of funds.',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_shipping_docs',
    slug: 'shipping-documents',
    title: 'Shipping Documents',
    category: 'document',
    shortDescription: 'Draft commercial invoices, packing lists, cargo manifests, and shipment preparation packs.',
    fullDescription: 'Structured preparation of trade and logistics paperwork ready for carrier review and authorized customs filing.',
    priceNgn: 22000,
    turnaround: '24 hours',
    deliverables: ['Commercial invoice draft PDF', 'Packing list PDF'],
    requiredFields: ['Shipper & consignee', 'Cargo description', 'Weight/dimensions', 'Route'],
    workflowType: 'document',
    isDraftTemplate: true,
    complianceNote: 'Draft commercial documentation for carrier and customs submission review.',
    published: true,
    status: 'active',
    featured: true,
  },
  {
    id: 'srv_customs_docs',
    slug: 'customs-documentation',
    title: 'Customs Documentation',
    category: 'document',
    shortDescription: 'Export/import documentation checklists, HS code organization, and customs clearance file preparation.',
    fullDescription: 'Organizes supporting commercial paperwork required by licensed clearing agents and official customs authorities.',
    priceNgn: 25000,
    turnaround: '24–48 hours',
    deliverables: ['Clearance readiness dossier PDF', 'Itemized declaration worksheet'],
    requiredFields: ['Origin & destination', 'Goods list', 'Estimated value', 'Incoterms'],
    workflowType: 'document',
    complianceNote: 'Preparation and checklist support only. Official customs approvals are issued exclusively by authorized customs agencies.',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_passport_assist',
    slug: 'passport-application-assistance',
    title: 'Passport Application Assistance',
    category: 'document',
    shortDescription: 'Step-by-step official passport filing guidance, appointment checklists, and document verification packs.',
    fullDescription: 'Helps applicants organize required supporting records and verify form accuracy prior to submitting through official immigration authorities.',
    priceNgn: 18000,
    turnaround: '24 hours',
    deliverables: ['Verified submission checklist PDF', 'Form prep summary', 'Appointment guide'],
    requiredFields: ['Application type (new/renewal)', 'Applicant details', 'Issuing country'],
    workflowType: 'document',
    complianceNote: 'Application guidance only. Official passports and visas are issued exclusively by authorized government immigration agencies.',
    published: true,
    status: 'active',
    featured: false,
  },
  {
    id: 'srv_licence_assist',
    slug: 'work-drivers-licence-assistance',
    title: 'Work & Driver’s Licence Assistance',
    category: 'document',
    shortDescription: 'Guided application preparation, renewal checklists, and documentation organization for authorized licensing bodies.',
    fullDescription: 'Reduces filing errors by organizing all supporting documents required for official submission to the appropriate licensing authority.',
    priceNgn: 15000,
    turnaround: '24 hours',
    deliverables: ['Application checklist PDF', 'Submission readiness summary'],
    requiredFields: ['Licence category', 'Application type', 'Jurisdiction'],
    workflowType: 'document',
    complianceNote: 'Preparation assistance only. Official licences are issued solely by authorized government agencies.',
    published: true,
    status: 'active',
    featured: false,
  },

  // D. Travel & Flight Services
  {
    id: 'srv_flight_tickets',
    slug: 'trackable-flight-tickets',
    title: 'Trackable Flight Tickets (Assisted Request)',
    category: 'travel',
    shortDescription: 'Assisted flight itinerary search and verified booking request workflow via authorized travel partners.',
    fullDescription: 'Submit your route, dates, passenger count, cabin preference, and baggage requirements. Requests are fulfilled exclusively through authorized airline or GDS booking partners—never generating fictional tickets or PNRs.',
    priceNgn: 10000,
    turnaround: 'Assisted quote in 2–6 hours',
    deliverables: ['Verified itinerary quote', 'Official booking confirmation via authorized supplier'],
    requiredFields: ['Departure & destination', 'Travel dates', 'Passengers & class', 'Baggage preferences'],
    workflowType: 'travel',
    complianceNote: 'Live GDS booking requires an authorized supplier API connection. Until connected, requests enter our assisted booking queue and never generate fictional tickets.',
    published: true,
    status: 'active',
    featured: true,
  },

  // E. Internal Unpublished Placeholders (Strictly hidden until owner confirms meaning!)
  {
    id: 'srv_internal_binary_docs',
    slug: 'binary-documents',
    title: 'Binary Documents',
    category: 'internal',
    shortDescription: 'Preserved internal inventory term from promotional flyer — awaiting owner confirmation before publishing.',
    fullDescription: 'Held unpublished and inactive in the internal service inventory until the business owner confirms the exact service scope, deliverables, and compliance rules.',
    priceNgn: 0,
    turnaround: 'Pending confirmation',
    deliverables: [],
    requiredFields: [],
    workflowType: 'internal',
    complianceNote: 'Unpublished internal placeholder. Confirm intended meaning before activating.',
    published: false,
    status: 'pending_confirmation',
    featured: false,
  },
  {
    id: 'srv_internal_binary_id',
    slug: 'binary-id-card',
    title: 'Binary ID Card',
    category: 'internal',
    shortDescription: 'Preserved internal inventory term from promotional flyer — awaiting owner confirmation before publishing.',
    fullDescription: 'Held unpublished and inactive in the internal service inventory until the business owner confirms the exact service scope and compliance rules.',
    priceNgn: 0,
    turnaround: 'Pending confirmation',
    deliverables: [],
    requiredFields: [],
    workflowType: 'internal',
    complianceNote: 'Unpublished internal placeholder. Confirm intended meaning before activating.',
    published: false,
    status: 'pending_confirmation',
    featured: false,
  },
];

const DEFAULT_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'tpl_nda',
    slug: 'non-disclosure-agreement',
    title: 'Mutual Non-Disclosure Agreement (Draft)',
    category: 'Legal Drafts',
    summary: 'Confidentiality agreement draft between two businesses or collaborators.',
    classification: 'draft_legal',
    requiresReview: true,
    priceNgn: 15000,
    discountPercent: 0,
    trialEnabled: true,
    active: true,
    fields: [
      { key: 'partyA', label: 'First Party Name & Address', type: 'text', required: true, placeholder: 'Oriental Digital Services Ltd, Lagos' },
      { key: 'partyB', label: 'Second Party Name & Address', type: 'text', required: true, placeholder: 'Client Company Name, City' },
      { key: 'purpose', label: 'Purpose of Disclosure', type: 'textarea', required: true, placeholder: 'Evaluating a proposed digital services partnership' },
      { key: 'duration', label: 'Confidentiality Period', type: 'select', required: true, options: ['1 Year', '2 Years', '3 Years', '5 Years'] },
      { key: 'effectiveDate', label: 'Effective Date', type: 'date', required: true },
    ],
  },
  {
    id: 'tpl_tenancy',
    slug: 'tenancy-agreement-draft',
    title: 'Residential Tenancy Agreement (Draft)',
    category: 'Property Drafts',
    summary: 'Structured rental draft outline ready for solicitor review before signing.',
    classification: 'draft_property',
    requiresReview: true,
    priceNgn: 18000,
    discountPercent: 0,
    trialEnabled: true,
    active: true,
    fields: [
      { key: 'landlord', label: 'Landlord Full Name', type: 'text', required: true },
      { key: 'tenant', label: 'Tenant Full Name', type: 'text', required: true },
      { key: 'propertyAddress', label: 'Property Address', type: 'textarea', required: true },
      { key: 'rentAmount', label: 'Annual Rent & Currency', type: 'text', required: true, placeholder: 'NGN 1,500,000 per annum' },
      { key: 'startDate', label: 'Lease Start Date', type: 'date', required: true },
    ],
  },
  {
    id: 'tpl_commercial_invoice',
    slug: 'commercial-invoice-pack',
    title: 'Shipping Commercial Invoice & Packing List',
    category: 'Shipping & Customs',
    summary: 'Formatted export/import draft invoice and itemized packing summary for carrier review.',
    classification: 'business',
    requiresReview: false,
    priceNgn: 12000,
    discountPercent: 0,
    trialEnabled: true,
    active: true,
    fields: [
      { key: 'shipper', label: 'Shipper / Exporter Details', type: 'textarea', required: true },
      { key: 'consignee', label: 'Consignee / Receiver Details', type: 'textarea', required: true },
      { key: 'goods', label: 'Goods Description, Quantity & Value', type: 'textarea', required: true },
      { key: 'route', label: 'Origin & Destination Ports', type: 'text', required: true, placeholder: 'Lagos (LOS) to London (LHR)' },
      { key: 'incoterm', label: 'Incoterm', type: 'select', required: true, options: ['EXW', 'FOB', 'CIF', 'DDP'] },
    ],
  },
  {
    id: 'tpl_banking_checklist',
    slug: 'banking-application-checklist',
    title: 'Banking Support Letter & Readiness Checklist',
    category: 'Banking Assistance',
    summary: 'Legitimate request letter draft and verified submission checklist (never fabricates statements).',
    classification: 'assistance_checklist',
    requiresReview: true,
    priceNgn: 10000,
    discountPercent: 0,
    trialEnabled: true,
    active: true,
    fields: [
      { key: 'applicant', label: 'Applicant / Company Name', type: 'text', required: true },
      { key: 'institution', label: 'Bank / Financial Institution', type: 'text', required: true },
      { key: 'requestType', label: 'Request Purpose', type: 'select', required: true, options: ['Account Opening Checklist', 'Corporate Reference Request Letter', 'Card/Channel Dispute Letter', 'Loan Readiness Document List'] },
      { key: 'notes', label: 'Additional Context', type: 'textarea', required: true },
    ],
  },
  {
    id: 'tpl_passport_checklist',
    slug: 'passport-application-checklist',
    title: 'Passport Application Readiness Checklist',
    category: 'Government Application Assistance',
    summary: 'Organizes required records and appointment steps for official immigration filing.',
    classification: 'assistance_checklist',
    requiresReview: false,
    priceNgn: 8000,
    discountPercent: 0,
    trialEnabled: true,
    active: true,
    fields: [
      { key: 'fullName', label: 'Applicant Full Name', type: 'text', required: true },
      { key: 'applicationType', label: 'Application Type', type: 'select', required: true, options: ['Fresh Passport Application', 'Renewal (Expired/Expiring)', 'Change of Data Assistance', 'Lost Passport Official Reissue Prep'] },
      { key: 'country', label: 'Issuing Country', type: 'text', required: true, placeholder: 'Nigeria' },
      { key: 'targetOffice', label: 'Preferred Processing Office / City', type: 'text', required: false },
    ],
  },
  {
    id: 'tpl_licence_checklist',
    slug: 'work-drivers-licence-checklist',
    title: 'Work / Driver’s Licence Filing Checklist',
    category: 'Government Application Assistance',
    summary: 'Clear step-by-step documentation checklist for official licensing submissions.',
    classification: 'assistance_checklist',
    requiresReview: false,
    priceNgn: 7500,
    discountPercent: 0,
    trialEnabled: true,
    active: true,
    fields: [
      { key: 'applicantName', label: 'Applicant Full Name', type: 'text', required: true },
      { key: 'licenceType', label: 'Licence Type', type: 'select', required: true, options: ['New Driver’s Licence', 'Driver’s Licence Renewal', 'Commercial / Work Permit Prep'] },
      { key: 'state', label: 'State / Jurisdiction', type: 'text', required: true },
      { key: 'notes', label: 'Supporting Records Already Available', type: 'textarea', required: false },
    ],
  },
];

const DEFAULT_KNOWLEDGE: KnowledgeEntry[] = [
  {
    id: 'kb_overview',
    title: 'Company Overview & Contact',
    category: 'General',
    content:
      'Oriental Digital Services (slogan: "I DESIGN. I EDIT. I DELIVER.") is a digital creative agency and automated services platform. Website: https://www.orientalservices.com.ng. WhatsApp support: +234 706 812 8334. Core departments: Graphic Design & Branding, AI Photo Editing Centre, AI Document Preparation Centre, and Assisted Travel & Flight Requests.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'kb_compliance',
    title: 'Document & Photo Compliance Policy',
    category: 'Compliance',
    content:
      'Oriental Digital Services strictly never fabricates, alters, or reproduces official government passports, visas, driver’s licences, government IDs, bank statements, transaction histories, proof of funds, property titles, customs approvals, or airline tickets. Legal and property documents are prepared strictly as drafts recommending professional review. Creative head swaps require explicit consent and are barred from ID/verification use. Company/Work ID cards are strictly private organizational badges.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'kb_flights',
    title: 'Flight Requests Policy',
    category: 'Travel',
    content:
      'Customers submit departure/destination cities, travel dates, passenger counts, travel class, airline preference, and baggage notes. Live airline ticketing requires an authorized GDS/supplier API connection. While unlinked, all requests enter our assisted booking queue for manual verification and genuine supplier quoting.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'kb_payments',
    title: 'Payments & Revisions',
    category: 'Billing',
    content:
      'Every submitted service request creates an invoice in the customer dashboard. Online card checkout activates once a live payment gateway (such as Paystack, Flutterwave, or Stripe) is linked. Until then, customers can submit bank transfer confirmation references for administrator verification. Design orders include revision requests directly inside the dashboard.',
    updatedAt: new Date().toISOString(),
  },
];

const DEFAULT_FAQS: FaqItem[] = [
  {
    id: 'faq_1',
    question: 'How fast are graphic design and photo editing orders delivered?',
    answer:
      'Most photo editing and single-asset flyer or business card requests are completed within 12 to 48 hours. Complete branding suites typically take 5 to 7 business days, with revision tracking inside your dashboard.',
    category: 'Design & Photo',
  },
  {
    id: 'faq_2',
    question: 'Do you issue official passports, driver’s licences, or bank statements?',
    answer:
      'No. We provide legitimate application assistance, document organization, readiness checklists, and draft correspondence. Official government documents, financial statements, customs approvals, and airline tickets are issued exclusively by authorized agencies, banks, and airlines.',
    category: 'Compliance',
  },
  {
    id: 'faq_3',
    question: 'Are legal and property templates legally binding as soon as they are generated?',
    answer:
      'No. All generated legal and property documents are clearly marked as structured drafts designed to save preparation time. We recommend having a licensed lawyer review any agreement before execution.',
    category: 'Documents',
  },
  {
    id: 'faq_4',
    question: 'How do Trackable Flight Ticket requests work?',
    answer:
      'You submit your itinerary preferences through our Travel department. Once an authorized airline/GDS supplier API is active, live fare comparison and ticketing run automatically. Until then, our team handles your request manually as an assisted booking quote.',
    category: 'Travel',
  },
  {
    id: 'faq_5',
    question: 'How do I pay for an order or contact human support?',
    answer:
      'Every order creates an invoice in your Customer Dashboard where you can submit a payment confirmation reference for verification. You can also reach our team directly anytime using the floating WhatsApp button (+234 706 812 8334).',
    category: 'Payments & Support',
  },
];

const DEFAULT_PORTFOLIO: PortfolioItem[] = [
  {
    id: 'pf_design_branding',
    title: 'Corporate Identity & Gold-Foil Stationery',
    category: 'Graphic Design & Branding',
    turnaround: '2–5 days',
    summary: 'Complete visual branding suites combining embossed business cards, clean letterheads, packaging, and logo presentation boards.',
    imageUrl: 'media:luxDesignBranding',
    targetRoute: 'services',
    targetCategory: 'design',
    order: 0,
    visible: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pf_photo_retouch',
    title: 'Editorial Photo Retouching & Color Grading',
    category: 'Photo Editing',
    turnaround: '12–24 hours',
    summary: 'High-precision portrait cleanup, background replacement, tonal grading, and ID framing preserving natural likeness.',
    imageUrl: 'media:luxPhotoEditing',
    targetRoute: 'photo-centre',
    order: 1,
    visible: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pf_doc_prep',
    title: 'Executive Document & Legal Draft Packs',
    category: 'Document Preparation',
    turnaround: 'Same day – 48h',
    summary: 'Structured business correspondence, draft agreements, banking request templates, and clean PDF export ready for review.',
    imageUrl: 'media:luxDocumentPrep',
    targetRoute: 'document-centre',
    order: 2,
    visible: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pf_shipping_customs',
    title: 'International Cargo & Customs Dossiers',
    category: 'Shipping & Customs',
    turnaround: '24–48 hours',
    summary: 'Organized commercial invoices, packing lists, and clearance readiness checklists for air and sea freight shipments.',
    imageUrl: 'media:luxShippingCustoms',
    targetRoute: 'services',
    targetCategory: 'document',
    order: 3,
    visible: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pf_travel_flights',
    title: 'Assisted Travel & Flight Itineraries',
    category: 'Travel & Flight Services',
    turnaround: 'Guided quote',
    summary: 'Structured domestic and international flight quote requests processed strictly through authorized booking partners.',
    imageUrl: 'media:luxTravelFlights',
    targetRoute: 'travel',
    order: 4,
    visible: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pf_event_flyers',
    title: 'Event Flyers & Campaign Print Kits',
    category: 'Promotional Design',
    turnaround: '24–48 hours',
    summary: 'High-contrast digital and print flyers engineered for mobile engagement, launch announcements, and crisp press output.',
    imageUrl: 'media:portfolioFlyer',
    targetRoute: 'services',
    targetCategory: 'design',
    order: 5,
    visible: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const DEFAULT_SECTION_VISIBILITY: SectionVisibility = {
  aiHub: true,
  portfolio: true,
  services: true,
  testimonials: true,
  partnerLogos: true,
  process: true,
  faq: true,
};

const DEFAULT_AI_MODES: AiFeatureModes = {
  chat: 'auto',
  brief: 'auto',
  document: 'auto',
  photo: 'manual_approval',
};

const DEFAULT_WATERMARK_CFG: WatermarkConfig = {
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

const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    id: 'pm_bank_transfer',
    name: 'Bank Transfer (Manual Verification)',
    type: 'bank_transfer',
    active: true,
    bankName: 'Configure bank name in Admin Console',
    accountName: 'Oriental Digital Services',
    accountNumber: 'Configure account number in Admin Console',
    instructions:
      'Transfer the exact amount shown, upload your receipt screenshot or PDF, and submit your transaction reference for manual administrator verification.',
    additionalInfo: 'Clean final documents are generated automatically once payment is confirmed.',
    requiresProof: true,
    order: 0,
  },
  {
    id: 'pm_bank_deposit',
    name: 'Cash / Bank Deposit Slip',
    type: 'bank_deposit',
    active: true,
    bankName: 'Configure bank name in Admin Console',
    accountName: 'Oriental Digital Services',
    accountNumber: 'Configure account number in Admin Console',
    instructions:
      'Make a teller deposit using your document title as narration, then upload a clear photo of the stamped deposit slip.',
    requiresProof: true,
    order: 1,
  },
];

function buildInitialDb(): OdsDatabase {
  return {
    siteConfig: {
      companyName: 'Oriental Digital Services',
      slogan: 'I DESIGN. I EDIT. I DELIVER.',
      website: 'https://www.orientalservices.com.ng',
      whatsappNumber: '2347068128334',
      contactEmail: 'hello@orientalservices.com.ng',
      officeLocation: 'Lagos, Nigeria · Serving Clients Worldwide',
      heroEyebrow: 'Luxury Digital Agency & AI-Assisted Service Studio',
      heroTitle: 'I Design. I Edit. I Deliver.',
      heroSubtitle:
        'Order premium graphic design, studio photo editing, structured document preparation, shipping & customs assistance, and guided flight support—powered by our Gemini AI desk.',
      heroImageUrl: 'media:luxHeroStudio',
      aboutText:
        'Oriental Digital Services combines disciplined creative direction with practical AI-assisted workflows across graphic design, photo editing, document preparation, shipping documentation, and travel support.',
      currencyDisplay: 'NGN',
      announcement: '',
      maintenanceMode: false,
      maintenanceMessage: 'Scheduled studio maintenance is in progress. WhatsApp support remains open at +234 706 812 8334.',
      primaryColor: '#D4AF37',
      accentColor: '#FACC15',
      animationsEnabled: true,
      aiAssistantEnabled: true,
      aiSystemInstructions:
        'You are the Oriental Digital Services digital desk assistant. Be concise, warm, trustworthy, and clear. Never recommend unpublished services ("Binary Documents" or "Binary ID Card"). Strictly refuse any request to fabricate, forge, or alter passports, visas, driver’s licences, government IDs, bank statements, proof of funds, property titles, customs approvals, or airline tickets; guide customers toward legitimate application assistance and draft templates instead.',
      sectionVisibility: { ...DEFAULT_SECTION_VISIBILITY },
      aiFeatureModes: { ...DEFAULT_AI_MODES },
      partnerLogos: [],
      watermarkConfig: { ...DEFAULT_WATERMARK_CFG },
      paymentMethods: DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m })),
      integrations: {
        geminiConnected: Boolean(process.env.GEMINI_API_KEY),
        paymentGateway: 'Pending API credentials (manual transfer verification active)',
        flightGdsProvider: 'Pending authorized GDS/airline API (assisted requests active)',
        cloudStorageProvider: 'Local structured server store (connect cloud bucket for production scale)',
        emailProvider: 'In-app notifications (connect transactional SMTP/API provider for email)',
      },
    },
    services: DEFAULT_SERVICES,
    portfolioItems: DEFAULT_PORTFOLIO,
    documentTemplates: DEFAULT_TEMPLATES,
    knowledgeBase: DEFAULT_KNOWLEDGE,
    faqs: DEFAULT_FAQS,
    testimonials: [],
    users: [],
    sessions: [],
    authTokens: [],
    pendingSignups: [],
    files: [],
    inquiries: [],
    orders: [],
    documents: [],
    invoices: [],
    notifications: [],
    auditLogs: [],
    aiLogs: [],
    aiRequests: [],
  };
}

let dbCache: OdsDatabase | null = null;
let cachedFilePath = '';
let lastBackupTs = 0;

function ensureDataDir(): void {
  const dir = path.dirname(getDataFile());
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function writeRotatingBackup(dataFile: string): void {
  const now = Date.now();
  if (now - lastBackupTs < 1000 * 60 * 30) return; // At most every 30 min
  if (!fs.existsSync(dataFile)) return;
  try {
    const backupDir = getBackupDir();
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(dataFile, path.join(backupDir, `ods-data-${stamp}.json`));
    lastBackupTs = now;
    const files = fs
      .readdirSync(backupDir)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .reverse();
    for (const stale of files.slice(7)) {
      fs.unlinkSync(path.join(backupDir, stale));
    }
  } catch {
    // Non-fatal backup error
  }
}

export function resetDbCacheForTests(): void {
  dbCache = null;
  cachedFilePath = '';
}

export function countBackups(): number {
  const backupDir = getBackupDir();
  if (!fs.existsSync(backupDir)) return 0;
  return fs.readdirSync(backupDir).filter((f) => f.endsWith('.json')).length;
}

export function loadDb(): OdsDatabase {
  const dataFile = getDataFile();
  if (dbCache && cachedFilePath === dataFile) {
    dbCache.siteConfig.integrations.geminiConnected = Boolean(process.env.GEMINI_API_KEY);
    return dbCache;
  }

  ensureDataDir();
  if (fs.existsSync(dataFile)) {
    try {
      const raw = fs.readFileSync(dataFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<OdsDatabase>;
      const fallback = buildInitialDb();
      dbCache = {
        ...fallback,
        ...parsed,
        siteConfig: {
          ...fallback.siteConfig,
          ...(parsed.siteConfig ?? {}),
          heroImageUrl: parsed.siteConfig?.heroImageUrl || fallback.siteConfig.heroImageUrl,
          aboutText: parsed.siteConfig?.aboutText || fallback.siteConfig.aboutText,
          currencyDisplay: parsed.siteConfig?.currencyDisplay || fallback.siteConfig.currencyDisplay,
          maintenanceMode: Boolean(parsed.siteConfig?.maintenanceMode),
          maintenanceMessage:
            parsed.siteConfig?.maintenanceMessage || fallback.siteConfig.maintenanceMessage,
          sectionVisibility: {
            ...DEFAULT_SECTION_VISIBILITY,
            ...(parsed.siteConfig?.sectionVisibility ?? {}),
          },
          aiFeatureModes: {
            ...DEFAULT_AI_MODES,
            ...(parsed.siteConfig?.aiFeatureModes ?? {}),
          },
          partnerLogos: Array.isArray(parsed.siteConfig?.partnerLogos)
            ? parsed.siteConfig.partnerLogos
            : [],
          watermarkConfig: {
            ...DEFAULT_WATERMARK_CFG,
            ...(parsed.siteConfig?.watermarkConfig ?? {}),
          },
          paymentMethods:
            Array.isArray(parsed.siteConfig?.paymentMethods) &&
            parsed.siteConfig.paymentMethods.length > 0
              ? parsed.siteConfig.paymentMethods
              : DEFAULT_PAYMENT_METHODS.map((m) => ({
                  ...m,
                  bankName: parsed.siteConfig?.bankDetails?.bankName || m.bankName,
                  accountName: parsed.siteConfig?.bankDetails?.accountName || m.accountName,
                  accountNumber: parsed.siteConfig?.bankDetails?.accountNumber || m.accountNumber,
                  instructions: parsed.siteConfig?.bankDetails?.instructions || m.instructions,
                })),
          integrations: {
            ...fallback.siteConfig.integrations,
            ...(parsed.siteConfig?.integrations ?? {}),
            geminiConnected: Boolean(process.env.GEMINI_API_KEY),
          },
        },
        services: Array.isArray(parsed.services) && parsed.services.length > 0 ? parsed.services : fallback.services,
        portfolioItems:
          Array.isArray(parsed.portfolioItems) && parsed.portfolioItems.length > 0
            ? parsed.portfolioItems
            : fallback.portfolioItems,
        documentTemplates:
          Array.isArray(parsed.documentTemplates) && parsed.documentTemplates.length > 0
            ? parsed.documentTemplates.map((t) => {
                const def = fallback.documentTemplates.find((dt) => dt.id === t.id);
                return {
                  ...t,
                  priceNgn: typeof t.priceNgn === 'number' ? t.priceNgn : (def?.priceNgn ?? 10000),
                  trialEnabled:
                    typeof t.trialEnabled === 'boolean' ? t.trialEnabled : true,
                  discountPercent:
                    typeof t.discountPercent === 'number' ? t.discountPercent : 0,
                };
              })
            : fallback.documentTemplates,
        knowledgeBase: Array.isArray(parsed.knowledgeBase) ? parsed.knowledgeBase : fallback.knowledgeBase,
        faqs: Array.isArray(parsed.faqs) ? parsed.faqs : fallback.faqs,
        testimonials: Array.isArray(parsed.testimonials) ? parsed.testimonials : [],
        users: ensureOwnerAccount(Array.isArray(parsed.users) ? parsed.users : []),
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        authTokens: Array.isArray(parsed.authTokens) ? parsed.authTokens : [],
        pendingSignups: Array.isArray(parsed.pendingSignups) ? parsed.pendingSignups : [],
        files: Array.isArray(parsed.files) ? parsed.files : [],
        inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        aiLogs: Array.isArray(parsed.aiLogs) ? parsed.aiLogs : [],
        aiRequests: Array.isArray(parsed.aiRequests) ? parsed.aiRequests : [],
      };
      cachedFilePath = dataFile;
      return dbCache;
    } catch {
      // Preserve corrupt file for investigation before re-initializing
      const corruptPath = `${dataFile}.corrupt-${Date.now()}`;
      try {
        fs.copyFileSync(dataFile, corruptPath);
      } catch {
        // ignore
      }
    }
  }

  dbCache = buildInitialDb();
  cachedFilePath = dataFile;
  saveDb(dbCache);
  return dbCache;
}

export function saveDb(db: OdsDatabase): void {
  ensureDataDir();
  const dataFile = getDataFile();
  writeRotatingBackup(dataFile);
  dbCache = db;
  cachedFilePath = dataFile;
  const tmpFile = `${dataFile}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, dataFile);
}

export function revokeUserSessions(db: OdsDatabase, userId: string): void {
  db.sessions = db.sessions.filter((s) => s.userId !== userId);
}

export function stripInternalFieldsForCustomer(order: ServiceOrder): ServiceOrder {
  const { internalNotes: _hidden, ...rest } = order;
  return rest;
}

export function sanitizeUser(user: StoredUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    department: user.department,
    emailVerified: user.emailVerified,
    mfaEnabled: user.mfaEnabled,
    active: user.active,
    createdAt: user.createdAt,
    ownerAccount: user.ownerAccount === true,
  };
}

export function addAuditLog(
  db: OdsDatabase,
  actor: { id: string; name: string; role: UserRole },
  action: string,
  target: string
): void {
  db.auditLogs.unshift({
    id: generateId('aud'),
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    target,
    createdAt: new Date().toISOString(),
  });
  db.auditLogs = db.auditLogs.slice(0, 200);
}

export function addNotification(
  db: OdsDatabase,
  userId: string,
  title: string,
  message: string
): void {
  db.notifications.unshift({
    id: generateId('ntf'),
    userId,
    title,
    message,
    read: false,
    createdAt: new Date().toISOString(),
  });
  db.notifications = db.notifications.slice(0, 400);
}

/** A sign-up waiting for its email code. The password is stored hashed, never in clear. */
export interface PendingSignup {
  id: string;
  email: string;
  name: string;
  phone: string;
  passwordSalt: string;
  passwordHash: string;
  otpHash: string;
  otpExpiresAt: number;
  lastSentAt: number;
  attempts: number;
  createdAt: string;
}

/** Existing installs predate the owner flag: the earliest admin becomes the owner. */
export function ensureOwnerAccount(users: StoredUser[]): StoredUser[] {
  if (users.some((u) => u.ownerAccount)) return users;
  const first = users
    .filter((u) => u.role === 'admin')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (first) first.ownerAccount = true;
  return users;
}

function backupDirectory(): string {
  return path.join(path.dirname(getDataFile()), 'backups');
}

/** Copies the live data file to backups/ before a destructive change. Returns the file name. */
export function snapshotBeforeChange(label: string): string | null {
  const dataFile = getDataFile();
  if (!fs.existsSync(dataFile)) return null;
  const dir = backupDirectory();
  fs.mkdirSync(dir, { recursive: true });
  const name = `pre-${label}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  fs.copyFileSync(dataFile, path.join(dir, name));
  return name;
}

export function listBackupFiles(): Array<{ name: string; size: number; modifiedAt: string }> {
  const dir = backupDirectory();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((name) => {
      const stat = fs.statSync(path.join(dir, name));
      return { name, size: stat.size, modifiedAt: stat.mtime.toISOString() };
    })
    .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}
