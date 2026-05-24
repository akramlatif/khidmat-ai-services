import { useState, useCallback, useEffect } from 'react';
import { ChatMessage, ParsedIntent, BookingReceipt, Provider } from '../types';
import { faham_parse, faham_meta, FahamOutput } from '../data/systemPrompt';
import { getProvidersByCategory, providers } from '../data/providers';
import { bharosa_rank, bharosa_formatReport, BharosaReport } from '../agents/bharosa';
import { molbhaav_negotiate, molbhaav_formatLog, NegotiationResult } from '../agents/molbhaav';
import { AgentId } from '../constants/Colors';

type ParsedRequest = FahamOutput & { rawInput: string; language: string };

export type AgentStep = {
  agent: string;
  icon: string;
  status: 'running' | 'complete' | 'error';
  lines: string[];
};

// Extended message types for rich UI cards
export type RichChatMessage = ChatMessage & {
  agentId?: AgentId;
  providers?: Provider[];
  negotiation?: {
    providerQuote: number;
    counterOffer: number;
    finalPrice: number;
    saved: number;
    rounds: Array<{ actor: 'agent' | 'provider'; amount: number; note: string }>;
  };
};

const INITIAL_MESSAGES: RichChatMessage[] = [
  {
    id: 'msg-sys-0',
    type: 'system',
    text: 'Today, 10:42 AM',
    timestamp: '',
  },
  {
    id: 'msg-0',
    type: 'agent',
    text: 'Assalam o Alaikum! 👋 Mujhe batayein — aapko kaunsi service chahiye?',
    timestamp: '10:42',
  },
];

// Global Shared State Singleton
let globalMessages: RichChatMessage[] = [...INITIAL_MESSAGES];
let globalIsAgentTyping = false;
let globalActiveAgentId: AgentId | null = null;
let globalActiveAgentLogs: string[] = [];
let globalAgentSteps: AgentStep[] = [];
let globalLastParsedRequest: ParsedRequest | null = null;
let globalSelectedProvider: Provider | null = null;
let globalDiscoveredProviders: Provider[] = [];
let globalNegotiationResult: { originalPrice: number; finalPrice: number; saved: number } | null = null;

const globalListeners = new Set<() => void>();

function notifyGlobalListeners() {
  globalListeners.forEach(listener => listener());
}

