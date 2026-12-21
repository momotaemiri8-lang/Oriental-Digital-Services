import { ArrowUpRight, MessageCircle, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiRequest, buildWhatsAppUrl } from '../../services/apiClient';
import type { AppRoute, PublicUser, SiteConfig } from '../../types';

interface FloatingWidgetsProps {
  siteConfig: SiteConfig;
  currentRoute: AppRoute;
  user: PublicUser | null;
  openSignal?: number;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const ROUTE_LABELS: Record<AppRoute, string> = {
  home: 'Homepage',
  services: 'Services Index',
  'service-detail': 'Service Details',
  'ai-design': 'AI Design Brief Studio',
  'photo-centre': 'Photo Editing Centre',
  'document-centre': 'Document Centre',
  travel: 'Travel & Flight Desk',
  portfolio: 'Selected Work',
  pricing: 'Pricing',
  about: 'About Oriental Digital Services',
  support: 'Support & FAQ',
  tools: 'Oriental Digital Services Utility Tools',
  manual: 'User & Owner Manual',
  legal: 'Legal & Compliance',
  auth: 'Account Sign In',
  dashboard: 'Customer Dashboard',
  staff: 'Staff Operations Desk',
  admin: 'Super Admin Console',
  'not-found': 'Page Not Found',
};

function getSuggestions(route: AppRoute): string[] {
  if (route === 'travel') {
    return [
      'How does assisted flight booking work?',
      'What details do I need for a flight quote?',
    ];
  }
  if (route === 'document-centre') {
    return [
      'Are legal and property drafts legally binding?',
      'Can you help organize passport application checklists?',
    ];
  }
  if (route === 'photo-centre') {
    return [
      'What rules apply to ID photo preparation?',
      'How do creative head swap requests work?',
    ];
  }
  return [
    'Which service do I need for a corporate launch?',
    'How does document preparation and PDF export work?',
    'Can I request a trackable flight ticket?',
    'How do I pay for an order or get revisions?',
  ];
}

function renderSafeProse(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        const isBullet = /^[-*•]\s+/.test(trimmed);
        const content = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
        const segments = content.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={i} className={isBullet ? 'relative pl-3' : ''}>
            {isBullet && (
              <span aria-hidden="true" className="absolute left-0 top-0 text-[#D4AF37]">
                ·
              </span>
            )}
            {segments.map((seg, j) =>
              seg.startsWith('**') && seg.endsWith('**') ? (
                <strong key={j} className="font-semibold text-[#F5D76E]">
                  {seg.slice(2, -2)}
                </strong>
              ) : (
                <span key={j}>{seg}</span>
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

export function FloatingWidgets({
  siteConfig,
  currentRoute,
  user,
  openSignal = 0,
}: FloatingWidgetsProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const buildWelcome = (u: PublicUser | null): ChatTurn => ({
    id: 'welcome',
    role: 'assistant',
    text: `Hello${u ? ` ${u.name.split(' ')[0]}` : ''}. I am the ${siteConfig.companyName} AI studio desk. Share what you need designed, edited, or prepared and I will guide you directly.`,
  });

  const [messages, setMessages] = useState<ChatTurn[]>(() => [buildWelcome(user)]);
  const lastUserIdRef = useRef<string | null>(user?.id ?? null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Allow homepage AI Hub or other CTAs to open the chat drawer programmatically
  useEffect(() => {
    if (openSignal > 0 && siteConfig.aiAssistantEnabled) {
      setChatOpen(true);
    }
  }, [openSignal, siteConfig.aiAssistantEnabled]);

  // Clear conversation history whenever signed-in user changes or logs out
  useEffect(() => {
    const nextId = user?.id ?? null;
    if (lastUserIdRef.current !== nextId) {
      lastUserIdRef.current = nextId;
      setMessages([buildWelcome(user)]);
      setError(null);
    }
  }, [user]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, chatOpen]);

  const pageLabel = ROUTE_LABELS[currentRoute] || 'Oriental Digital Services';
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.text;
  const waHref = buildWhatsAppUrl(
    siteConfig.whatsappNumber,
    lastUserMsg
      ? `Hello ${siteConfig.companyName}, viewing "${pageLabel}". Question: ${lastUserMsg.slice(0, 180)}`
      : `Hello ${siteConfig.companyName}, I am currently viewing "${pageLabel}" and would like assistance.`
  );

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', text: trimmed };
    const nextHistory = [...messages, userTurn];
    setMessages(nextHistory);
    setInput('');
    setError(null);
    setSending(true);

    try {
      const res = await apiRequest<{ reply: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          currentPage: pageLabel,
          history: nextHistory.slice(-8).map((t) => ({ role: t.role, text: t.text })),
        }),
      });
      setMessages((prev) => [...prev, { id: `a_${Date.now()}`, role: 'assistant', text: res.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach the assistant right now.');
    } finally {
      setSending(false);
    }
  };

  const chatModeLabel =
    siteConfig.aiFeatureModes?.chat === 'manual_approval'
      ? 'AI + Manual Review'
      : 'Instant AI guidance';

  return (
    <div className="no-print fixed right-5 bottom-5 z-40 flex flex-col items-end gap-2.5">
      {chatOpen && (
        <div
          className="flex h-[510px] max-h-[75vh] w-[368px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[#121212] shadow-[0_24px_70px_rgba(0,0,0,0.75)] animate-enter"
          role="dialog"
          aria-label="Oriental Digital Services AI Assistant"
        >
          <div className="flex items-center justify-between border-b border-[#D4AF37]/25 bg-[#0A0A0A] px-5 py-4 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#181818] text-[#FACC15]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <p className="font-display text-sm font-bold text-white">Studio AI Desk</p>
                <p className="text-[11px] text-[#D4AF37]">{chatModeLabel}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setMessages([buildWelcome(user)]);
                  setError(null);
                }}
                className="flex h-7 w-7 items-center justify-center text-[#A3A3A3] transition hover:text-[#FACC15]"
                aria-label="Clear chat history"
                title="Clear chat"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="flex h-7 w-7 items-center justify-center text-[#A3A3A3] transition hover:text-white"
                aria-label="Close assistant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-[#0A0A0A] p-4">
            {messages.map((turn) => (
              <div
                key={turn.id}
                className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    turn.role === 'user'
                      ? 'rounded-br-sm bg-[#FACC15] font-medium text-[#0A0A0A] whitespace-pre-wrap'
                      : 'rounded-bl-sm border border-[#2A2A2A] bg-[#181818] text-white'
                  }`}
                >
                  {turn.role === 'assistant' ? renderSafeProse(turn.text) : turn.text}
                </div>
              </div>
            ))}

            {messages.length === 1 && (
              <div className="space-y-1.5 pt-1">
                {getSuggestions(currentRoute).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q)}
                    className="block w-full rounded-xl border border-[#2A2A2A] bg-[#121212] px-3 py-2 text-left text-[11px] font-medium text-[#D4D4D4] transition hover:border-[#D4AF37]/60 hover:text-[#F5D76E]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-xl border border-[#D4AF37]/25 bg-[#121212] px-3.5 py-2 text-xs text-[#F5D76E]">
                  Drafting response...
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-[11px] text-rose-200"
              >
                {error}
              </div>
            )}
          </div>

          <div className="border-t border-[#2A2A2A] bg-[#121212] p-3.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about services, docs, or orders..."
                className="flex-1 rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-xs text-white placeholder:text-[#737373] focus:border-[#D4AF37] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FACC15] text-[#0A0A0A] transition hover:bg-[#FDE047] disabled:opacity-35"
                aria-label="Send message"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#4ADE80] hover:underline"
            >
              Continue on WhatsApp
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2.5">
        {siteConfig.aiAssistantEnabled && (
          <button
            type="button"
            onClick={() => setChatOpen((o) => !o)}
            className="flex h-11 items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#FACC15] px-4 text-xs font-bold text-[#0A0A0A] shadow-[0_10px_30px_rgba(250,204,21,0.25)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FDE047]"
            aria-label="Open AI service assistant"
          >
            <Sparkles className="h-4 w-4" />
            <span className="hidden sm:inline">AI Assistant</span>
          </button>
        )}

        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-11 items-center gap-2 rounded-full bg-[#16A34A] px-4 text-xs font-semibold text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#15803D]"
          aria-label="Chat on WhatsApp"
        >
          <MessageCircle className="h-4 w-4" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>
      </div>
    </div>
  );
}
