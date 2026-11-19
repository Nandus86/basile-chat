"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ChurchAvatar from "@/components/church-avatar";
import { useChat } from "@/contexts/chat-context";
import { useTheme } from "@/contexts/theme-context";
import type { CodigoEnviado } from "@/lib/api";
import type { IgrejaParaEscolher } from "@/types";

const digitsOnly = (v: string) => v.replace(/\D/g, "");
const OTP_LENGTH = 6;

const campo =
  "w-full rounded-2xl border border-[var(--ig-border)] bg-[var(--ig-pill)] px-4 py-3 text-sm text-[var(--ig-fg)] outline-none transition placeholder:text-[var(--ig-fg-subtle)] focus:border-[var(--ig-accent)] focus:ring-2 focus:ring-[var(--ig-accent-soft)]";
const rotulo = "mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--ig-fg-muted)]";
const botaoPrincipal =
  "ig-bubble-out w-full rounded-2xl px-4 py-3 text-sm font-semibold shadow-md transition hover:opacity-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55";
const botaoDiscreto =
  "w-full text-center text-xs font-medium text-[var(--ig-fg-muted)] transition hover:text-[var(--ig-fg)] disabled:opacity-40";

const NOME_DO_CANAL = { sms: "SMS", whatsapp: "WhatsApp" } as const;

function Girando({ texto }: { texto: string }) {
  return (
    <span className="flex items-center justify-center gap-2">
      <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 0 1 8-8V0C5.4 0 0 5.4 0 12h4z" />
      </svg>
      {texto}
    </span>
  );
}

/**
 * Entrar em dois passos: (1) nome, celular ou CPF → o código vai para o celular do cadastro da igreja
 * (por SMS; se não der, pelo WhatsApp da igreja); (2) o código de 6 dígitos abre a conversa.
 */
