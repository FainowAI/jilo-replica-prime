import { describe, it, expect, vi } from "vitest";

vi.mock("@/config/shipping", async (orig) => ({
  ...(await orig<typeof import("@/config/shipping")>()),
  isShippingVariant: (id: string) => id === "frete",
}));

import { reconcileCartItems, countServerMarmitas, describeAdjustment } from "./cartReconcile";
import { getDeliveryMethod, isFreeShipping } from "@/config/shipping";
import { isValidKitQuantity } from "@/config/kitQuantity";

const item = (variantId: string, quantity: number, lineId: string | null = `l-${variantId}`) => ({
  variantId, quantity, lineId, product: { node: { title: variantId } },
});
const line = (id: string, quantity: number) => ({ id: `l-${id}`, quantity, merchandise: { id } });
const total = (its: Array<{ variantId: string; quantity: number }>) =>
  its.filter((i) => i.variantId !== "frete").reduce((s, i) => s + i.quantity, 0);

describe("reconcileCartItems (R104)", () => {
  it("caso #1094: 7 na tela, 1 esgotado -> 6, com frete pago", () => {
    const r = reconcileCartItems([item("a", 6), item("esgotado", 1)], [line("a", 6), line("esgotado", 0)]);
    expect(total(r.items)).toBe(6);
    expect(isFreeShipping(total(r.items))).toBe(false);
    expect(getDeliveryMethod(total(r.items))).toBe("uber_direct");
    expect(r.adjustments).toEqual([{ title: "esgotado", requested: 1, actual: 0 }]);
  });

  it("caso #1095: 21 na tela, estoque só cobre 18 -> bloqueado por não ser múltiplo de 7", () => {
    const r = reconcileCartItems([item("a", 16), item("b", 5)], [line("a", 16), line("b", 2)]);
    expect(total(r.items)).toBe(18);
    expect(isValidKitQuantity(total(r.items))).toBe(false);
  });

  it("linha que nem existe na Shopify (lineId null) sai do carrinho", () => {
    expect(reconcileCartItems([item("a", 6), item("x", 1, null)], [line("a", 6)]).items).toHaveLength(1);
  });

  it("carrinho igual ao da Shopify mantém a mesma referência (não re-renderiza)", () => {
    const items = [item("a", 7)];
    const r = reconcileCartItems(items, [line("a", 7)]);
    expect(r.items).toBe(items);
    expect(r.adjustments).toHaveLength(0);
  });

  it("nunca mexe na linha de frete e não a conta como marmita", () => {
    expect(reconcileCartItems([item("a", 6), item("frete", 1)], [line("a", 6)]).items).toHaveLength(2);
    expect(countServerMarmitas([line("a", 6), line("frete", 1)])).toBe(6);
  });

  it("avisa o cliente em português", () => {
    expect(describeAdjustment({ title: "Feijoada", requested: 5, actual: 2 })).toContain("2 unidades disponíveis");
    expect(describeAdjustment({ title: "Feijoada", requested: 1, actual: 0 })).toContain("esgotou");
  });
});

describe("regra de quantidade vigente", () => {
  it.each([[1, true], [6, true], [7, true], [12, false], [13, false], [14, true], [18, false], [21, true], [24, false], [28, true]])(
    "%i marmitas -> venda liberada: %s", (q, ok) => expect(isValidKitQuantity(q)).toBe(ok)
  );
});
