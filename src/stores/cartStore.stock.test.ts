import { describe, it, expect, vi, beforeEach } from "vitest";

const { fetchCartFull, addLine, warning } = vi.hoisted(() => ({ fetchCartFull: vi.fn(), addLine: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast: { warning } }));
vi.mock("@/analytics/events", () => ({ analytics: { itemAdicionado: vi.fn(), kitMontado: vi.fn() } }));
vi.mock("@/lib/shopify", () => ({
  fetchCartFull, addLineToShopifyCart: addLine, createShopifyCart: vi.fn(), updateShopifyCartLine: vi.fn(),
  removeLineFromShopifyCart: vi.fn(), fetchShopifyCart: vi.fn(), applyDiscountCodesToCart: vi.fn(),
  removeDiscountCodesFromCart: vi.fn(), formatCheckoutUrl: (u: string) => u,
}));

import { useCartStore } from "./cartStore";

const product = (title: string) => ({ node: { title, handle: title, tags: [], productType: "x" } }) as never;
const cartWith = (lines: Array<[string, number]>) => ({
  checkoutUrl: "https://x/y", cost: null, discountAllocations: [],
  lines: { edges: lines.map(([id, quantity]) => ({ node: { id: `l-${id}`, quantity, merchandise: { id }, discountAllocations: [] } })) },
});
const local = (id: string, quantity: number) => ({
  lineId: `l-${id}`, product: product(id), variantId: id, variantTitle: "", quantity,
  price: { amount: "1", currencyCode: "BRL" }, selectedOptions: [],
});

describe("cartStore x estoque da Shopify (R104)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useCartStore.setState({ cartId: "c1", items: [local("a", 6)], discountCodes: [] });
  });

  it("adicionar prato esgotado não deixa item fantasma (resposta real da Shopify: linha com quantity 0)", async () => {
    addLine.mockResolvedValue({ success: true, lineId: "l-esg" });
    fetchCartFull.mockResolvedValue(cartWith([["a", 6], ["esg", 0]]));
    const { lineId: _l, ...item } = local("esg", 1);
    await useCartStore.getState().addItem(item);
    expect(useCartStore.getState().items.map((i) => [i.variantId, i.quantity])).toEqual([["a", 6]]);
    expect(warning).toHaveBeenCalledTimes(1);
  });

  it("carrinho antigo salvo no celular do cliente se corrige sozinho ao abrir", async () => {
    useCartStore.setState({ items: [local("a", 7)] });
    fetchCartFull.mockResolvedValue(cartWith([["a", 6]]));
    await useCartStore.getState().refreshCartDetails();
    expect(useCartStore.getState().items[0].quantity).toBe(6);
  });

  it("resposta atrasada não apaga prato adicionado no meio do caminho", async () => {
    let release: (v: unknown) => void = () => {};
    fetchCartFull.mockReturnValueOnce(new Promise((r) => { release = r; }));
    const pending = useCartStore.getState().refreshCartDetails();
    useCartStore.setState({ items: [local("a", 6), local("b", 1)] });
    release(cartWith([["a", 6]]));
    await pending;
    expect(useCartStore.getState().items).toHaveLength(2);
  });
});
