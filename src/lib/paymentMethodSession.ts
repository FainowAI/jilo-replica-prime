import { isPixCoupon } from "@/config/pixCoupons";

export type PaymentMethod = "pix" | "vr" | "alelo" | "credit";

const KEY = "jilo-payment-method";
const METHODS: readonly PaymentMethod[] = ["pix", "vr", "alelo", "credit"];

/** Formas de pagamento com 5% de desconto (cupom PIX5). */
export const isPixLike = (m: PaymentMethod | null): boolean =>
  m === "pix" || m === "vr" || m === "alelo";

/**
 * R105: a escolha vale enquanto a aba estiver aberta (sessionStorage), para o desconto do
 * PIX não cair quando o cliente recarrega. Fechou a aba, acabou: o PIX continua sem
 * grudar entre visitas (R57).
 */
export function loadPaymentMethod(): PaymentMethod | null {
  try {
    const saved = sessionStorage.getItem(KEY) as PaymentMethod | null;
    return saved && METHODS.includes(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function savePaymentMethod(method: PaymentMethod): void {
  try {
    sessionStorage.setItem(KEY, method);
  } catch {
    // navegação privada sem storage: a escolha só não sobrevive ao reload
  }
}

export function clearPaymentMethod(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // sem storage não há o que limpar
  }
}

/** Escolha a mostrar ao abrir o carrinho. PIX/VR/Alelo só voltam se o desconto ainda está lá. */
export function restorePaymentMethod(
  discountCodes: Array<{ code: string; applicable: boolean }>
): PaymentMethod | null {
  const saved = loadPaymentMethod();
  if (!isPixLike(saved)) return saved;
  return discountCodes.some((dc) => dc.applicable && isPixCoupon(dc.code)) ? saved : null;
}

/**
 * O desconto gravado na Shopify combina com a forma de pagamento escolhida?
 * - PIX/VR/Alelo: precisa haver desconto (o PIX5 ou outro cupom que o cliente preferiu).
 * - Cartão: o PIX5 não pode estar lá.
 */
export function discountMatchesMethod(
  method: PaymentMethod,
  discountCodes: Array<{ code: string; applicable: boolean }>
): boolean {
  const active = discountCodes.filter((dc) => dc.applicable);
  return isPixLike(method) ? active.length > 0 : !active.some((dc) => isPixCoupon(dc.code));
}
