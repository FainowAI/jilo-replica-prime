import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  fetchCartFull: vi.fn(), toastError: vi.fn(), toastWarning: vi.fn(), open: vi.fn(),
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
  setCartAttributes: vi.fn().mockResolvedValue({ success: true }),
  setCartDeliveryAddress: vi.fn().mockResolvedValue({ success: true }),
  setCartBuyerIdentity: vi.fn().mockResolvedValue({ success: true }),
}));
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
vi.mock("@/components/ShippingMethodSelector", () => ({ default: () => null }));
vi.mock("@/components/PaymentMethodSelector", () => ({
  default: ({ onMethodChange }: { onMethodChange: (m: string) => void }) => (
    <>{["pix", "credit", "vr", "alelo"].map((m) => <button key={m} onClick={() => onMethodChange(m)}>{m}</button>)}</>
  ),
}));

import Carrinho from "./Carrinho";
import { useCartStore } from "@/stores/cartStore";

const cart = (qty: number) => ({
  checkoutUrl: "https://checkout.jilomarmitas.com/x", cost: null, discountAllocations: [],
  lines: { edges: [{ node: { id: "l1", quantity: qty, merchandise: { id: "v1" }, discountAllocations: [] } }] },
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
  beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("open", h.open); window.open = h.open as never; });
  afterEach(cleanup);

  it.each(["pix", "credit"])("7 marmitas com %s abre o checkout da Shopify", async (m) => {
    setLocal(7); h.fetchCartFull.mockResolvedValue(cart(7)); mount();
    fireEvent.click(screen.getByText(m));
    fireEvent.click(await screen.findByRole("button", { name: /Ir para o Checkout/ }));
    await waitFor(() => expect(h.open).toHaveBeenCalledTimes(1));
    expect(h.open.mock.calls[0][0]).toContain("checkout.jilomarmitas.com");
  });

  it.each([["vr", /Pagar com VR/], ["alelo", /Pagar com Alelo/]])("7 marmitas com %s abre o cartão", async (m, label) => {
    setLocal(7); h.fetchCartFull.mockResolvedValue(cart(7)); mount();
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
    const btn = await screen.findByRole("button", { name: /Ir para o Checkout/ });
    h.fetchCartFull.mockRejectedValue(new Error("offline"));
    fireEvent.click(btn);
    await waitFor(() => expect(h.toastError).toHaveBeenCalled());
    expect(h.open).not.toHaveBeenCalled();
  });
});
