import { logger } from './logger.ts';
import { GoogleGenAI } from '@google/genai';
import type {
  KnowledgeEntry,
  ServiceItem,
  ServiceOrder,
  SiteConfig,
} from './store.ts';

/** Errors whose message is safe to show a customer. Anything else is logged and replaced. */
export class AiServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiServiceError';
  }
}

function getGeminiClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    logger.warn('AI request refused: GEMINI_API_KEY is not set');
    throw new AiServiceError('The AI assistant is not available right now. Please try again later.');
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

/** Override with GEMINI_MODEL when the model your account uses changes. */
function geminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-helium';
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s. Please try again.`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const COMPLIANCE_GUARDRAIL = `
STRICT COMPLIANCE RULES (NON-NEGOTIABLE):
1. NEVER help create, forge, fabricate, reproduce, or alter official passports, visas, driver's licences, government IDs, bank statements, transaction histories, proof of funds, property titles, legal certificates, customs approvals, or airline tickets/PNRs.
2. Legal and property documents may ONLY be prepared as clearly labelled DRAFTS recommending review by a qualified lawyer before signing.
3. Passport, driver's licence, banking, and customs requests may ONLY provide legitimate application checklists, verification guidance, and formal cover letters.
4. Creative head swaps are strictly for consensual creative photography and never for identity documents, impersonation, or verification bypass.
5. Flight ticket requests use an assisted booking request workflow until an authorized GDS/airline API is connected. Never invent flight numbers, PNRs, confirmation codes, or boarding passes.
6. NEVER mention, promote, or guess the meaning of unpublished internal inventory items.
`.trim();

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export async function runAssistantChat(params: {
  siteConfig: SiteConfig;
  publishedServices: ServiceItem[];
  knowledgeBase: KnowledgeEntry[];
  userOrders?: ServiceOrder[];
  message: string;
  currentPage?: string;
  history?: ChatHistoryTurn[];
}): Promise<string> {
  const ai = getGeminiClient();

  const serviceSummary = params.publishedServices
    .map(
      (s) =>
        `- ${s.title} (${s.category}) | ₦${s.priceNgn.toLocaleString()} | ${s.turnaround}: ${s.shortDescription}`
    )
    .join('\n');

  const kbSummary = params.knowledgeBase
    .map((k) => `[${k.category}] ${k.title}: ${k.content}`)
    .join('\n');

  const orderSummary =
    params.userOrders && params.userOrders.length > 0
      ? params.userOrders
          .slice(0, 10)
          .map(
            (o) =>
              `- Ref ${o.reference}: ${o.serviceTitle} | Status: ${o.status.replace(/_/g, ' ')} | Amount: ₦${o.amountNgn.toLocaleString()}`
          )
          .join('\n')
      : 'No authenticated customer orders supplied.';

  const systemInstruction = `
${params.siteConfig.aiSystemInstructions}

${COMPLIANCE_GUARDRAIL}

Company: ${params.siteConfig.companyName}
Slogan: ${params.siteConfig.slogan}
Website: ${params.siteConfig.website}
WhatsApp Support: +${params.siteConfig.whatsappNumber}
Current Page: ${params.currentPage || 'Home'}

Approved Published Services:
${serviceSummary}

Company Knowledge Base:
${kbSummary}

Authenticated Customer's Own Orders (share ONLY with this signed-in customer):
${orderSummary}

Formatting: Respond in crisp, helpful plain prose or short bullet points. Recommend exact service names when helpful. Suggest contacting WhatsApp support (+${params.siteConfig.whatsappNumber}) when a request needs human review or custom quoting. Keep responses concise and well-structured.
`.trim();

  const historyText = (params.history ?? [])
    .slice(-8)
    .map((t) => `${t.role === 'user' ? 'Customer' : 'Assistant'}: ${t.text}`)
    .join('\n');

  const prompt = historyText
    ? `Recent conversation:\n${historyText}\n\nCustomer: ${params.message}`
    : params.message;

  const interaction = await withTimeout(
    ai.interactions.create({
      model: geminiModel(),
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    }),
    25_000,
    'AI assistant'
  );

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The AI assistant returned an empty response. Please try again.');
  }
  return text;
}

export async function runDesignBrief(params: {
  serviceTitle: string;
  fields: Record<string, string>;
  refinementNote?: string;
}): Promise<{
  summary: string;
  headlineSuggestions: string[];
  colorDirection: string;
  colorPalette: Array<{ name: string; hex: string; usage: string }>;
  typographyDirection: string;
  layoutNotes: string[];
  layoutZones: Array<{ zone: string; content: string }>;
  captionVariations: string[];
  deliverableChecklist: string[];
  missingDetails: string[];
}> {
  const ai = getGeminiClient();

  const prompt = `Create a structured graphic design brief for Oriental Digital Services.
Service: ${params.serviceTitle}
Customer Inputs:
${Object.entries(params.fields)
  .map(([k, v]) => `- ${k}: ${v || '(not provided)'}`)
  .join('\n')}
