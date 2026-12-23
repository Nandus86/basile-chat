"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useChat } from "@/contexts/chat-context";
import { useTheme } from "@/contexts/theme-context";
import ChatBubble from "@/components/chat-bubble";
import ChurchAvatar from "@/components/church-avatar";
import { InstallSheet, useInstallPrompt } from "@/components/install-prompt";
import MediaLightbox from "@/components/media-lightbox";
import MessageInput from "@/components/message-input";
import {
  getNotificationsEnabled,
  notificationsSupported,
  requestNotificationPermission,
  setNotificationsEnabled,
} from "@/lib/notifications";
import {
  QUICK_STARTERS,
  STALE_HISTORY_MS,
  pickFollowUpSuggestions,
  shouldShowFollowUps,
} from "@/lib/suggestions";

const GROUP_GAP_MS = 5 * 60 * 1000;

function isSameDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

function formatDayLabel(ts: number): string {
  const date = new Date(ts);
  const now = new Date();
  if (isSameDay(ts, now.getTime())) return "Hoje";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(ts, yesterday.getTime())) return "Ontem";

  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

function TypingIndicator() {
  return (
    <div className="mt-3 flex items-end gap-2">
      <div className="ig-bubble-them flex items-center gap-1 rounded-[22px] rounded-bl-[6px] px-4 py-3">
        <span className="typing-dot h-2 w-2 rounded-full bg-[var(--ig-fg-muted)]" />
        <span className="typing-dot h-2 w-2 rounded-full bg-[var(--ig-fg-muted)] [animation-delay:0.2s]" />
        <span className="typing-dot h-2 w-2 rounded-full bg-[var(--ig-fg-muted)] [animation-delay:0.4s]" />
      </div>
    </div>
  );
}

