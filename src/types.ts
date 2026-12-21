export type ActiveTab = 'email' | 'sms';

export type AppRoute =
  | 'home'
  | 'services'
  | 'service-detail'
  | 'ai-design'
  | 'photo-centre'
  | 'document-centre'
  | 'travel'
  | 'portfolio'
  | 'pricing'
  | 'about'
  | 'support'
  | 'tools'
  | 'manual'
  | 'legal'
  | 'auth'
  | 'dashboard'
  | 'staff'
  | 'admin'
  | 'not-found';

export type UserRole = 'customer' | 'staff' | 'admin';
export type ServiceCategory = 'design' | 'photo' | 'document' | 'travel' | 'internal';
export type OrderStatus =
  | 'submitted'
  | 'in_review'
  | 'in_progress'
  | 'revision_requested'
  | 'completed'
  | 'cancelled';

export interface BankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  instructions: string;
}

export interface SocialLinks {
  instagram?: string;
  facebook?: string;
  x?: string;
  linkedin?: string;
}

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
  bankDetails?: BankDetails;
  socialLinks?: SocialLinks;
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
  workflowType: ServiceCategory;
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

export interface DocumentTemplateField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'date' | 'select';
  required: boolean;
  placeholder?: string;
  options?: string[];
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
  fields: DocumentTemplateField[];
  active: boolean;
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

export interface KnowledgeEntry {
  id: string;
  title: string;
  category: string;
  content: string;
  updatedAt: string;
}

export interface PublicUser {
  ownerAccount?: boolean;
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  department?: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  active: boolean;
  createdAt: string;
}

export interface SessionInfo {
  id: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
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

export interface DesignBriefResult {
  summary: string;
  headlineSuggestions: string[];
  colorDirection: string;
  colorPalette?: Array<{ name: string; hex: string; usage: string }>;
  typographyDirection: string;
  layoutNotes: string[];
  layoutZones?: Array<{ zone: string; content: string }>;
  captionVariations?: string[];
  deliverableChecklist: string[];
  missingDetails: string[];
}

export interface MediaEntry {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
  custom: boolean;
}

export interface BootstrapPayload {
  mediaLibrary?: Record<string, MediaEntry>;
  siteConfig: SiteConfig;
  services: ServiceItem[];
  portfolioItems?: PortfolioItem[];
  documentTemplates: DocumentTemplate[];
  faqs: FaqItem[];
  testimonials: TestimonialItem[];
  adminClaimed: boolean;
  adminSetupCodeRequired: boolean;
  features?: {
    onlinePaymentsEnabled: boolean;
    liveFlightsEnabled: boolean;
    emailDeliveryEnabled: boolean;
    cloudStorageEnabled: boolean;
    liveSmsEnabled: boolean;
  };
}

// Preserved Oriental Digital Services utility types
export interface MailDomain {
  id: string;
  domain: string;
  isActive: boolean;
}

export interface MailAccount {
  id: string;
  address: string;
  password: string;
  token: string;
  domain: string;
  createdAt: string;
}

export interface MailAddress {
  address: string;
  name?: string;
}

export interface MailMessageSummary {
  id: string;
  from: MailAddress;
  to: MailAddress[];
  subject: string;
  intro: string;
  seen: boolean;
  hasAttachments: boolean;
  size: number;
  createdAt: string;
}

export interface MailMessageDetail extends MailMessageSummary {
  text?: string;
  html?: string[];
}

export interface CountryOption {
  code: 'US' | 'GB' | 'CA' | 'NL' | 'FR' | 'DE';
  name: string;
  dialCode: string;
  numbers: string[];
}

export interface SmsMessage {
  id: string;
  sender: string;
  text: string;
  time: string;
  isSample?: boolean;
}
