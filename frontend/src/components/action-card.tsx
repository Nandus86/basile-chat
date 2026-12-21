import type { Cartao } from "@/types";

/** Cartão do que a assistente fez ("Contato encaminhado"…): borda verde, título com ✓, linhas e a situação. */
export default function ActionCard({ cartao }: { cartao: Cartao }) {
  return (
    <div className="ig-card-acao animate-msg-in mt-2 w-full max-w-[340px] rounded-[14px] px-3.5 py-3 text-[var(--ig-fg)]">
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0 text-[var(--ig-ok)]" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 6 9 17l-5-5" />
        </svg>
        <p className="text-[14px] font-bold leading-tight">{cartao.titulo}</p>
      </div>
      {cartao.linhas.length > 0 && (
        <div className="mt-1.5 space-y-0.5 text-[13px] leading-snug">
          {cartao.linhas.map((l, i) => (
            <p key={`${l.rotulo}-${i}`}>
              {l.rotulo && <span className="font-semibold">{l.rotulo}: </span>}
              <span className="text-[var(--ig-fg-muted)]">{l.valor}</span>
            </p>
          ))}
        </div>
      )}
      {cartao.situacao && (
        <span className="mt-2 inline-block rounded-md bg-[var(--ig-ok-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ig-ok-fg)]">
          {cartao.situacao}
        </span>
      )}
    </div>
  );
}
