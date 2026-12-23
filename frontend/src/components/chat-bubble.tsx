"use client";

import { useEffect, useRef, useState } from "react";
import ActionCard from "@/components/action-card";
import AudioPlayer from "@/components/audio-player";
import RichText from "@/components/rich-text";
import type { Anexo, Message, Opcao } from "@/types";

const QUICK_REACTIONS = ["🙏", "❤️", "👍", "😊", "🎉", "🔥"];

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AttachmentView({
  anexo,
  isUser,
  onOpenImage,
}: {
  anexo: Anexo;
  isUser: boolean;
  onOpenImage?: (url: string, nome?: string | null) => void;
}) {
  if (anexo.tipo === "imagem") {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenImage?.(anexo.url, anexo.nome);
        }}
        className="block w-full overflow-hidden rounded-[16px] text-left focus:outline-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={anexo.url}
          alt={anexo.nome || "Imagem"}
          className="max-h-72 w-full rounded-[16px] object-cover transition hover:opacity-95"
        />
      </button>
    );
  }
  if (anexo.tipo === "audio") {
    return <AudioPlayer src={anexo.url} isUser={isUser} />;
  }
  if (anexo.tipo === "video") {
    return (
      <video
        controls
        playsInline
        src={anexo.url}
        onClick={(e) => e.stopPropagation()}
        className="max-h-72 w-full rounded-[16px]"
      />
    );
  }
  return (
    <a
      href={anexo.url}
      download={anexo.nome || "documento"}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
        isUser
          ? "bg-white/15 text-white hover:bg-white/25"
          : "bg-black/5 text-[var(--ig-fg)] hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15"
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
      </svg>
      <span className="truncate">{anexo.nome || "Abrir documento"}</span>
    </a>
  );
}

function getBubbleRadius(isUser: boolean, isFirst: boolean, isLast: boolean): string {
  if (isFirst && isLast) return "rounded-[22px]";
  if (isUser) {
    if (isFirst) return "rounded-[22px] rounded-br-[6px]";
    if (isLast) return "rounded-[22px] rounded-tr-[6px]";
    return "rounded-[22px] rounded-tr-[6px] rounded-br-[6px]";
  }
  if (isFirst) return "rounded-[22px] rounded-bl-[6px]";
  if (isLast) return "rounded-[22px] rounded-tl-[6px]";
  return "rounded-[22px] rounded-tl-[6px] rounded-bl-[6px]";
}

