import type { Message } from "@/types";

export const STALE_HISTORY_MS = 6 * 60 * 60 * 1000;

export const QUICK_STARTERS = [
  "Horários dos cultos",
  "Encontrar uma célula",
  "Pedido de oração",
  "Próximos eventos",
];

interface FollowUpItem {
  label: string;
  keywords: string[];
}

const FOLLOW_UP_POOL: FollowUpItem[] = [
  {
    label: "Horários dos cultos",
    keywords: ["culto", "cultos", "horario", "domingo"],
  },
  {
    label: "Encontrar uma célula",
    keywords: ["celula", "celulas", "grupo"],
  },
  {
    label: "Pedido de oração",
    keywords: ["oracao", "orar", "intercessao"],
  },
  {
    label: "Próximos eventos",
    keywords: ["evento", "eventos", "agenda", "conferencia"],
  },
  {
    label: "Próximos cursos",
    keywords: ["curso", "cursos", "turma", "escola", "batismo"],
  },
  {
    label: "Endereço da igreja",
    keywords: ["endereco", "localizacao", "onde fica", "cep"],
  },
  {
    label: "Falar com a igreja",
    keywords: ["atendente", "equipe", "secretaria", "falar com"],
  },
];

const POLITE_CLOSING_RE =
  /(posso ajudar|posso te ajudar|algo mais|mais alguma coisa|em que posso|como posso ajudar)/i;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function stripTrailingDecoration(value: string): string {
  return value
    .replace(/[\s*_~"'`]+$/g, "")
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D\s]+$/gu, "")
    .trim();
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(items: T[], seedInput: string): T[] {
  const arr = [...items];
  let state = hashSeed(seedInput) || 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function shouldShowFollowUps(message: Message, isBasileTyping: boolean): boolean {
  if (isBasileTyping) return false;
  if (message.sender !== "basile") return false;
  if (message.provisional) return false;
  if ((message.options?.length ?? 0) > 0) return false;

  if ((message.cards?.length ?? 0) > 0) {
    return true;
  }

  const trimmed = stripTrailingDecoration(message.content ?? "");
  if (!trimmed) {
    return Boolean(message.attachment);
  }

  if (trimmed.endsWith("?")) {
    const tail = normalizeText(trimmed.slice(-120));
    return POLITE_CLOSING_RE.test(tail);
  }

  return true;
}

export function pickFollowUpSuggestions(
  message: Message,
  prevUserMessage?: Message | null,
  count = 3
): string[] {
  const context = normalizeText(`${message.content ?? ""} ${prevUserMessage?.content ?? ""}`);
  const fresh = FOLLOW_UP_POOL.filter(
    (item) => !item.keywords.some((kw) => context.includes(kw))
  );
  const pool = fresh.length >= count ? fresh : FOLLOW_UP_POOL;
  const orderedFresh = seededShuffle(fresh, `${message.id}:fresh`);

  if (pool === fresh) {
    return orderedFresh.slice(0, count).map((item) => item.label);
  }

  const used = new Set(orderedFresh.map((item) => item.label));
  const fallback = seededShuffle(
    FOLLOW_UP_POOL.filter((item) => !used.has(item.label)),
    `${message.id}:rest`
  );
  return [...orderedFresh, ...fallback].slice(0, count).map((item) => item.label);
}
