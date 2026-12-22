import type { Cartao } from "@/types";

/** Cartão glass do que a assistente fez ("Contato encaminhado"…): borda lateral verde HelpDesk, título com ✓, linhas e situação. */
export default function ActionCard({ cartao }: { cartao: Cartao }) {
  return (
    <div className="ig-card-acao animate-msg-in mt-2 w-full max-w-[320px] rounded-[14px] px-4 py-3.5 text-[var(--ig-fg)]">
      <div className="flex items-center gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ig-ok-soft)] text-[var(--ig-ok-fg)] dark:text-[var(--ig-ok)]">
          <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
        <p className="text-[14px] font-bold leading-tight">{cartao.titulo}</p>
      </div>
      {cartao.linhas.length > 0 && (
        <div className="mt-2 space-y-1 text-[13px] leading-snug">
          {cartao.linhas.map((l, i) => (
            <p key={`${l.rotulo}-${i}`}>
              {l.rotulo && <span className="font-semibold">{l.rotulo}: </span>}
              <span className="text-[var(--ig-fg-muted)]">{l.valor}</span>
            </p>
          ))}
        </div>
      )}
      {cartao.situacao && (
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--ig-border)] pt-2">
          <span className="inline-block rounded-full bg-[var(--ig-ok-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ig-ok-fg)]">
            {cartao.situacao}
          </span>
        </div>
      )}
    </div>
  );
}
