"use client";

import { useMemo, useState } from "react";

interface EmojiEntry {
  emoji: string;
  keywords: string;
}

interface EmojiGroup {
  id: "freq" | "faith" | "faces";
  label: string;
  items: EmojiEntry[];
}

const RECENT_KEY = "basile_emojis_recentes";

const EMOJI_GROUPS: EmojiGroup[] = [
  {
    id: "freq",
    label: "Frequentes",
    items: [
      { emoji: "🙏", keywords: "oracao amem obrigado gratidao" },
      { emoji: "💜", keywords: "coracao roxo amor igreja" },
      { emoji: "😊", keywords: "sorriso feliz simpatico" },
      { emoji: "🙌", keywords: "maos louvor aleluia gloria" },
      { emoji: "✨", keywords: "brilho luz especial" },
      { emoji: "👏", keywords: "palmas parabens aplauso" },
      { emoji: "🔥", keywords: "fogo avivamento espirito" },
      { emoji: "❤️", keywords: "coracao vermelho amor carinho" },
    ],
  },
  {
    id: "faith",
    label: "Fé & Igreja",
    items: [
      { emoji: "⛪", keywords: "igreja templo culto" },
      { emoji: "✝️", keywords: "cruz fe jesus" },
      { emoji: "📖", keywords: "biblia palavra livro estudo" },
      { emoji: "🕊️", keywords: "pomba paz espirito santo" },
      { emoji: "🕯️", keywords: "vela oracao luz vigilia" },
      { emoji: "🎶", keywords: "musica louvor adoracao" },
      { emoji: "🤝", keywords: "aperto maos comunhao uniao" },
      { emoji: "🌿", keywords: "folha esperanca vida renovo" },
    ],
  },
  {
    id: "faces",
    label: "Expressões",
    items: [
      { emoji: "😄", keywords: "alegria sorriso contente" },
      { emoji: "🥰", keywords: "carinho coracoes amor" },
      { emoji: "😂", keywords: "risada rindo" },
      { emoji: "🤗", keywords: "abraco acolhida carinho" },
      { emoji: "😌", keywords: "paz alivio tranquilo" },
      { emoji: "🥳", keywords: "festa celebracao parabens" },
      { emoji: "👍", keywords: "joinha ok beleza sim" },
      { emoji: "😢", keywords: "triste lagrima chorando" },
    ],
  },
];

const TABS: Array<{ id: "all" | EmojiGroup["id"]; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "freq", label: "Frequentes" },
  { id: "faith", label: "Fé & Igreja" },
  { id: "faces", label: "Expressões" },
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function readRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveRecent(emoji: string): void {
  try {
    const current = readRecents().filter((e) => e !== emoji);
    localStorage.setItem(RECENT_KEY, JSON.stringify([emoji, ...current].slice(0, 8)));
  } catch {
    /* ignore */
  }
}

export default function EmojiPicker({
  onSelect,
}: {
  onSelect: (emoji: string) => void;
}) {
  const [filter, setFilter] = useState<"all" | EmojiGroup["id"]>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const visibleGroups = useMemo(() => {
    const q = normalize(query.trim());
    return EMOJI_GROUPS.filter((g) => filter === "all" || g.id === filter)
      .map((g) => ({
        ...g,
        items: q
          ? g.items.filter((item) => item.emoji.includes(q) || normalize(item.keywords).includes(q))
          : g.items,
      }))
      .filter((g) => g.items.length > 0);
  }, [filter, query]);

  const handlePick = (emoji: string) => {
    setSelected(emoji);
    saveRecent(emoji);
    onSelect(emoji);
  };

  return (
    <div
      role="dialog"
      aria-label="Seletor de emojis"
      className="ig-emoji-drawer animate-slide-up mb-2 w-full overflow-hidden rounded-[22px]"
    >
      <div className="flex flex-col gap-2.5 border-b border-[var(--ig-border)] px-3 pb-2 pt-3">
        <div className="flex h-9 items-center gap-2 rounded-full border border-[var(--ig-border)] bg-[var(--ig-pill)] px-3 focus-within:border-[var(--ig-accent)] focus-within:ring-[3px] focus-within:ring-[var(--ig-accent-soft)]">
          <svg
            className="h-[15px] w-[15px] shrink-0 text-[var(--ig-fg-subtle)]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar emoji..."
            aria-label="Buscar emoji"
            className="flex-1 bg-transparent text-[13px] text-[var(--ig-fg)] outline-none placeholder:text-[var(--ig-fg-subtle)]"
          />
        </div>

        <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto" role="tablist">
          {TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition ${
                  active
                    ? "ig-me-bg text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                    : "text-[var(--ig-fg-muted)] hover:bg-[var(--ig-accent-soft)] hover:text-[var(--ig-fg)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="scrollbar-thin max-h-[210px] space-y-3 overflow-y-auto px-3 py-2.5">
        {visibleGroups.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--ig-fg-muted)]">
            Nenhum emoji encontrado.
          </p>
        ) : (
          visibleGroups.map((group) => (
            <div key={group.id}>
              <p className="mb-1.5 pl-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ig-chip-fg)] dark:text-[var(--ig-fg-subtle)]">
                {group.label}
              </p>
              <div className="grid grid-cols-8 gap-0.5">
                {group.items.map((item) => (
                  <button
                    key={item.emoji}
                    type="button"
                    onClick={() => handlePick(item.emoji)}
                    aria-label={`Inserir ${item.emoji}`}
                    className="font-emoji flex h-9 items-center justify-center rounded-[10px] text-[21px] leading-none transition hover:scale-110 hover:bg-[var(--ig-accent-soft)] active:scale-95"
                  >
                    {item.emoji}
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center justify-between border-t border-[var(--ig-border)] bg-[var(--ig-card-subtle)] px-3.5 py-2 text-[11.5px] text-[var(--ig-fg-muted)]">
        <span className="flex items-center gap-1.5 font-medium">
          <span className="font-emoji text-[16px] leading-none">{selected ?? "🙏"}</span>
          <span>{selected ? `Inserido: ${selected}` : "Toque para inserir na mensagem"}</span>
        </span>
      </div>
    </div>
  );
}
