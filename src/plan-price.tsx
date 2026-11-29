import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { money } from "./api";
import type { Plan } from "./api";
import "./plan-price.css";

// O checkout aceita até 12x; arredondar para cima evita prometer parcela menor do que a cobrada.
export function installmentOffer(priceCents: number): { count: 12; installmentCents: number } | null {
  return priceCents > 0 ? { count: 12, installmentCents: Math.ceil(priceCents / 12) } : null;
}

/** Cartão de plano da aba Assinatura e do conteúdo bloqueado: nome, acesso, parcela de 12x, valor à vista e a ação. */
export function PlanCard({ plan, children }: {
  plan: Pick<Plan, "name" | "price_cents" | "access_months" | "interest_free"> & { benefits?: string[] };
  children: ReactNode;
}) {
  const offer = installmentOffer(plan.price_cents);
  return (
    <article className="plan-card">
      <h3>{plan.name}</h3>
      <p className="plan-card-duration">
        {plan.access_months === 1 ? "1 mês de acesso" : `${plan.access_months} meses de acesso`}
      </p>
      {offer ? (
        <div className="plan-card-price">
          <p className="plan-card-installment">
            {plan.interest_free ? "" : "em até "}{offer.count}x de{" "}
            <strong>{money(offer.installmentCents)}</strong>{" "}
            {plan.interest_free ? "sem juros" : "no cartão"}
          </p>
          <p>ou {money(plan.price_cents)} à vista</p>
          {!plan.interest_free && <p className="plan-card-note">Valor final da parcela confirmado no pagamento.</p>}
        </div>
      ) : (
        <p className="plan-card-installment"><strong>Gratuito</strong></p>
      )}
      {plan.benefits && (
        <ul>
          {plan.benefits.map((b) => (
            <li key={b}><Check size={18} aria-hidden="true" />{b}</li>
          ))}
        </ul>
      )}
      {children}
    </article>
  );
}
