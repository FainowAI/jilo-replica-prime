import { SHIPPING_FREE_THRESHOLD, isFreeShipping } from "@/config/shipping";
import { cn } from "@/lib/utils";

interface FreeShippingProgressProps {
  totalNonShippingItems: number;
  variant?: "drawer" | "page";
  className?: string;
}

/**
 * Aviso de progresso até o frete grátis, no topo do carrinho (UX pura — não
 * altera regra nem cálculo; threshold vem de config/shipping, R34).
 */
export function FreeShippingProgress({
  totalNonShippingItems,
  variant = "page",
  className,
}: FreeShippingProgressProps) {
  if (totalNonShippingItems <= 0) return null;

  const free = isFreeShipping(totalNonShippingItems);
  const remaining = SHIPPING_FREE_THRESHOLD - totalNonShippingItems;
  const percent = free
    ? 100
    : Math.min(100, Math.round((totalNonShippingItems / SHIPPING_FREE_THRESHOLD) * 100));
  const compact = variant === "drawer";

  return (
    <div
      role="status"
      className={cn(
        "rounded-2xl border border-[#1E3A1E]/25 bg-[#1E3A1E]/10 font-sans text-[#1E3A1E]",
        compact ? "px-4 py-3" : "px-5 py-4",
        className,
      )}
    >
      <p className={cn("leading-snug", compact ? "text-sm" : "text-base")}>
        {free ? (
          <span className="font-medium">
            🎉 Frete grátis liberado — a entrega é por nossa conta.
          </span>
        ) : (
          <span className="font-medium">
            🚚 Falta{remaining === 1 ? "" : "m"}{" "}
            <strong className="font-bold">{remaining}</strong> marmita
            {remaining === 1 ? "" : "s"} pro frete sair de graça
          </span>
        )}
      </p>
      <div
        className={cn(
          "w-full overflow-hidden rounded-full bg-[#1E3A1E]/15",
          compact ? "mt-2 h-2" : "mt-3 h-2.5",
        )}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={SHIPPING_FREE_THRESHOLD}
        aria-valuenow={Math.min(totalNonShippingItems, SHIPPING_FREE_THRESHOLD)}
      >
        <div
          className="h-full rounded-full bg-[#1E3A1E] transition-all duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export default FreeShippingProgress;