export default function ChatWindow() {
  const {
    conta,
    messages,
    isBasileTyping,
    isConnected,
    hasMore,
    historyLoaded,
    loadingOlder,
    mediaUploading,
    sendMessage,
    sendMedia,
    reactToMessage,
    loadOlder,
    logout,
    outras,
    trocarIgreja,
  } = useChat();
  const { theme, toggleTheme } = useTheme();
  const install = useInstallPrompt();

  const scrollRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const prevDisplayedCountRef = useRef(0);
  const pendingScrollRestoreRef = useRef<{ height: number; top: number } | null>(null);
  const evaluatedContaRef = useRef<number | null>(null);
  const visiveisRef = useRef<typeof messages>([]);
  const isBasileTypingRef = useRef(isBasileTyping);

  const [menuAberto, setMenuAberto] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; nome?: string | null } | null>(null);
  const [scrolledUpAtCount, setScrolledUpAtCount] = useState<number | null>(null);
  const [notifEnabled, setNotifEnabled] = useState(() => getNotificationsEnabled());
  const [notifDenied, setNotifDenied] = useState(false);
  const [historyHiddenBeforeTs, setHistoryHiddenBeforeTs] = useState<number | null>(null);

  // a mensagem provisória ("só um instante…") some quando chega a resposta de verdade
  const visiveis = messages.filter(
    (m, i) => !m.provisional || !messages.slice(i + 1).some((n) => n.sender === "basile")
  );
  const displayed =
    historyHiddenBeforeTs === null
      ? visiveis
      : visiveis.filter((m) => m.timestamp >= historyHiddenBeforeTs);
  const hasHiddenHistory =
    historyHiddenBeforeTs !== null &&
    (visiveis.some((m) => m.timestamp < historyHiddenBeforeTs) || hasMore);

  useEffect(() => {
    visiveisRef.current = visiveis;
    isBasileTypingRef.current = isBasileTyping;
  }, [visiveis, isBasileTyping]);

  useEffect(() => {
    if (!conta?.id) {
      evaluatedContaRef.current = null;
      return;
    }
    if (!historyLoaded) return;
    if (evaluatedContaRef.current === conta.id) return;
    evaluatedContaRef.current = conta.id;
    const list = visiveisRef.current;
    const last = list[list.length - 1];
    const nextHidden =
      last && Date.now() - last.timestamp >= STALE_HISTORY_MS ? last.timestamp + 1 : null;
    queueMicrotask(() => {
      setHistoryHiddenBeforeTs(nextHidden);
      setScrolledUpAtCount(null);
    });
  }, [conta?.id, historyLoaded]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      if (isBasileTypingRef.current) return;
      const list = visiveisRef.current;
      const last = list[list.length - 1];
      if (last && Date.now() - last.timestamp >= STALE_HISTORY_MS) {
        setHistoryHiddenBeforeTs(last.timestamp + 1);
        setScrolledUpAtCount(null);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const unreadCount =
    scrolledUpAtCount === null ? 0 : Math.max(0, displayed.length - scrolledUpAtCount);

  useEffect(() => {
    if (!menuAberto) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuAberto(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuAberto(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [menuAberto]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    if (pendingScrollRestoreRef.current) {
      const { height, top } = pendingScrollRestoreRef.current;
      pendingScrollRestoreRef.current = null;
      el.scrollTop = el.scrollHeight - height + top;
      prevDisplayedCountRef.current = displayed.length;
      return;
    }

    const lastMsg = displayed[displayed.length - 1];
    const countGrew = displayed.length > prevDisplayedCountRef.current;
    prevDisplayedCountRef.current = displayed.length;

    if (isNearBottomRef.current || (countGrew && lastMsg?.sender === "user")) {
      el.scrollTop = el.scrollHeight;
    }
  }, [displayed, isBasileTyping]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distance < 140;
    if (distance > 240) {
      setScrolledUpAtCount((prev) => (prev === null ? displayed.length : prev));
    } else if (distance < 100) {
      setScrolledUpAtCount(null);
    }
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    isNearBottomRef.current = true;
    setScrolledUpAtCount(null);
  };

  const handleLoadOlder = async () => {
    const el = scrollRef.current;
    if (el) {
      pendingScrollRestoreRef.current = { height: el.scrollHeight, top: el.scrollTop };
    }
    await loadOlder();
  };

  const escolherIgreja = async (igrejaId: string) => {
    setTrocando(true);
    try {
      await trocarIgreja(igrejaId);
      setMenuAberto(false);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Não foi possível trocar de igreja agora.");
    } finally {
      setTrocando(false);
    }
  };

  const toggleNotifications = async () => {
    setNotifDenied(false);
    if (notifEnabled) {
      setNotificationsEnabled(false);
      setNotifEnabled(false);
      return;
    }
    const perm = await requestNotificationPermission();
    if (perm === "granted") {
      setNotifEnabled(true);
    } else {
      setNotifEnabled(false);
      if (perm === "denied") setNotifDenied(true);
    }
  };

  const statusText = isBasileTyping ? "digitando..." : isConnected ? "online" : "reconectando...";
  const headerTitle = conta?.assistente_nome || conta?.igreja_nome;

  return (
    <div className="ig-chat-bg relative flex h-[100dvh] flex-col overflow-hidden">
      <header className="ig-chat-header absolute inset-x-0 top-0 z-20 flex min-h-[68px] items-center justify-between gap-2 px-3 pt-[env(safe-area-inset-top)] sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <ChurchAvatar
            name={conta?.igreja_nome}
            foto={conta?.igreja_foto}
            size="md"
            online={isConnected}
          />
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-bold leading-tight text-[#F8F7FF]">
              {headerTitle}
            </h2>
            <p
              className={`flex items-center gap-1.5 truncate text-xs leading-tight ${
                isBasileTyping ? "font-medium text-[#F8F7FF]" : isConnected ? "text-[#E9D5FF]" : "text-amber-300"
              }`}
            >
              {isConnected && !isBasileTyping && (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#22C55E] shadow-[0_0_8px_rgba(34,197,94,0.8)]" />
              )}
              <span className="truncate">{statusText}</span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {install.canInstall && (
            <button
              type="button"
              onClick={() => setInstallOpen(true)}
              aria-label="Instalar aplicativo"
              title="Instalar app"
              className="ig-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#F8F7FF]/90 transition hover:text-white active:scale-95"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
              </svg>
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
            title={theme === "dark" ? "Tema claro" : "Tema escuro"}
            className="ig-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#F8F7FF]/90 transition hover:text-white active:scale-95"
          >
            {theme === "dark" ? (
              <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            )}
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuAberto((v) => !v)}
              aria-label="Mais opções"
              title="Menu"
              className="ig-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#F8F7FF]/90 transition hover:text-white active:scale-95"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
                <circle cx="12" cy="5" r="1.75" />
                <circle cx="12" cy="12" r="1.75" />
                <circle cx="12" cy="19" r="1.75" />
              </svg>
            </button>

            {menuAberto && (
              <div className="ig-card animate-slide-up absolute right-0 top-11 z-30 w-64 overflow-hidden rounded-2xl py-1.5">
                <div className="border-b border-[var(--ig-border)] px-3.5 py-2.5">
                  <p className="truncate text-xs font-semibold text-[var(--ig-fg)]">{conta?.nome}</p>
                  <p className="truncate text-[11px] text-[var(--ig-fg-muted)]">{conta?.igreja_nome}</p>
                </div>

                {notificationsSupported() && (
                  <button
                    type="button"
                    onClick={toggleNotifications}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm text-[var(--ig-fg)] transition hover:bg-[var(--ig-card-subtle)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-[var(--ig-fg-muted)]" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                      </svg>
                      Notificações
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        notifEnabled
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-[var(--ig-card-subtle)] text-[var(--ig-fg-muted)]"
                      }`}
                    >
                      {notifEnabled ? "Ativas" : "Desativadas"}
                    </span>
                  </button>
                )}

                {notifDenied && (
                  <p className="px-3.5 pb-2 text-[11px] text-amber-500">
                    Permita notificações nas configurações do navegador.
                  </p>
                )}

                {outras.length > 0 && (
                  <div className="border-t border-[var(--ig-border)] py-1">
                    <p className="px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ig-fg-subtle)]">
                      Trocar de igreja
                    </p>
                    {outras.map((ig) => (
                      <button
                        key={ig.igreja_id}
                        type="button"
                        disabled={trocando}
                        onClick={() => escolherIgreja(ig.igreja_id)}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-[var(--ig-fg)] transition hover:bg-[var(--ig-card-subtle)] disabled:opacity-50"
                      >
                        <ChurchAvatar name={ig.igreja_nome} size="xs" />
                        <span className="truncate">{ig.igreja_nome || "Igreja"}</span>
                      </button>
                    ))}
                  </div>
                )}

                {install.canInstall && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuAberto(false);
                      setInstallOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 border-t border-[var(--ig-border)] px-3.5 py-2.5 text-left text-sm text-[var(--ig-fg)] transition hover:bg-[var(--ig-card-subtle)]"
                  >
                    <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-[var(--ig-fg-muted)]" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                    </svg>
                    Instalar aplicativo
                  </button>
                )}

                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center gap-2.5 border-t border-[var(--ig-border)] px-3.5 py-2.5 text-left text-sm font-medium text-red-500 transition hover:bg-red-500/10"
                >
                  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                  </svg>
                  Sair da conta
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {!isConnected && (
        <div className="absolute inset-x-0 top-[calc(68px+env(safe-area-inset-top))] z-10 border-b border-amber-400/25 bg-amber-500/15 px-4 py-1.5 text-center text-xs font-medium text-amber-400 backdrop-blur-md">
          Reconectando à sua igreja…
        </div>
      )}

      <div className="relative flex-1 overflow-hidden">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="scrollbar-thin h-full overflow-y-auto px-3 pt-[calc(82px+env(safe-area-inset-top))] pb-[calc(96px+env(safe-area-inset-bottom))] sm:px-4"
        >
          <div className="mx-auto flex max-w-2xl flex-col">
            {displayed.length === 0 ? (
              <div className="mb-6 mt-4 flex flex-col items-center text-center">
                <ChurchAvatar
                  name={conta?.igreja_nome}
                  foto={conta?.igreja_foto}
                  size="lg"
                  ring
                />
                <h3 className="mt-3 text-lg font-bold tracking-tight text-[var(--ig-fg)]">
                  {conta?.igreja_nome}
                </h3>
                <p className="mt-0.5 text-xs font-medium text-[var(--ig-fg-muted)]">
                  {conta?.assistente_nome
                    ? `${conta.assistente_nome} · Atendimento da Igreja`
                    : "Atendimento da Igreja"}
                </p>
                <p className="mt-2 max-w-xs text-xs leading-relaxed text-[var(--ig-fg-subtle)]">
                  {conta?.saudacao || "A sua igreja, a uma mensagem de distância."}
                </p>

                {hasHiddenHistory && (
                  <button
                    type="button"
                    onClick={() => setHistoryHiddenBeforeTs(null)}
                    className="ig-glass-chip mt-5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[var(--ig-fg)] transition hover:border-[var(--ig-accent)] hover:bg-[var(--ig-accent-soft)] active:scale-95"
                  >
                    <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                      <path d="M3 3v5h5" />
                      <path d="M12 7v5l3 2" />
                    </svg>
                    <span>Mostrar histórico</span>
                  </button>
                )}

                {!isBasileTyping && (
                  <div className={`${hasHiddenHistory ? "mt-3" : "mt-5"} flex max-w-sm flex-wrap justify-center gap-2`}>
                    {QUICK_STARTERS.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        disabled={!isConnected}
                        onClick={() => sendMessage(starter)}
                        className="ig-glass-chip rounded-full px-3.5 py-2 text-xs font-medium text-[var(--ig-fg)] transition hover:border-[var(--ig-accent)] hover:bg-[var(--ig-accent-soft)] active:scale-95 disabled:opacity-50"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                {hasHiddenHistory ? (
                  <div className="mb-3 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setHistoryHiddenBeforeTs(null)}
                      className="ig-glass-chip inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold text-[var(--ig-fg)] transition hover:border-[var(--ig-accent)] hover:bg-[var(--ig-accent-soft)] active:scale-95"
                    >
                      <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                        <path d="M3 3v5h5" />
                        <path d="M12 7v5l3 2" />
                      </svg>
                      <span>Mostrar histórico</span>
                    </button>
                  </div>
                ) : hasMore ? (
                  <div className="mb-3 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={handleLoadOlder}
                      className="ig-glass-chip rounded-full px-4 py-1.5 text-xs font-medium transition hover:border-[var(--ig-border-strong)] hover:text-[var(--ig-fg)] disabled:opacity-50"
                    >
                      {loadingOlder ? "Carregando..." : "Ver mensagens anteriores"}
                    </button>
                  </div>
                ) : null}

                <div className="ig-glass-chip mx-auto mb-2 mt-1 flex items-center justify-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--ig-fg-muted)]">
                  <strong className="font-semibold text-[var(--ig-fg)]">{conta?.igreja_nome}</strong>
                  <span>·</span>
                  <span>Atendimento da Igreja</span>
                </div>
              </>
            )}

            {displayed.map((m, i) => {
              const prev = i > 0 ? displayed[i - 1] : null;
              const next = i < displayed.length - 1 ? displayed[i + 1] : null;
              const isLast = i === displayed.length - 1;
              const showDayDivider = !prev || !isSameDay(prev.timestamp, m.timestamp);

              const sameGroupAsPrev =
                Boolean(prev) &&
                !showDayDivider &&
                prev!.sender === m.sender &&
                !prev!.provisional &&
                !m.provisional &&
                !(prev!.options && prev!.options.length > 0) &&
                !(m.options && m.options.length > 0) &&
                m.timestamp - prev!.timestamp <= GROUP_GAP_MS;

              const sameGroupAsNext =
                Boolean(next) &&
                isSameDay(m.timestamp, next!.timestamp) &&
                next!.sender === m.sender &&
                !m.provisional &&
                !next!.provisional &&
                !(m.options && m.options.length > 0) &&
                !(next!.options && next!.options.length > 0) &&
                next!.timestamp - m.timestamp <= GROUP_GAP_MS;

              const prevUserMsg = isLast
                ? [...displayed.slice(0, i)].reverse().find((item) => item.sender === "user") ?? null
                : null;
              const followUpSuggestions =
                isLast && shouldShowFollowUps(m, isBasileTyping)
                  ? pickFollowUpSuggestions(m, prevUserMsg, 3)
                  : undefined;

              return (
                <div key={m.id}>
                  {showDayDivider && (
                    <div className="my-4 flex justify-center">
                      <span className="ig-glass-chip rounded-full px-3 py-1 text-[11px] font-semibold dark:font-medium">
                        {formatDayLabel(m.timestamp)}
                      </span>
                    </div>
                  )}
                  <ChatBubble
                    message={m}
                    isFirstInGroup={!sameGroupAsPrev}
                    isLastInGroup={!sameGroupAsNext}
                    churchName={conta?.igreja_nome}
                    churchPhoto={conta?.igreja_foto}
                    onChoose={
                      isLast && isConnected
                        ? (o) => sendMessage(o.titulo, o.id)
                        : undefined
                    }
                    followUpSuggestions={followUpSuggestions}
                    onSelectSuggestion={
                      isLast && isConnected ? (texto) => sendMessage(texto) : undefined
                    }
                    onReact={isConnected ? reactToMessage : undefined}
                    onOpenImage={(url, nome) => setLightbox({ url, nome })}
                  />
                </div>
              );
            })}

            {isBasileTyping && (
              <TypingIndicator />
            )}
          </div>
        </div>

        {scrolledUpAtCount !== null && (
          <button
            type="button"
            onClick={scrollToBottom}
            aria-label="Ir para as mensagens recentes"
            className="ig-card animate-slide-up absolute bottom-[calc(84px+env(safe-area-inset-bottom))] right-4 z-10 flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[var(--ig-fg)] transition hover:border-[var(--ig-border-strong)] active:scale-95"
          >
            {unreadCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--ig-accent)] px-1.5 text-[11px] font-bold text-white">
                {unreadCount}
              </span>
            )}
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        )}
      </div>

      <MessageInput
        onSend={(texto) => sendMessage(texto)}
        onSendMedia={sendMedia}
        disabled={!isConnected}
        uploading={mediaUploading}
      />

      <MediaLightbox
        url={lightbox?.url ?? null}
        nome={lightbox?.nome}
        onClose={() => setLightbox(null)}
      />

      <InstallSheet
        open={installOpen}
        hasNativePrompt={install.hasNativePrompt}
        isIos={install.isIos}
        onInstall={install.promptInstall}
        onClose={() => setInstallOpen(false)}
      />
    </div>
  );
}
