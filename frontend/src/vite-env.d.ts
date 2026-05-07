/// <reference types="vite/client" />

type ForgerAgent = {
  id: string;
  title: string;
  description?: string;
};

type ForgerConversationMessage = {
  messageId: string;
  role: "user" | "assistant";
  text: string;
  runId?: string;
  createdAt: string;
};

type ForgerConversation = {
  conversationId: string;
  appId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ForgerConversationMessage[];
  activeRun?: {
    runId: string;
    status: "queued" | "running" | "completed" | "failed" | "canceled";
    createdAt: string;
    updatedAt: string;
    error?: string;
    progressLog?: string[];
  };
};

interface Window {
  forgerApp?: {
    getContext?: () => Promise<{ locale?: string; agents?: ForgerAgent[] }>;
    createCodexConversation?: (input?: {
      title?: string;
      agentId?: string;
      metadata?: Record<string, string | number | boolean | null>;
    }) => Promise<ForgerConversation>;
    getCodexConversation?: (conversationId: string) => Promise<ForgerConversation | null>;
    sendCodexConversationMessage?: (input: {
      conversationId: string;
      message: string;
      context?: string;
    }) => Promise<ForgerConversation>;
    onCodexConversationEvent?: (listener: (event: { conversation: ForgerConversation }) => void) => () => void;
  };
}
