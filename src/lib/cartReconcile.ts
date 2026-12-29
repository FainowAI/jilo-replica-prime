import { isShippingVariant } from "@/config/shipping";

/**
 * R104: a verdade do carrinho é a Shopify, nunca o contador local.
 * Quando um prato está esgotado (ou tem menos unidades que o pedido), a Storefront
 * devolve SUCESSO com um `warning` e grava menos unidades (ou linha com quantity 0).
 * Sem este ajuste o site contava 7 (frete grátis, kit fechado) e a Shopify vendia 6.
 */
export interface ServerCartLine {
  id: string;
  quantity: number;
  merchandise: { id: string; price?: { amount: string } };
}

interface LocalLine {
  variantId: string;
  lineId: string | null;
  quantity: number;
  product: { node: { title: string } };
}

export interface CartAdjustment {
  title: string;
  requested: number;
  actual: number;
}

export function countServerMarmitas(lines: ServerCartLine[]): number {
  return lines
    .filter((l) => !isShippingVariant(l.merchandise.id))
    .reduce((sum, l) => sum + l.quantity, 0);
}

/** A linha fantasma de frete fica de fora: ela tem ciclo próprio (R50/R55/R59). */
export function reconcileCartItems<T extends LocalLine>(
  items: T[],
  lines: ServerCartLine[]
): { items: T[]; adjustments: CartAdjustment[] } {
  const adjustments: CartAdjustment[] = [];
  const next: T[] = [];
  let changed = false;

  for (const item of items) {
    if (isShippingVariant(item.variantId)) {
      next.push(item);
      continue;
    }
    const own = lines.filter((l) => l.merchandise.id === item.variantId && l.quantity > 0);
    const actual = own.reduce((sum, l) => sum + l.quantity, 0);
    if (actual !== item.quantity) {
      adjustments.push({ title: item.product.node.title, requested: item.quantity, actual });
    }
    if (actual === 0) {
      changed = true;
      continue;
    }
    if (actual !== item.quantity || own[0].id !== item.lineId) {
      changed = true;
      next.push({ ...item, quantity: actual, lineId: own[0].id });
    } else {
      next.push(item);
    }
  }
  return { items: changed ? next : items, adjustments };
}

export function describeAdjustment({ title, actual }: CartAdjustment): string {
  return actual === 0
    ? `${title} esgotou e saiu do seu carrinho.`
    : `${title}: só ${actual === 1 ? "1 unidade disponível" : `${actual} unidades disponíveis`}. Ajustamos seu carrinho.`;
}
