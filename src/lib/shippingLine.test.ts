import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ remove: vi.fn(), add: vi.fn(), price: vi.fn(), full: vi.fn() }));
vi.mock("@/lib/shopify", async (orig) => ({
  ...(await orig<typeof import("@/lib/shopify")>()),
  removeLineFromShopifyCart: h.remove, addLineToShopifyCart: h.add,
  fetchCartFull: h.full,
}));
vi.mock("@/lib/uberDirect", () => ({ updateShippingVariantPrice: h.price }));
vi.mock("@/analytics/events", () => ({ analytics: new Proxy({}, { get: () => () => {} }) }));

import { repairShippingLine } from "./shippingLine";
import { SHIPPING_VARIANT_ID, isShippingVariant } from "@/config/shipping";
import { useCartStore } from "@/stores/cartStore";

const freight = () => useCartStore.getState().items.filter((i) => isShippingVariant(i.variantId));

describe("repairShippingLine (R106)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.remove.mockResolvedValue({ success: true });
    h.add.mockResolvedValue({ success: true, lineId: "novo" });
    h.price.mockResolvedValue(undefined);
    h.full.mockResolvedValue({
      checkoutUrl: null, cost: null, discountAllocations: [],
      lines: { edges: [{ node: { id: "novo", quantity: 1, merchandise: { id: SHIPPING_VARIANT_ID }, discountAllocations: [] } }] },
    });
    useCartStore.setState({ cartId: "c1", items: [] });
  });

  it("tira a linha do servidor pelo id real e recria uma só, mesmo sem ela no estado local", async () => {
    await repairShippingLine(1620, ["srv"]);
    expect(h.remove).toHaveBeenCalledTimes(1);
    expect(h.remove).toHaveBeenCalledWith("c1", "srv");
    expect(h.price).toHaveBeenCalledWith(1620);
    expect(h.add).toHaveBeenCalledTimes(1);
    expect(h.add.mock.calls[0][1]).toMatchObject({ variantId: SHIPPING_VARIANT_ID, quantity: 1 });
    expect(freight()).toHaveLength(1);
  });

  it("falhou ao remover: lança e não adiciona outra", async () => {
    h.remove.mockResolvedValue({ success: false });
    await expect(repairShippingLine(1620, ["srv"])).rejects.toThrow();
    expect(h.add).not.toHaveBeenCalled();
  });
});
