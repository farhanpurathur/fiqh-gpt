import type { ChatMessage } from "@/components/ChatView";

/**
 * Detects when the user asks to ascend/escalate their case to a human fatwa
 * council instead of getting an answer from the library.
 */
const ESCALATE_WORDS = [
  "escalate",
  "ascend",
  "human fatwa",
  "fatwa council",
  "ask a mufti",
  "ask the mufti",
  "real mufti",
  "actual mufti",
  "human mufti",
  "human scholar",
  "real scholar",
  "qualified mufti",
  "talk to a human",
  "speak to a human",
  "human council",
  "send to a council",
  "send this to",
  "send it to",
  "forward this",
  "forward my question",
  "darul ifta",
  "dar al-ifta",
  "dar al ifta",
  "ifta council",
  "ask a scholar directly",
  "second opinion from",
  "take this to",
  "raise this to",
  "refer this",
  "refer my question",
  "refer the case",
  "official fatwa",
  "want a fatwa from",
  "need a fatwa from",
  "مفتي",
  "دار الإفتاء",
  "دار الافتاء",
  "أفتاء",
  "مجلس الإفتاء",
];

export function isFatwaEscalation(text: string): boolean {
  const lower = text.toLowerCase();
  return ESCALATE_WORDS.some((word) => lower.includes(word));
}

/**
 * Picks the case text to send to the council. When the user says something
 * like "escalate this to a fatwa council", the real case is their previous
 * question, not the escalation request itself.
 */
export function escalationCase(question: string, messages: ChatMessage[]): string {
  const vague = question.length < 160;
  if (!vague) return question;
  const previous = [...messages].reverse().find((m) => m.role === "user" && m.content.trim());
  if (!previous) return question;
  return `${previous.content}\n\nAdditional note from the user: ${question}`;
}

/**
 * True when an assistant answer points the user at a human mufti or council —
 * in that case the chat offers the built-in fatwa-council card.
 */
const REFERRAL_WORDS = [
  "fatwa council",
  "dar al-ifta",
  "darul ifta",
  "dar al ifta",
  "consult a qualified",
  "qualified local mufti",
  "qualified mufti",
  "local mufti",
  "human council",
];

export function suggestsReferral(answer: string): boolean {
  const lower = answer.toLowerCase();
  return REFERRAL_WORDS.some((word) => lower.includes(word));
}
