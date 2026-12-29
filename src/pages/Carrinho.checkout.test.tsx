import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  fetchCartFull: vi.fn(), toastError: vi.fn(), toastWarning: vi.fn(), open: vi.fn(),
  applyCodes: vi.fn(), removeCodes: vi.fn(), repairShippingLine: vi.fn(),
  address: { id: "addr1", recipient_name: "Ana Lima", street: "Rua A", number: "1", cep: "12200000", city: "São José dos Campos", state: "SP", phone: "12999999999" },
  quote: null as null | { quote_id: string; fee_cents: number; duration_minutes: number },
}));

vi.mock("sonner", () => ({ toast: { error: h.toastError, warning: h.toastWarning, success: vi.fn() } }));
vi.mock("@/analytics/events", () => ({ analytics: new Proxy({}, { get: () => () => {} }) }));
vi.mock("@/lib/shopify", async (orig) => ({
  ...(await orig<typeof import("@/lib/shopify")>()),
  fetchCartFull: h.fetchCartFull,
  storefrontApiRequest: vi.fn().mockResolvedValue({ data: { products: { edges: [] } } }),
  fetchShopifyCart: vi.fn().mockResolvedValue({ totalQuantity: 7 }),
  applyDiscountCodesToCart: h.applyCodes,
  removeDiscountCodesFromCart: h.removeCodes,
  setCartAttributes: vi.fn().mockResolvedValue({ success: true }),
  setCartDeliveryAddress: vi.fn().mockResolvedValue({ success: true }),
  setCartBuyerIdentity: vi.fn().mockResolvedValue({ success: true }),
}));
vi.mock("@/lib/shippingLine", () => ({ repairShippingLine: h.repairShippingLine }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" } }) }));
vi.mock("@/hooks/useAddresses", () => ({ useAddresses: () => ({ data: [h.address] }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ data: { phone: null } }) }));
vi.mock("@/components/sections/Header", () => ({ default: () => null }));
vi.mock("@/components/sections/Footer", () => ({ default: () => null }));
vi.mock("@/components/sections/AnnouncementBar", () => ({ default: () => null }));
vi.mock("@/components/SEO", () => ({ default: () => null }));
vi.mock("@/components/AuthDialog", () => ({ default: () => null }));
vi.mock("@/components/VrCardDialog", () => ({ default: ({ open }: { open: boolean }) => (open ? <p>dialogo-vr</p> : null) }));
vi.mock("@/components/AleloCardDialog", () => ({ default: ({ open }: { open: boolean }) => (open ? <p>dialogo-alelo</p> : null) }));
vi.mock("@/components/DeliveryAddressSelector", async () => {
  const { useEffect } = await import("react");
  function FakeAddressSelector({ onResult, onAddressIdChange }: { onResult: (r: unknown) => void; onAddressIdChange: (id: string) => void }) {
    useEffect(() => { onResult({ isDeliverable: true }); onAddressIdChange("addr1"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return null;
  }
  return { default: FakeAddressSelector };
});
vi.mock("@/components/ShippingMethodSelector", async () => {
  const { useEffect } = await import("react");
  function FakeShipping({ onQuoteChange }: { onQuoteChange: (id: string | null, fee: number) => void }) {
    useEffect(() => { if (h.quote) onQuoteChange(h.quote.quote_id, h.quote.fee_cents); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return null;
  }
  return { default: FakeShipping };
});
vi.mock("@/components/PaymentMethodSelector", () => ({
  default: ({ onMethodChange }: { onMethodChange: (m: string) => void }) => (
    <>{["pix", "credit", "vr", "alelo"].map((m) => <button key={m} onClick={() => onMethodChange(m)}>{m}</button>)}</>
  ),
}));

import Carrinho from "./Carrinho";
import { useCartStore } from "@/stores/cartStore";
import { SHIPPING_VARIANT_ID } from "@/config/shipping";
import { savePaymentMethod } from "@/lib/paymentMethodSession";

const PIX5 = [{ code: "PIX5", applicable: true }];
const cart = (qty: number, discountCodes: Array<{ code: string; applicable: boolean }> = [], fee?: string, feeQty = 1) => ({
  checkoutUrl: "https://checkout.jilomarmitas.com/x", cost: null, discountAllocations: [], discountCodes,
  lines: { edges: [
    { node: { id: "l1", quantity: qty, merchandise: { id: "v1" }, discountAllocations: [] } },
    ...(fee ? [{ node: { id: "f1", quantity: feeQty, merchandise: { id: SHIPPING_VARIANT_ID, price: { amount: fee } }, discountAllocations: [] } }] : []),
  ] },
});
const setLocal = (quantity: number) =>
  useCartStore.setState({
    cartId: "c1", checkoutUrl: null, isLoading: false, isSyncing: false, discountCodes: [], shopifyHasShippingLine: false,
    items: [{ lineId: "l1", variantId: "v1", variantTitle: "", quantity, selectedOptions: [], price: { amount: "19.98", currencyCode: "BRL" },
      product: { node: { title: "Feijoada", handle: "f", description: "", tags: [], productType: "", images: { edges: [] } } } as never }],
  });
const mount = () =>
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Carrinho /></MemoryRouter></QueryClientProvider>);

describe("Carrinho → pagamento (R104)", () => {
  beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); h.quote = null; useCartStore.setState({ pixReconciled: false });
    h.applyCodes.mockResolvedValue({ success: true, discountCodes: PIX5 }); h.removeCodes.mockResolvedValue({ success: true }); vi.stubGlobal("open", h.open); window.open = h.open as never; });
  afterEach(cleanup);

  it.each(["pix", "credit"])("7 marmitas com %s abre o checkout da Shopify", async (m) => {
    setLocal(7); h.fetchCartFull.mockResolvedValue(cart(7, m === "pix" ? PIX5 : [])); mount();
    fireEvent.click(screen.getByText(m));
    fireEvent.click(await screen.findByRole("button", { name: /Ir para o Checkout/ }));
    await waitFor(() => expect(h.open).toHaveBeenCalledTimes(1));
    expect(h.open.mock.calls[0][0]).toContain("checkout.jilomarmitas.com");
  });

  it.each([["vr", /Pagar com VR/], ["alelo", /Pagar com Alelo/]])("7 marmitas com %s abre o cartão", async (m, label) => {
    setLocal(7); h.fetchCartFull.mockResolvedValue(cart(7, PIX5)); mount();
    fireEvent.click(screen.getByText(m));
    fireEvent.click(await screen.findByRole("button", { name: label }));
    expect(await screen.findByText(`dialogo-${m}`)).toBeTruthy();
  });

  it.each(["credit", "vr"])("estoque acaba na última hora (7 → 6): %s NÃO libera pagamento", async (m) => {
    setLocal(7); h.fetchCartFull.mockResolvedValue(cart(7)); mount();
    fireEvent.click(screen.getByText(m));
    const btn = await screen.findByRole("button", { name: /Ir para o Checkout|Pagar com VR/ });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    h.fetchCartFull.mockResolvedValue(cart(6));
    fireEvent.click(btn);
    await waitFor(() => expect(h.toastError).toHaveBeenCalled());
    expect(h.open).not.toHaveBeenCalled();
    expect(screen.queryByText("dialogo-vr")).toBeNull();
  });

  it("12 marmitas: botão travado pedindo para completar o kit", async () => {
    setLocal(12); h.fetchCartFull.mockResolvedValue(cart(12)); mount();
    const btn = await screen.findByRole("button", { name: /Complete seu kit de 7/ });
    expect(btn.hasAttribute("disabled")).toBe(true);
  });

  it("6 marmitas sem frete resolvido: não libera", async () => {
    setLocal(6); h.fetchCartFull.mockResolvedValue(cart(6)); mount();
    const btn = await screen.findByRole("button", { name: /Calculando frete/ });
    expect(btn.hasAttribute("disabled")).toBe(true);
  });

  it("Shopify fora do ar: não libera pagamento", async () => {
    setLocal(7); h.fetchCartFull.mockResolvedValue(cart(7)); mount();
    fireEvent.click(screen.getByText("credit"));
    const btn = await screen.findByRole("button", { name: /Ir para o Checkout/ });
    h.fetchCartFull.mockRejectedValue(new Error("offline"));
    fireEvent.click(btn);
    await waitFor(() => expect(h.toastError).toHaveBeenCalled());
    expect(h.open).not.toHaveBeenCalled();
  });

  it("R105: sem escolher a forma de pagamento, não libera", async () => {
    setLocal(7); h.fetchCartFull.mockResolvedValue(cart(7)); mount();
    const btn = await screen.findByRole("button", { name: /Escolha como quer pagar/ });
    expect(btn.hasAttribute("disabled")).toBe(true);
  });

  it("R105: recarregou com PIX escolhido → o desconto e a escolha continuam", async () => {
    setLocal(7); useCartStore.setState({ discountCodes: PIX5 }); savePaymentMethod("pix");
    h.fetchCartFull.mockResolvedValue(cart(7, PIX5)); mount();
    fireEvent.click(await screen.findByRole("button", { name: /Ir para o Checkout/ }));
    await waitFor(() => expect(h.open).toHaveBeenCalledTimes(1));
    expect(h.removeCodes).not.toHaveBeenCalled();
    expect(useCartStore.getState().discountCodes).toEqual(PIX5);
  });

  it("R57: aba nova com PIX5 antigo → o desconto sai e pede a forma de pagamento", async () => {
    setLocal(7); useCartStore.setState({ discountCodes: PIX5 });
    h.fetchCartFull.mockResolvedValue(cart(7, PIX5)); mount();
    await waitFor(() => expect(h.removeCodes).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: /Escolha como quer pagar/ })).toBeTruthy();
  });

  it("R105: PIX escolhido mas sem desconto na Shopify → aplica e pede para conferir", async () => {
    setLocal(7); h.fetchCartFull.mockResolvedValue(cart(7)); mount();
    fireEvent.click(screen.getByText("pix"));
    fireEvent.click(await screen.findByRole("button", { name: /Ir para o Checkout/ }));
    await waitFor(() => expect(h.applyCodes).toHaveBeenCalledWith("c1", ["PIX5"]));
    expect(h.open).not.toHaveBeenCalled();
  });

  it("R105: cartão com PIX5 na Shopify → tira o desconto e não abre", async () => {
    setLocal(7); h.fetchCartFull.mockResolvedValue(cart(7, PIX5)); mount();
    fireEvent.click(screen.getByText("credit"));
    fireEvent.click(await screen.findByRole("button", { name: /Ir para o Checkout/ }));
    await waitFor(() => expect(h.removeCodes).toHaveBeenCalled());
    expect(h.open).not.toHaveBeenCalled();
  });

  it("PIX com outro cupom que o cliente preferiu: respeita o cupom", async () => {
    setLocal(7); h.fetchCartFull.mockResolvedValue(cart(7, [{ code: "JOAO", applicable: true }])); mount();
    fireEvent.click(screen.getByText("pix"));
    fireEvent.click(await screen.findByRole("button", { name: /Ir para o Checkout/ }));
    await waitFor(() => expect(h.open).toHaveBeenCalledTimes(1));
    expect(h.applyCodes).not.toHaveBeenCalled();
  });

  it.each([["16.20", 1, true], ["9.90", 1, false], ["16.20", 2, false]])("R106: cotado 16,20; Shopify com frete %s × %s → libera: %s", async (fee, qty, ok) => {
    h.quote = { quote_id: "q1", fee_cents: 1620, duration_minutes: 20 };
    setLocal(6); h.fetchCartFull.mockResolvedValue(cart(6, [], fee as string, qty as number)); mount();
    fireEvent.click(screen.getByText("credit"));
    fireEvent.click(await screen.findByRole("button", { name: /Ir para o Checkout/ }));
    if (ok) {
      await waitFor(() => expect(h.open).toHaveBeenCalledTimes(1));
      expect(h.repairShippingLine).not.toHaveBeenCalled();
    } else {
      await waitFor(() => expect(h.repairShippingLine).toHaveBeenCalledWith(1620, ["f1"]));
      expect(h.open).not.toHaveBeenCalled();
    }
  });

  it("R106: toque duplo no botão conserta o frete uma vez só", async () => {
    h.quote = { quote_id: "q1", fee_cents: 1620, duration_minutes: 20 };
    h.repairShippingLine.mockImplementation(() => new Promise((r) => setTimeout(r, 50)));
    setLocal(6); h.fetchCartFull.mockResolvedValue(cart(6, [], "9.90")); mount();
    fireEvent.click(screen.getByText("credit"));
    const btn = await screen.findByRole("button", { name: /Ir para o Checkout/ });
    fireEvent.click(btn); fireEvent.click(btn);
    await waitFor(() => expect(h.toastError).toHaveBeenCalled());
    expect(h.repairShippingLine).toHaveBeenCalledTimes(1);
    expect(h.open).not.toHaveBeenCalled();
  });

  it("remover o cupom com PIX marcado desmarca o PIX", async () => {
    setLocal(7); useCartStore.setState({ discountCodes: PIX5 }); savePaymentMethod("pix");
    h.fetchCartFull.mockResolvedValue(cart(7, PIX5)); mount();
    await screen.findByRole("button", { name: /Ir para o Checkout/ });
    const removers = screen.getAllByText("Remover");
    fireEvent.click(removers[removers.length - 1]); // o último é o do cupom; os outros são dos pratos
    expect(await screen.findByRole("button", { name: /Escolha como quer pagar/ })).toBeTruthy();
    expect(sessionStorage.length).toBe(0);
  });
});