export default function LoginForm() {
  const router = useRouter();
  const { conta, carregando, pedirCodigo, reenviarCodigo, confirmarCodigo } = useChat();
  const { theme, toggleTheme } = useTheme();
  const [usuario, setUsuario] = useState("");
  const [igrejas, setIgrejas] = useState<IgrejaParaEscolher[] | null>(null);
  const [enviado, setEnviado] = useState<CodigoEnviado | null>(null);
  const [codigo, setCodigo] = useState("");
  const [espera, setEspera] = useState(0);
  const [loading, setLoading] = useState(false);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!carregando && conta) router.replace("/chat");
  }, [carregando, conta, router]);

  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const receber = (r: CodigoEnviado) => {
    setEnviado(r);
    setIgrejas(null);
    setCodigo("");
    setEspera(r.reenviar_em_segundos);
    setTimeout(() => otpRefs.current[0]?.focus(), 60);
  };

  const pedir = async (igrejaId?: string) => {
    setError("");
    setAviso("");
    setLoading(true);
    try {
      const r = await pedirCodigo(usuario.trim(), igrejaId);
      if ("escolher" in r) setIgrejas(r.escolher);
      else receber(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível enviar o código agora.");
      setIgrejas(null);
    } finally {
      setLoading(false);
    }
  };

  const reenviar = async () => {
    if (!enviado) return;
    setError("");
    setLoading(true);
    try {
      const r = await reenviarCodigo(enviado.desafio);
      receber(r);
      setAviso(`Enviamos um código novo por ${NOME_DO_CANAL[r.enviado_por]}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível reenviar o código agora.");
    } finally {
      setLoading(false);
    }
  };

  const submeterCodigo = async (valorCodigo: string) => {
    if (!enviado || loading) return;
    const limpo = digitsOnly(valorCodigo);
    if (limpo.length !== OTP_LENGTH) {
      setError("O código tem 6 números.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await confirmarCodigo(enviado.desafio, limpo);
      router.push("/chat");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível entrar agora.");
    } finally {
      setLoading(false);
    }
  };

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    await submeterCodigo(codigo);
  };

  const handleOtpChange = (index: number, raw: string) => {
    const digits = digitsOnly(raw);
    if (digits.length > 1) {
      const preenchido = digits.slice(0, OTP_LENGTH);
      setCodigo(preenchido);
      const nextFocus = Math.min(preenchido.length, OTP_LENGTH - 1);
      otpRefs.current[nextFocus]?.focus();
      if (preenchido.length === OTP_LENGTH) {
        void submeterCodigo(preenchido);
      }
      return;
    }

    const chars = Array.from({ length: OTP_LENGTH }, (_, idx) => codigo[idx] || "");
    chars[index] = digits;
    const novo = chars.join("");
    setCodigo(novo);

    if (digits && index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
    if (novo.length === OTP_LENGTH && digitsOnly(novo).length === OTP_LENGTH) {
      void submeterCodigo(novo);
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (!codigo[index] && index > 0) {
        e.preventDefault();
        const chars = Array.from({ length: OTP_LENGTH }, (_, idx) => codigo[idx] || "");
        chars[index - 1] = "";
        setCodigo(chars.join(""));
        otpRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = digitsOnly(e.clipboardData.getData("text")).slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    setCodigo(pasted);
    const target = Math.min(pasted.length, OTP_LENGTH - 1);
    otpRefs.current[target]?.focus();
    if (pasted.length === OTP_LENGTH) {
      void submeterCodigo(pasted);
    }
  };

  const enviarUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (usuario.trim().length < 3) {
      setError("Digite o seu nome completo, o seu celular ou o seu CPF.");
      return;
    }
    await pedir();
  };

  const recomecar = () => {
    setEnviado(null);
    setIgrejas(null);
    setCodigo("");
    setError("");
    setAviso("");
  };

  if (carregando) return null;

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[var(--ig-bg)] px-5 py-10">
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-violet-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-10 h-72 w-72 rounded-full bg-fuchsia-500/12 blur-3xl" />

      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
        title={theme === "dark" ? "Tema claro" : "Tema escuro"}
        className="ig-card absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full text-[var(--ig-fg-muted)] transition hover:text-[var(--ig-fg)]"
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

      <div className="ig-card relative z-10 w-full max-w-sm rounded-[28px] p-7 sm:p-8">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="ig-story-ring mb-4 rounded-full p-[3px] shadow-lg">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-600 text-white">
              <svg viewBox="0 0 24 24" fill="none" className="h-8 w-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              </svg>
            </div>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ig-fg)]">Basile</h1>
          <p className="mt-1 text-sm text-[var(--ig-fg-muted)]">A sua igreja, a uma mensagem de distância</p>
        </div>

        {igrejas ? (
          <div className="space-y-3">
            <p className="text-sm text-[var(--ig-fg-muted)]">
              Encontramos você em mais de uma igreja. Com qual quer conversar?
            </p>
            <div className="space-y-2">
              {igrejas.map((ig) => (
                <button
                  key={ig.igreja_id}
                  type="button"
                  disabled={loading}
                  onClick={() => pedir(ig.igreja_id)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--ig-border)] bg-[var(--ig-card-subtle)] px-3.5 py-2.5 text-left text-sm font-medium text-[var(--ig-fg)] transition hover:border-[var(--ig-accent)] disabled:opacity-60"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <ChurchAvatar name={ig.igreja_nome} size="sm" />
                    <span className="truncate">{ig.igreja_nome || "Igreja"}</span>
                  </span>
                  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0 text-[var(--ig-fg-subtle)]" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              ))}
            </div>
            {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-500">{error}</p>}
            <button type="button" onClick={recomecar} className={botaoDiscreto}>
              Voltar
            </button>
          </div>
        ) : enviado ? (
          <form onSubmit={entrar} className="space-y-4">
            <p className="text-center text-sm leading-relaxed text-[var(--ig-fg-muted)]">
              Enviamos um código por <b className="text-[var(--ig-fg)]">{NOME_DO_CANAL[enviado.enviado_por]}</b> para{" "}
              <span className="whitespace-nowrap font-semibold text-[var(--ig-fg)]">{enviado.destino}</span>.
            </p>

            <div>
              <label className={`${rotulo} text-center`}>Código de 6 dígitos</label>
              <div className="grid grid-cols-6 gap-2">
                {Array.from({ length: OTP_LENGTH }, (_, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      otpRefs.current[i] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={i === 0 ? "one-time-code" : "off"}
                    maxLength={i === 0 ? OTP_LENGTH : 1}
                    value={codigo[i] || ""}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                    onPaste={handleOtpPaste}
                    aria-label={`Dígito ${i + 1} do código`}
                    className="h-12 w-full rounded-xl border border-[var(--ig-border)] bg-[var(--ig-pill)] text-center text-lg font-semibold text-[var(--ig-fg)] outline-none transition focus:border-[var(--ig-accent)] focus:ring-2 focus:ring-[var(--ig-accent-soft)]"
                  />
                ))}
              </div>
            </div>

            {aviso && (
              <p className="rounded-xl bg-[var(--ig-accent-soft)] px-3 py-2 text-center text-xs text-[var(--ig-accent)]">
                {aviso}
              </p>
            )}
            {error && (
              <p className="rounded-xl bg-red-500/10 px-3 py-2 text-center text-xs text-red-500">
                {error}
              </p>
            )}

            <button type="submit" disabled={loading || digitsOnly(codigo).length !== OTP_LENGTH} className={botaoPrincipal}>
              {loading ? <Girando texto="Entrando..." /> : "Entrar"}
            </button>
            <button type="button" onClick={reenviar} disabled={loading || espera > 0} className={botaoDiscreto}>
              {espera > 0 ? `Não recebeu? Peça de novo em ${espera}s` : "Não recebi o código"}
            </button>
            <button type="button" onClick={recomecar} className={botaoDiscreto}>
              Usar outro nome, celular ou CPF
            </button>
          </form>
        ) : (
          <form onSubmit={enviarUsuario} className="space-y-4">
            <div>
              <label className={rotulo}>Usuário</label>
              <input
                type="text"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                placeholder="Nome completo, celular ou CPF"
                autoComplete="username"
                className={campo}
              />
            </div>
            <p className="text-xs leading-relaxed text-[var(--ig-fg-muted)]">
              Vamos mandar um código para o celular que está no seu cadastro da igreja. Ele é a sua senha.
            </p>

            {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-500">{error}</p>}

            <button type="submit" disabled={loading} className={botaoPrincipal}>
              {loading ? <Girando texto="Enviando o código..." /> : "Receber o código"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-[11px] leading-relaxed text-[var(--ig-fg-subtle)]">
          Ao entrar, você concorda em conversar com a sua igreja por aqui. Os seus dados vêm do cadastro da igreja.
        </p>
      </div>
    </div>
  );
}