export function useChatMessages() {
  const [, forceUpdate] = useState({});

  useEffect(() => {
    const listener = () => forceUpdate({});
    globalListeners.add(listener);
    return () => {
      globalListeners.delete(listener);
    };
  }, []);

  const messages = globalMessages;
  const isAgentTyping = globalIsAgentTyping;
  const activeAgentId = globalActiveAgentId;
  const activeAgentLogs = globalActiveAgentLogs;
  const agentSteps = globalAgentSteps;
  const lastParsedRequest = globalLastParsedRequest;
  const selectedProvider = globalSelectedProvider;
  const discoveredProviders = globalDiscoveredProviders;
  const negotiationResult = globalNegotiationResult;

  const setMessages = useCallback((newVal: RichChatMessage[] | ((prev: RichChatMessage[]) => RichChatMessage[])) => {
    globalMessages = typeof newVal === 'function' ? newVal(globalMessages) : newVal;
    notifyGlobalListeners();
  }, []);

  const setIsAgentTyping = useCallback((newVal: boolean | ((prev: boolean) => boolean)) => {
    globalIsAgentTyping = typeof newVal === 'function' ? newVal(globalIsAgentTyping) : newVal;
    notifyGlobalListeners();
  }, []);

  const setActiveAgentId = useCallback((newVal: AgentId | null | ((prev: AgentId | null) => AgentId | null)) => {
    globalActiveAgentId = typeof newVal === 'function' ? newVal(globalActiveAgentId) : newVal;
    notifyGlobalListeners();
  }, []);

  const setActiveAgentLogs = useCallback((newVal: string[] | ((prev: string[]) => string[])) => {
    globalActiveAgentLogs = typeof newVal === 'function' ? newVal(globalActiveAgentLogs) : newVal;
    notifyGlobalListeners();
  }, []);

  const setAgentSteps = useCallback((newVal: AgentStep[] | ((prev: AgentStep[]) => AgentStep[])) => {
    globalAgentSteps = typeof newVal === 'function' ? newVal(globalAgentSteps) : newVal;
    notifyGlobalListeners();
  }, []);

  const setLastParsedRequest = useCallback((newVal: ParsedRequest | null | ((prev: ParsedRequest | null) => ParsedRequest | null)) => {
    globalLastParsedRequest = typeof newVal === 'function' ? newVal(globalLastParsedRequest) : newVal;
    notifyGlobalListeners();
  }, []);

  const setSelectedProvider = useCallback((newVal: Provider | null | ((prev: Provider | null) => Provider | null)) => {
    globalSelectedProvider = typeof newVal === 'function' ? newVal(globalSelectedProvider) : newVal;
    notifyGlobalListeners();
  }, []);

  const setDiscoveredProviders = useCallback((newVal: Provider[] | ((prev: Provider[]) => Provider[])) => {
    globalDiscoveredProviders = typeof newVal === 'function' ? newVal(globalDiscoveredProviders) : newVal;
    notifyGlobalListeners();
  }, []);

  const setNegotiationResult = useCallback((newVal: typeof globalNegotiationResult | ((prev: typeof globalNegotiationResult) => typeof globalNegotiationResult)) => {
    globalNegotiationResult = typeof newVal === 'function' ? newVal(globalNegotiationResult) : newVal;
    notifyGlobalListeners();
  }, []);

  const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

  const addMessage = useCallback((msg: Omit<RichChatMessage, 'id'>) => {
    const newMsg = { ...msg, id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };
    setMessages(prev => [...prev, newMsg as RichChatMessage]);
  }, []);

  const addUserMessage = useCallback((text: string) => {
    addMessage({ type: 'user', text, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
  }, [addMessage]);

  const addAgentMessage = useCallback((text: string, agentId?: AgentId) => {
    addMessage({ type: 'agent', text, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), agentId });
  }, [addMessage]);

  const addIntentCard = useCallback((intent: ParsedIntent) => {
    addMessage({ type: 'intent-card', intent, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), agentId: 'FAHAM' });
  }, [addMessage]);

  const addReceipt = useCallback((receipt: BookingReceipt) => {
    addMessage({ type: 'receipt', receipt, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), agentId: 'BOOK' });
  }, [addMessage]);

  // Show an agent overlay, wait, then hide it
  const runAgentPhase = useCallback(async (
    agentId: AgentId,
    logs: string[],
    durationMs: number,
  ) => {
    setActiveAgentId(agentId);
    setActiveAgentLogs(logs);
    setIsAgentTyping(true);
    await delay(durationMs);
    setIsAgentTyping(false);
    setActiveAgentId(null);
    setActiveAgentLogs([]);
    await delay(300); // brief pause after overlay closes
  }, []);

  // ── Step 1: FAHAM ──
  const orchestrate = useCallback(async (userInput: string) => {
    addUserMessage(userInput);

    await runAgentPhase('FAHAM', [
      '> Parsing natural language input...',
      '> Detecting service type...',
      '> Extracting location & time...',
      '> Estimating market budget...',
    ], 2800);

    const intent = faham_parse(userInput);
    const meta = faham_meta(userInput);
    const parsed: ParsedRequest = { ...intent, rawInput: userInput, language: meta.language };
    setLastParsedRequest(parsed);

    const intentData: ParsedIntent = {
      serviceType: intent.service_type as any,
      location: intent.location,
      time: intent.time,
      urgency: intent.urgency,
      budget: intent.budget || 0,
    };
    addIntentCard(intentData);
    return parsed;
  }, [addUserMessage, addIntentCard, runAgentPhase]);

  // ── Steps 2+3: DHOOND + BHAROSA ──
  const runDiscoveryAndTrust = useCallback(async (parsed: ParsedRequest) => {
    // DHOOND
    await runAgentPhase('DHOOND', [
      `> Scanning 5km radius for ${parsed.service_type}...`,
      `> Filtering by availability & location...`,
      `> Checking response times & ratings...`,
      `> Building candidate shortlist...`,
    ], 3000);

    const serviceKey = parsed.service_type.toLowerCase().split(' ')[0];
    let matched = providers.filter(p =>
      p.category.toLowerCase().includes(serviceKey) ||
      p.category.toLowerCase().includes(parsed.service_type.toLowerCase())
    );
    if (matched.length === 0) matched = providers.slice(0, 4);
    const topProviders = matched.slice(0, 4);
    setDiscoveredProviders(topProviders);

    addAgentMessage(
      `🔎 **DHOOND** found ${topProviders.length} technicians in ${parsed.location}`,
      'DHOOND',
    );
    await delay(400);

    // BHAROSA
    await runAgentPhase('BHAROSA', [
      '> Calculating BHAROSA trust scores...',
      '> Cross-referencing review data...',
      '> Verifying credentials & badges...',
      '> Ranking by trust + proximity...',
    ], 2800);

    const reports = bharosa_rank(topProviders);
    const best = reports[0];
    setSelectedProvider(best.provider);

    // Inject a provider-cards message type
    addMessage({
      type: 'agent',
      text: `✅ **BHAROSA** ranked ${topProviders.length} providers. Top pick: **${best.provider.name}** (Score: ${best.provider.trustScore}/100)`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      agentId: 'BHAROSA',
      providers: topProviders,
    });

    return { topProviders, top: best.provider, reports };
  }, [addMessage, addAgentMessage, runAgentPhase]);

  // ── Step 4: MOL-BHAAV ──
  const runNegotiation = useCallback(async (parsed: ParsedRequest, provider: Provider) => {
    await runAgentPhase('MOL-BHAAV', [
      `> Market rate: Rs. ${provider.priceMin.toLocaleString()} – ${provider.priceMax.toLocaleString()}`,
      `> Provider quote incoming...`,
      `> Calculating counter-offer...`,
      `> Finalizing best deal...`,
    ], 3500);

    const result = molbhaav_negotiate(provider, parsed.service_type, parsed.budget);
    setNegotiationResult({ originalPrice: result.providerQuote, finalPrice: result.finalPrice, saved: result.savings });

    // Inject negotiation message with rich data
    addMessage({
      type: 'agent',
      text: `💜 **MOL-BHAAV** negotiated Rs. ${result.savings.toLocaleString()} in savings!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      agentId: 'MOL-BHAAV',
      negotiation: {
        providerQuote: result.providerQuote,
        counterOffer: result.rounds.find(r => r.actor === 'agent')?.amount || result.finalPrice,
        finalPrice: result.finalPrice,
        saved: result.savings,
        rounds: result.rounds.map(r => ({ actor: r.actor, amount: r.amount, note: r.note ?? '' })),
      },
    });

    return {
      providerQuote: result.providerQuote,
      counterOffer: result.rounds.find(r => r.actor === 'agent')?.amount || result.finalPrice,
      finalPrice: result.finalPrice,
      saved: result.savings,
    };
  }, [addMessage, runAgentPhase]);

  // ── Step 5: BOOK ──
  const runBooking = useCallback(async (parsed: ParsedRequest, provider: Provider, pricing: { finalPrice: number; providerQuote: number; saved: number }) => {
    await runAgentPhase('BOOK', [
      '> Securing preferred time slot...',
      '> Sending confirmation to provider...',
      '> Generating transaction ID...',
      '> Creating digital receipt...',
    ], 2500);

    const bookingId = `KHD-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9999)).padStart(4, '0')}`;
    const dateStr = parsed.time.includes('Tomorrow') || parsed.time.includes('Kal')
      ? 'Kal, ' + new Date(Date.now() + 86400000).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })
      : '15 May 2026';
    const timeSlot = provider.availableSlots[0] || '10:00';

    const receipt: BookingReceipt = {
      bookingId,
      service: parsed.service_type as any,
      provider,
      location: parsed.location,
      date: dateStr,
      time: `${timeSlot} - ${parseInt(timeSlot) + 2}:00`,
      originalPrice: pricing.providerQuote,
      finalPrice: pricing.finalPrice,
      savedAmount: pricing.saved,
    };
    addReceipt(receipt);
    return { bookingId, receipt };
  }, [addReceipt, runAgentPhase]);

  // ── Step 6: YAAD-DAHANI ──
  const runFollowUp = useCallback(async (bookingId: string) => {
    await runAgentPhase('YAAD-DAHANI', [
      '> Scheduling pre-arrival reminder...',
      '> Setting up completion check...',
      '> Activating dispute monitoring...',
      '> Feedback request queued...',
    ], 2000);

    addAgentMessage(
      `📱 Reminders set! Main aapke booking **${bookingId}** ki nigrani karoonga. Koi masla ho toh batayein! 🤝`,
      'YAAD-DAHANI',
    );
  }, [addAgentMessage, runAgentPhase]);

  // Pipeline Step 1: Confirmation -> Discovery & Trust (BHAROSA stops here)
  const confirmAndExecute = useCallback(async () => {
    if (!lastParsedRequest) return;
    await runDiscoveryAndTrust(lastParsedRequest);
  }, [lastParsedRequest, runDiscoveryAndTrust]);

  // Pipeline Step 2: User chooses provider -> Negotiation (MOL-BHAAV stops here)
  const startNegotiationWithProvider = useCallback(async (provider: Provider) => {
    if (!lastParsedRequest) return;
    setSelectedProvider(provider);
    await runNegotiation(lastParsedRequest, provider);
  }, [lastParsedRequest, runNegotiation, setSelectedProvider]);

  // Pipeline Step 3: User accepts deal -> Booking & Follow-up
  const acceptDealAndBook = useCallback(async () => {
    if (!lastParsedRequest || !selectedProvider || !negotiationResult) return;
    const { bookingId } = await runBooking(lastParsedRequest, selectedProvider, {
      providerQuote: negotiationResult.originalPrice,
      finalPrice: negotiationResult.finalPrice,
      saved: negotiationResult.saved
    });
    await runFollowUp(bookingId);
  }, [lastParsedRequest, selectedProvider, negotiationResult, runBooking, runFollowUp]);

  // Restart from DHOOND with same parsed request
  const restartFromDhoond = useCallback(async () => {
    if (!lastParsedRequest) return;
    setSelectedProvider(null);
    setNegotiationResult(null);
    addAgentMessage('Koi baat nahi! Phir se dhundta hoon... 🔍');
    await delay(500);
    await runDiscoveryAndTrust(lastParsedRequest);
  }, [lastParsedRequest, runDiscoveryAndTrust, addAgentMessage]);

  return {
    messages,
    isAgentTyping,
    activeAgentId,
    activeAgentLogs,
    agentSteps,
    lastParsedRequest,
    selectedProvider,
    discoveredProviders,
    negotiationResult,
    orchestrate,
    confirmAndExecute,
    startNegotiationWithProvider,
    acceptDealAndBook,
    restartFromDhoond,
    addUserMessage,
    addAgentMessage,
    addIntentCard,
    addReceipt,
    setSelectedProvider,
    setLastParsedRequest,
  };
}