export default function ChatBubble({
  message,
  isFirstInGroup = true,
  isLastInGroup = true,
  onChoose,
  onOpenImage,
  onReact,
  followUpSuggestions,
  onSelectSuggestion,
}: {
  message: Message;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  churchName?: string | null;
  churchPhoto?: string | null;
  onChoose?: (opcao: Opcao) => void;
  onOpenImage?: (url: string, nome?: string | null) => void;
  onReact?: (message: Message, emoji: string) => void;
  followUpSuggestions?: string[];
  onSelectSuggestion?: (texto: string) => void;
}) {
  const [showMeta, setShowMeta] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (pickerWrapRef.current && !pickerWrapRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [pickerOpen]);

  const isUser = message.sender === "user";
  const hasAttachment = Boolean(message.attachment);
  const hasText = Boolean(message.content?.trim());
  const isImageOnly = message.attachment?.tipo === "imagem" && !hasText;
  const radiusClass = getBubbleRadius(isUser, isFirstInGroup, isLastInGroup);
  // balão do usuário usa o gradiente roxo HelpDesk (texto branco); assistente usa vidro claro/escuro
  const onDarkBubble = isUser;
  const cards = message.cards ?? [];
  const showTimeInside = !message.pending && !message.failed && !isImageOnly;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!hasText) return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard indisponível */
    }
  };

  const options = message.options ?? [];
  const useQuickPills =
    options.length > 0 &&
    options.length <= 3 &&
    options.every((o) => !o.secao && o.titulo.length <= 28);

  const canReact = Boolean(message.serverId && !message.provisional && onReact);
  const reactionEntries: Array<{ emoji: string; count: number; mine: boolean }> = [];
  const userEmoji = message.reactions?.pessoa;
  const botEmoji = message.reactions?.igreja;
  if (userEmoji) reactionEntries.push({ emoji: userEmoji, count: 1, mine: true });
  if (botEmoji) {
    const existing = reactionEntries.find((r) => r.emoji === botEmoji);
    if (existing) {
      existing.count += 1;
    } else {
      reactionEntries.push({ emoji: botEmoji, count: 1, mine: false });
    }
  }
  const hasReactions = reactionEntries.length > 0;

  return (
    <div
      className={`group flex w-full items-end gap-2 ${
        isUser ? "justify-end" : "justify-start"
      } ${isFirstInGroup ? "mt-3" : "mt-0.5"} ${hasReactions ? "mb-1" : ""}`}
    >
      <div className={`flex max-w-[80%] flex-col sm:max-w-[74%] ${isUser ? "items-end" : "items-start"}`}>
        <div className={`relative flex items-center gap-1.5 ${isUser ? "flex-row" : "flex-row-reverse"}`}>
          <div
            ref={pickerWrapRef}
            className={`relative flex shrink-0 items-center gap-1 ${isUser ? "flex-row" : "flex-row-reverse"}`}
          >
            {canReact && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPickerOpen((v) => !v);
                }}
                aria-label="Reagir com emoji"
                title="Reagir"
                className={`ig-glass-chip flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--ig-fg-muted)] transition hover:text-[var(--ig-accent)] ${
                  showMeta || pickerOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                }`}
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M8.5 14s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8" />
                  <line x1="9" x2="9.01" y1="10" y2="10" />
                  <line x1="15" x2="15.01" y1="10" y2="10" />
                </svg>
              </button>
            )}

            {hasText && !message.provisional && (
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copiar mensagem"
                title="Copiar texto"
                className={`ig-glass-chip flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--ig-fg-muted)] transition hover:text-[var(--ig-fg)] ${
                  showMeta || copied ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                }`}
              >
                {copied ? (
                  <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5 text-emerald-500" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                )}
              </button>
            )}

            {pickerOpen && canReact && (
              <div
                role="menu"
                aria-label="Reações rápidas"
                onClick={(e) => e.stopPropagation()}
                className={`ig-card animate-slide-up absolute bottom-9 z-30 flex items-center gap-0.5 rounded-full px-1.5 py-1 ${
                  isUser ? "right-0" : "left-0"
                }`}
              >
                {QUICK_REACTIONS.map((emoji) => {
                  const active = userEmoji === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPickerOpen(false);
                        setShowMeta(false);
                        onReact?.(message, emoji);
                      }}
                      aria-label={`Reagir com ${emoji}`}
                      className={`font-emoji flex h-8 w-8 items-center justify-center rounded-full text-[18px] leading-none transition hover:scale-125 hover:bg-[var(--ig-accent-soft)] active:scale-95 ${
                        active ? "bg-[var(--ig-accent-soft)] ring-1 ring-[var(--ig-accent)]" : ""
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div
            onClick={() => setShowMeta((v) => !v)}
            className={`animate-msg-in cursor-pointer text-[14.5px] leading-[1.45] transition ${radiusClass} ${
              isUser ? "ig-bubble-me" : "ig-bubble-them"
            } ${isImageOnly ? "p-1.5" : "px-3.5 py-2.5"}`}
          >
            {hasAttachment && message.attachment && (
              <div className={hasText ? "mb-2" : ""}>
                <AttachmentView
                  anexo={message.attachment}
                  isUser={onDarkBubble}
                  onOpenImage={onOpenImage}
                />
              </div>
            )}

            {hasText && (
              <RichText
                text={message.content}
                isUser={onDarkBubble}
                className={
                  message.attachment?.tipo === "audio"
                    ? "border-t border-[var(--ig-border)] pt-1.5 text-xs italic opacity-85"
                    : message.provisional
                      ? "italic opacity-70"
                      : ""
                }
              />
            )}

            {showTimeInside && (
              <span
                className={`-mb-0.5 mt-1 flex items-center justify-end gap-1 text-[10.5px] leading-none ${
                  isUser ? "text-white/92" : "text-[var(--ig-fg-subtle)]"
                }`}
              >
                {formatTime(message.timestamp)}
                {isUser && (
                  <svg viewBox="0 0 24 24" fill="none" className="h-3 w-3" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                )}
              </span>
            )}
          </div>
        </div>

        {hasReactions && (
          <div className={`relative z-10 -mt-2 flex items-center gap-1 px-2 ${isUser ? "justify-end" : "justify-start"}`}>
            {reactionEntries.map((item) => (
              <button
                key={item.emoji}
                type="button"
                disabled={!canReact}
                onClick={(e) => {
                  e.stopPropagation();
                  onReact?.(message, item.emoji);
                }}
                title={item.mine ? "Toque para remover sua reação" : "Reação da assistente"}
                className={`ig-glass-chip inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] leading-none transition active:scale-95 disabled:cursor-default ${
                  item.mine ? "border-[var(--ig-accent)] ring-1 ring-[var(--ig-accent)]/40" : ""
                }`}
              >
                <span className="font-emoji">{item.emoji}</span>
                {item.count > 1 && (
                  <span className="text-[10.5px] font-semibold text-[var(--ig-fg)]">{item.count}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {cards.map((c, i) => (
          <ActionCard key={`${c.tipo}-${i}`} cartao={c} />
        ))}

        {options.length > 0 && (
          <div className={`mt-2 w-full ${useQuickPills ? "flex flex-wrap gap-1.5" : "flex flex-col gap-1.5"}`}>
            {useQuickPills
              ? options.map((o, i) => (
                  <button
                    key={`${o.id ?? o.titulo}-${i}`}
                    type="button"
                    disabled={!onChoose}
                    onClick={() => onChoose?.(o)}
                    className="ig-glass-chip rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--ig-fg)] transition hover:border-[var(--ig-accent)] hover:bg-[var(--ig-accent-soft)] active:scale-95 disabled:cursor-default disabled:opacity-45"
                  >
                    {o.titulo}
                  </button>
                ))
              : options.map((o, i) => (
                  <div key={`${o.id ?? o.titulo}-${i}`}>
                    {o.secao && (i === 0 || options[i - 1]?.secao !== o.secao) && (
                      <p className="mb-1 mt-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--ig-fg-subtle)]">
                        {o.secao}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={!onChoose}
                      onClick={() => onChoose?.(o)}
                      className="ig-glass-chip flex w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left text-sm font-medium text-[var(--ig-fg)] transition hover:border-[var(--ig-accent)] hover:bg-[var(--ig-accent-soft)] active:scale-[0.99] disabled:cursor-default disabled:opacity-45"
                    >
                      <span>{o.titulo}</span>
                      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0 text-[var(--ig-fg-subtle)]" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </button>
                  </div>
                ))}
          </div>
        )}

        {options.length === 0 && followUpSuggestions && followUpSuggestions.length > 0 && (
          <div className="scrollbar-none mt-2 flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
            {followUpSuggestions.map((label) => (
              <button
                key={label}
                type="button"
                disabled={!onSelectSuggestion}
                onClick={() => onSelectSuggestion?.(label)}
                className="ig-glass-chip shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--ig-fg)] transition hover:border-[var(--ig-accent)] hover:bg-[var(--ig-accent-soft)] active:scale-95 disabled:cursor-default disabled:opacity-45"
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {(message.pending || message.failed || copied || (isImageOnly && (isLastInGroup || showMeta))) && (
          <div className="mt-1 flex items-center gap-1.5 px-1 text-[10.5px] text-[var(--ig-fg-subtle)]">
            {message.failed ? (
              <span className="text-red-500">Não enviada</span>
            ) : message.pending ? (
              <span>Enviando…</span>
            ) : isImageOnly ? (
              <>
                <span>{formatTime(message.timestamp)}</span>
                {isUser && (
                  <svg viewBox="0 0 24 24" fill="none" className="h-3 w-3 text-[var(--ig-accent)]" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                )}
              </>
            ) : null}
            {copied && <span className="font-medium text-emerald-500">Copiado</span>}
          </div>
        )}
      </div>
    </div>
  );
}