${params.refinementNote ? `\nRefinement Request from Client: ${params.refinementNote}\n` : ''}
Organize this into a clean, practical production brief our designer and client can approve immediately. Include 4 curated hex colorPalette swatches, 3–4 layoutZones (e.g., Top Band, Hero Focal, Body Details, Footer CTA), and 3 crisp social/promotional captionVariations.`;

  const interaction = await withTimeout(
    ai.interactions.create({
      model: geminiModel(),
      input: prompt,
      system_instruction: `${COMPLIANCE_GUARDRAIL}\nYou are a senior creative director at Oriental Digital Services ("I DESIGN. I EDIT. I DELIVER."). Write practical, specific, client-ready graphic design briefs using crisp editorial language. Do not invent fake logos or claim legal compliance for official government IDs.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            headlineSuggestions: { type: 'array', items: { type: 'string' } },
            colorDirection: { type: 'string' },
            colorPalette: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  hex: { type: 'string' },
                  usage: { type: 'string' },
                },
                required: ['name', 'hex', 'usage'],
              },
            },
            typographyDirection: { type: 'string' },
            layoutNotes: { type: 'array', items: { type: 'string' } },
            layoutZones: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  zone: { type: 'string' },
                  content: { type: 'string' },
                },
                required: ['zone', 'content'],
              },
            },
            captionVariations: { type: 'array', items: { type: 'string' } },
            deliverableChecklist: { type: 'array', items: { type: 'string' } },
            missingDetails: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'summary',
            'headlineSuggestions',
            'colorDirection',
            'colorPalette',
            'typographyDirection',
            'layoutNotes',
            'layoutZones',
            'captionVariations',
            'deliverableChecklist',
            'missingDetails',
          ],
        },
      },
    }),
    25_000,
    'Design brief generation'
  );

  const raw = interaction.output_text?.trim() || '{}';
  return JSON.parse(raw);
}

export async function runDocumentDraft(params: {
  templateTitle: string;
  classification: 'business' | 'draft_legal' | 'draft_property' | 'assistance_checklist';
  fields: Record<string, string>;
}): Promise<{
  documentTitle: string;
  disclaimer: string;
  formattedBody: string;
  missingItems: string[];
}> {
  const ai = getGeminiClient();

  const prompt = `Prepare a structured, professionally formatted document output for Oriental Digital Services.
Template: ${params.templateTitle}
Classification: ${params.classification}
Submitted Information:
${Object.entries(params.fields)
  .map(([k, v]) => `- ${k}: ${v || '(not provided)'}`)
  .join('\n')}

Return clear headings, numbered clauses or checklist steps, and explicit placeholders like [INSERT SIGNATURE] where appropriate. Remember: never fabricate official government IDs, bank statements, transaction histories, proof of funds, property title certificates, customs approvals, or airline tickets.`;

  const interaction = await withTimeout(
    ai.interactions.create({
      model: geminiModel(),
      input: prompt,
      system_instruction: `${COMPLIANCE_GUARDRAIL}\nYou draft structured business documents, legal/property draft outlines, and legitimate application readiness checklists for Oriental Digital Services. Use clean formal English with numbered sections and blank lines between paragraphs (plain text only, no Markdown asterisks).`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            documentTitle: { type: 'string' },
            disclaimer: { type: 'string' },
            formattedBody: { type: 'string' },
            missingItems: { type: 'array', items: { type: 'string' } },
          },
          required: ['documentTitle', 'disclaimer', 'formattedBody', 'missingItems'],
        },
      },
    }),
    25_000,
    'Document draft generation'
  );

  const raw = interaction.output_text?.trim() || '{}';
  return JSON.parse(raw);
}

export async function runPhotoEditPlan(params: {
  serviceTitle: string;
  style: string;
  dimensions: string;
  instructions: string;
  consentConfirmed: boolean;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<{
  assessment: string;
  editingSteps: string[];
  exportSpec: string;
  complianceStatus: string;
}> {
  const ai = getGeminiClient();

  const textPrompt = `Prepare a professional photo editing & retouching production plan.
Service: ${params.serviceTitle}
Background / Visual Style: ${params.style}
Requested Dimensions: ${params.dimensions}
Instructions: ${params.instructions}
Consent Confirmed: ${params.consentConfirmed ? 'Yes' : 'No'}

Evaluate composition, lighting, background cleanup needs, and strict compliance requirements (natural identity preservation for ID photos; consensual creative use only for head swaps).`;

  const inputBlocks =
    params.imageBase64 && params.imageMimeType
      ? [
          {
            type: 'image' as const,
            mime_type: params.imageMimeType,
            data: params.imageBase64,
          },
          { type: 'text' as const, text: textPrompt },
        ]
      : textPrompt;

  const interaction = await withTimeout(
    ai.interactions.create({
      model: geminiModel(),
      input: inputBlocks,
      system_instruction: `${COMPLIANCE_GUARDRAIL}\nYou are a senior digital retouching director at Oriental Digital Services. Provide accurate, practical photo editing plans.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            assessment: { type: 'string' },
            editingSteps: { type: 'array', items: { type: 'string' } },
            exportSpec: { type: 'string' },
            complianceStatus: { type: 'string' },
          },
          required: ['assessment', 'editingSteps', 'exportSpec', 'complianceStatus'],
        },
      },
    }),
    35_000,
    'Photo editing plan'
  );

  const raw = interaction.output_text?.trim() || '{}';
  return JSON.parse(raw);
}
