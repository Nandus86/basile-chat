"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const emptySubscribe = () => () => {};

function getIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function getIsIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /(iphone|ipad|ipod)/i.test(navigator.userAgent);
}

export function useInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedNow, setInstalledNow] = useState(false);
  const isStandalone = useSyncExternalStore(emptySubscribe, getIsStandalone, () => false);
  const isIos = useSyncExternalStore(emptySubscribe, getIsIos, () => false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalledNow(true);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const canInstall = !isStandalone && !installedNow && (Boolean(deferred) || isIos);

  const promptInstall = async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") {
      setDeferred(null);
      setInstalledNow(true);
      return true;
    }
    return false;
  };

  return {
    canInstall,
    hasNativePrompt: Boolean(deferred),
    isIos,
    promptInstall,
  };
}

export function InstallSheet({
  open,
  hasNativePrompt,
  isIos,
  onInstall,
  onClose,
}: {
  open: boolean;
  hasNativePrompt: boolean;
  isIos: boolean;
  onInstall: () => Promise<boolean>;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Instalar aplicativo"
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ig-card animate-slide-up w-full max-w-sm rounded-3xl p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-600 text-white shadow-md">
              <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
              </svg>
            </div>
            <div>
              <h3 className="text-base font-semibold text-[var(--ig-fg)]">Instalar Basile</h3>
              <p className="text-xs text-[var(--ig-fg-muted)]">Acesse direto da tela inicial</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ig-fg-muted)] hover:bg-[var(--ig-card-subtle)]"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {hasNativePrompt ? (
          <>
            <p className="mb-5 text-sm leading-relaxed text-[var(--ig-fg-muted)]">
              Adicione o app da sua igreja na tela inicial do celular para abrir em tela cheia com um toque.
            </p>
            <button
              type="button"
              onClick={async () => {
                await onInstall();
                onClose();
              }}
              className="ig-bubble-out w-full rounded-2xl px-4 py-3 text-sm font-semibold shadow-md transition active:scale-[0.98]"
            >
              Instalar agora
            </button>
          </>
        ) : isIos ? (
          <div className="space-y-3 text-sm text-[var(--ig-fg-muted)]">
            <p>Para instalar no iPhone ou iPad pelo Safari:</p>
            <ol className="space-y-2 rounded-2xl bg-[var(--ig-card-subtle)] p-3.5 text-xs leading-relaxed text-[var(--ig-fg)]">
              <li>1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.</li>
              <li>2. Role até <strong>Adicionar à Tela de Início</strong> e toque em <strong>Adicionar</strong>.</li>
            </ol>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-2xl bg-[var(--ig-card-subtle)] px-4 py-2.5 text-sm font-medium text-[var(--ig-fg)]"
            >
              Entendi
            </button>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-[var(--ig-fg-muted)]">
            <p>Abra o menu do navegador e escolha <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.</p>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-2xl bg-[var(--ig-card-subtle)] px-4 py-2.5 text-sm font-medium text-[var(--ig-fg)]"
            >
              Fechar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
