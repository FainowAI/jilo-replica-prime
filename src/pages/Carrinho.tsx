import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { Minus, Plus, Trash2, Loader2, Truck, ChevronRight, ShieldCheck, Snowflake, Tag } from "lucide-react";
import { toast } from "sonner";
import { useCartStore } from "@/stores/cartStore";
import { storefrontApiRequest, PRODUCTS_QUERY, excludeInternalShipping, setCartAttributes, setCartDeliveryAddress, setCartBuyerIdentity, appendReturnToCheckoutUrl, fetchCartFull, type ShopifyProduct } from "@/lib/shopify";
import { countServerMarmitas, type ServerCartLine } from "@/lib/cartReconcile";
import { useAddresses } from "@/hooks/useAddresses";
import { useProfile } from "@/hooks/useProfile";
import { SITE_URL } from "@/config/site";
import AnnouncementBar from "@/components/sections/AnnouncementBar";
import Header from "@/components/sections/Header";
import Footer from "@/components/sections/Footer";
import BenefitsSummary from "@/components/BenefitsSummary";
import PaymentMethodSelector from "@/components/PaymentMethodSelector";
import { clearPaymentMethod, discountMatchesMethod, isPixLike, restorePaymentMethod, type PaymentMethod } from "@/lib/paymentMethodSession";
import { repairShippingLine } from "@/lib/shippingLine";
import VrCardDialog from "@/components/VrCardDialog";
import AleloCardDialog from "@/components/AleloCardDialog";
import type { VrCheckoutInput } from "@/lib/vr/client";
import DeliveryAddressSelector from "@/components/DeliveryAddressSelector";
import { type CepValidationResult } from "@/lib/cepValidator";
import AuthDialog from "@/components/AuthDialog";
import { useAuth } from "@/contexts/AuthContext";
import ShippingMethodSelector from "@/components/ShippingMethodSelector";
import { FreeShippingProgress } from "@/components/FreeShippingProgress";
import { isFreeShipping, getDeliveryMethod, isShippingVariant, SHIPPING_FREE_THRESHOLD, LALAMOVE_METHOD_LABEL } from "@/config/shipping";
import { isValidKitQuantity } from "@/config/kitQuantity";
import { computePixTotals, getPixCouponForCart, isPixCoupon } from "@/config/pixCoupons";
import { useNonShippingTotalItems, useVisibleCartItems } from "@/hooks/useNonShippingTotalItems";
import SEO from "@/components/SEO";
import KitQuantityNotice from "@/components/KitQuantityNotice";
import { analytics } from "@/analytics/events";

const Carrinho = () => {
  const {
    items,
    isLoading,
    isSyncing,
    updateQuantity,
    removeItem,
    getCheckoutUrl,
    addItem,
    syncCart,
    discountCodes,
    applyDiscountCode,
    removeDiscountCode,
    cartDiscountAllocations,
    refreshCartDetails,
    reconcileDiscountsOnLoad,
    shopifyHasShippingLine,
    cartCost,
  } = useCartStore();

  const [couponCode, setCouponCode] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [suggestions, setSuggestions] = useState<ShopifyProduct[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(true);
  const [deliveryCheck, setDeliveryCheck] = useState<CepValidationResult | null>(null);
  const { user } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState(false);
  const [activeQuoteId, setActiveQuoteId] = useState<string | null>(null);
  const [activeShippingFeeCents, setActiveShippingFeeCents] = useState(0);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(() =>
    restorePaymentMethod(useCartStore.getState().discountCodes)
  );
  const [verifying, setVerifying] = useState(false);
  const checkoutBusyRef = useRef(false);
  const [vrDialogOpen, setVrDialogOpen] = useState(false);
  const [aleloDialogOpen, setAleloDialogOpen] = useState(false);
  const { data: addresses } = useAddresses();
  const { data: profile } = useProfile();

  const totalNonShippingItems = useNonShippingTotalItems();
  const isQuantityValid = isValidKitQuantity(totalNonShippingItems);
  const visibleItems = useVisibleCartItems();
  const totalItems = totalNonShippingItems;
  const subtotal = visibleItems.reduce(
    (sum, item) => sum + parseFloat(item.price.amount) * item.quantity,
    0
  );
  // Desconto de kit agregado (vem de cartDiscountAllocations — agregação de
  // line.discountAllocations feita no cartStore.refreshCartDetails, Sprint 5.1).
  const kitDiscountTotal = cartDiscountAllocations.reduce(
    (sum, alloc) => sum + parseFloat(alloc.discountedAmount.amount),
    0
  );

  // Produtos com desconto = subtotal cheio (soma local) menos o desconto de kit.
  // NÃO usamos cartCost.subtotalAmount como fonte do número exibido: ele inclui a
  // variant fantasma de frete quando ela está no cart, o que causaria dupla
  // contagem do frete no TOTAL. A derivação local é robusta independente disso.
  const productsTotalWithDiscount = subtotal - kitDiscountTotal;

  // R53 (revisado Sprint 5.1): o TOTAL exibido na página é somatória LOCAL —
  // produtos (já com desconto de kit) + frete. NÃO usa cartCost.totalAmount do
  // Shopify porque (a) ele pode não incluir o frete (variant fantasma pode não
  // estar sincronizada no momento do fetch) e (b) ele já vem com o desconto do
  // CUPOM manual aplicado (ex: PIX5), que só deve aparecer no checkout Shopify.
  const displayTotal = productsTotalWithDiscount + activeShippingFeeCents / 100;

  const appliedDiscount = discountCodes.find((dc) => dc.applicable);
  const hasAppliedCoupon = !!appliedDiscount;

  const free = isFreeShipping(totalNonShippingItems);

  // R79: TOTAL com PIX precisa bater com o que a Shopify cobra de verdade — o
  // cupom PIX5 é um desconto de PEDIDO (ORDER), rateado pela Shopify entre
  // produtos e a linha de frete (variant fantasma). A conta local (percent
  // sobre a base) é só fallback para quando o cartCost ainda não reflete o
  // estado de frete atual (ver shopifyTotalReady abaixo).
  const pixApplied = discountCodes.some((dc) => dc.applicable && isPixCoupon(dc.code));
  const baseTotalCents = Math.round(displayTotal * 100);
  // Só confiamos no cartCost.totalAmount quando a linha de frete do Shopify Cart
  // já reflete o estado atual (free ⇔ sem linha; pago ⇔ com linha e valor calculado).
  const shopifyTotalReady =
    !!cartCost && shopifyHasShippingLine === !free && (free || activeShippingFeeCents > 0);
  const { pixTotalCents, pixDiscountCents } = computePixTotals(
    baseTotalCents,
    getPixCouponForCart(totalNonShippingItems).percent,
    shopifyTotalReady ? Math.round(parseFloat(cartCost!.totalAmount) * 100) : null
  );

  // R59 (substitui o antigo totalMatchesShopify): o hard-block valida o ESTADO DO FRETE
  // pela verdade do servidor — a linha de frete (variant fantasma) está no Shopify Cart?
  // Comparar subtotais quebrava porque os descontos de Kit são "Amount off products"
  // (DiscountProducts) e reduzem o subtotalAmount; nunca batia com o subtotal local cru,
  // travando o checkout justamente nas quantidades de kit (≥7).
  // - frete grátis (≥7): a linha de frete NÃO pode estar no cart
  // - frete pago (1-6): a linha de frete PRECISA estar no cart
  const freightStateOk = free ? !shopifyHasShippingLine : shopifyHasShippingLine;

  // Transientes (feedback explícito enquanto o Shopify Cart ainda não reflete o estado):
  const freightSyncingWhileFree = free && shopifyHasShippingLine; // removendo a linha
  const freightSyncingWhilePaid =
    !free && activeQuoteId !== null && !shopifyHasShippingLine; // adicionando a linha

  // canCheckout cobre 5 condições:
  // 1. Endereço entregável (SJC)
  // 2. Frete resolvido — grátis (≥7) ou quote Uber ativa
  // 3. Quantidade válida pela R56 (avulso < 7 ou múltiplos de 7)
  // 4. Estado do frete no Shopify Cart correto (R59) — imune a descontos
  // 5. Forma de pagamento escolhida (R105): sem ela, quem pagava no PIX perdia os 5%
  const canCheckout =
    deliveryCheck?.isDeliverable === true &&
    (free || activeQuoteId !== null) &&
    isQuantityValid &&
    freightStateOk &&
    paymentMethod !== null;

  useEffect(() => {
    syncCart();
    refreshCartDetails();
    reconcileDiscountsOnLoad();
  }, [syncCart, refreshCartDetails, reconcileDiscountsOnLoad]);

  useEffect(() => {
    refreshCartDetails();
  }, [discountCodes, refreshCartDetails]);

  // Evento de analytics: página do carrinho aberta (dispara uma vez no mount)
  useEffect(() => {
    analytics.carrinhoAberto({ itens: totalNonShippingItems, subtotal });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (freightSyncingWhilePaid) {
      console.warn(
        "[Carrinho] Quote Uber ativa mas a linha de frete ainda não está no Shopify Cart. " +
        "Estado transitório de sincronização; checkout bloqueado por segurança até a variant entrar.",
        { subtotal, activeShippingFeeCents, totalNonShippingItems }
      );
    }
  }, [freightSyncingWhilePaid, subtotal, activeShippingFeeCents, totalNonShippingItems]);

  const fetchSuggestions = useCallback(async () => {
    setLoadingSuggestions(true);
    try {
      const data = await storefrontApiRequest(PRODUCTS_QUERY, { first: 20, query: excludeInternalShipping() });
      if (data?.data?.products?.edges) {
        const cartVariantIds = new Set(items.map((i) => i.variantId));
        const filtered = data.data.products.edges.filter(
          (p: ShopifyProduct) =>
            !p.node.variants.edges.some((v) => cartVariantIds.has(v.node.id))
        );
        // Shuffle and take 4
        const shuffled = filtered.sort(() => Math.random() - 0.5);
        setSuggestions(shuffled.slice(0, 4));
      }
    } catch (err) {
      console.error("Failed to fetch suggestions:", err);
    } finally {
      setLoadingSuggestions(false);
    }
  }, [items]);

  useEffect(() => {
    fetchSuggestions();
  }, [fetchSuggestions]);

  const handleApplyCoupon = async () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return;
    setCouponError(null);
    setApplyingCoupon(true);
    try {
      const result = await applyDiscountCode(code);
      if (result.success && result.applicable) {
        analytics.cupomAplicado({ codigo: code });
        setCouponCode("");
        toast.success(`Cupom ${code} aplicado!`);
      } else if (result.success && !result.applicable) {
        setCouponError("Cupom inválido ou expirado");
        toast.error("Cupom inválido ou expirado");
      } else {
        setCouponError("Erro ao aplicar cupom. Tente novamente.");
        toast.error("Erro ao aplicar cupom");
      }
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    await removeDiscountCode();
    // Sem o desconto, PIX/VR/Alelo não pode continuar marcado: o cliente escolhe de novo.
    if (isPixLike(paymentMethod)) {
      clearPaymentMethod();
      setPaymentMethod(null);
    }
    toast.success("Cupom removido");
  };

  // Reusa a mesma derivação de método de entrega usada no checkout Shopify (attrs abaixo).
  const buildVrCheckoutInput = (): VrCheckoutInput | null => {
    const cartId = useCartStore.getState().cartId;
    if (!cartId || !selectedAddressId) return null;
    const isLalamove = activeQuoteId === "lalamove";
    const resolvedDeliveryMethod = isLalamove ? "lalamove" : getDeliveryMethod(totalNonShippingItems);
    return {
      cartId,
      selectedAddressId,
      deliveryMethod: resolvedDeliveryMethod,
      ...(isLalamove
        ? { deliveryLabel: LALAMOVE_METHOD_LABEL }
        : activeQuoteId
          ? { uberQuoteId: activeQuoteId }
          : {}),
    };
  };

  const vrCheckoutInput = buildVrCheckoutInput();

  // R104: última conferência antes de cobrar. Relê o carrinho NA SHOPIFY e só libera se a
  // quantidade, o frete (presença e VALOR) e o desconto de lá obedecem à regra. O que estiver
  // errado é corrigido e o cliente confere o novo total antes de tentar de novo (R105/R106).
  // Falha fechado: sem resposta, não libera.
  const verifyCartWithShopify = useCallback(async (): Promise<boolean> => {
    const cartId = useCartStore.getState().cartId;
    if (!cartId || !paymentMethod) return false;
    try {
      const cart = await fetchCartFull(cartId);
      if (!cart) throw new Error("carrinho não encontrado");
      const lines: ServerCartLine[] = cart.lines.edges.map((e: { node: ServerCartLine }) => e.node);
      const realCount = countServerMarmitas(lines);
      const shippingLines = lines.filter((l) => isShippingVariant(l.merchandise.id) && l.quantity > 0);
      const hasShippingLine = shippingLines.length > 0;
      // Frete pago: a falta ou o valor errado da linha é consertado logo abaixo (R106).
      const freightOk = isFreeShipping(realCount) ? !hasShippingLine : activeShippingFeeCents > 0;
      if (realCount > 0 && realCount === totalNonShippingItems && isValidKitQuantity(realCount) && freightOk) {
        // R106: a variant de frete é uma só para a loja toda; outro cliente cotando ao mesmo
        // tempo troca o preço dela. Confere se o valor na Shopify é o da cotação DESTE cliente.
        // Soma preço × quantidade: linha de frete duplicada também cai aqui.
        const serverFeeCents = shippingLines.reduce(
          (sum, l) => sum + Math.round(parseFloat(l.merchandise.price?.amount ?? "0") * 100) * l.quantity,
          0
        );
        if (!isFreeShipping(realCount) && serverFeeCents !== activeShippingFeeCents) {
          await repairShippingLine(activeShippingFeeCents, shippingLines.map((l) => l.id));
          await refreshCartDetails();
          toast.error("Atualizamos o valor do frete. Confira o total e toque de novo para pagar.");
          return false;
        }
        if (!discountMatchesMethod(paymentMethod, cart.discountCodes ?? [])) {
          if (isPixLike(paymentMethod)) {
            const result = await applyDiscountCode(getPixCouponForCart(realCount).code);
            toast.error(
              result.applicable
                ? "Aplicamos seu desconto de 5%. Confira o total e toque de novo para pagar."
                : "Não foi possível aplicar o desconto de 5%. Tente novamente."
            );
          } else {
            await removeDiscountCode();
            await refreshCartDetails();
            toast.error("O desconto de 5% vale para PIX, VR e Alelo. Confira o novo total e toque de novo para pagar.");
          }
          return false;
        }
        return true;
      }
      await refreshCartDetails();
      toast.error("Seu carrinho foi atualizado. Confira os pratos, a quantidade e o frete antes de finalizar.");
    } catch (err) {
      console.error("[Carrinho] conferência final do carrinho falhou:", err);
      toast.error("Não foi possível conferir seu carrinho. Tente novamente.");
    }
    return false;
  }, [totalNonShippingItems, refreshCartDetails, paymentMethod, activeShippingFeeCents, applyDiscountCode, removeDiscountCode]);

  // Prepara o cart (atributos, endereço, buyerIdentity) e devolve o checkoutUrl FRESCO.
  // Tudo fail-silent (R26). buyerIdentity amarra o pedido ao customer do login (R81);
  // o refresh vem por último porque a Shopify assina o checkoutUrl com o estado do cart (R80).
  const prepareCartForCheckout = useCallback(async () => {
    const cartId = useCartStore.getState().cartId;
    if (cartId) {
      // Item 5: activeQuoteId === "lalamove" é o sentinela do fallback fora do raio Uber.
      // Nesse caso o método é "lalamove" (não derivado por quantidade) e NÃO há uber_quote_id.
      const isLalamove = activeQuoteId === "lalamove";
      const resolvedDeliveryMethod = isLalamove
        ? "lalamove"
        : getDeliveryMethod(totalNonShippingItems);
      const attrs: Array<{ key: string; value: string }> = [
        { key: "delivery_method", value: resolvedDeliveryMethod },
        { key: "return_url", value: SITE_URL },
      ];
      if (isLalamove) {
        // Label legível pro Admin (note_attribute "Entrega Lalamove"); o sentinela não tem quote Uber.
        attrs.push({ key: "delivery_label", value: LALAMOVE_METHOD_LABEL });
      } else if (activeQuoteId) {
        attrs.push({ key: "uber_quote_id", value: activeQuoteId });
      }
      if (selectedAddressId) {
        attrs.push({ key: "selected_address_id", value: selectedAddressId });
      }
      await setCartAttributes(cartId, attrs).catch(() => {});
      const selectedAddress = addresses?.find((a) => a.id === selectedAddressId);
      if (selectedAddress) {
        await setCartDeliveryAddress(cartId, selectedAddress).catch(() => {});
      }
      // Telefone de contato do pedido: usa o do perfil e, se vazio, o do endereço
      // selecionado — garante que o pedido saia com um telefone para a entrega.
      await setCartBuyerIdentity(cartId, { email: user?.email, phone: profile?.phone || selectedAddress?.phone }).catch(() => {});
      await useCartStore.getState().refreshCartDetails().catch(() => {});
    }
    return useCartStore.getState().getCheckoutUrl();
  }, [activeQuoteId, totalNonShippingItems, selectedAddressId, addresses, user?.email, profile?.phone]);

  // Um toque por vez: dois consertos de frete ao mesmo tempo duplicariam a linha (R106).
  const handleCheckout = async () => {
    if (checkoutBusyRef.current) return;
    checkoutBusyRef.current = true;
    setVerifying(true);
    try {
      await runCheckout();
    } finally {
      checkoutBusyRef.current = false;
      setVerifying(false);
    }
  };

  const runCheckout = async () => {
    if (!user) {
      setPendingCheckout(true);
      setAuthDialogOpen(true);
      return;
    }
    // VR/Alelo abrem um diálogo na própria página: confere antes.
    if ((paymentMethod === "vr" || paymentMethod === "alelo") && !(await verifyCartWithShopify())) return;
    if (paymentMethod === "vr") {
      analytics.checkoutIniciado({
        itens: totalNonShippingItems,
        frete: free ? "gratis" : "pago",
        metodoEntrega: activeQuoteId === "lalamove" ? "lalamove" : getDeliveryMethod(totalNonShippingItems),
        metodoPagamento: "vr",
      });
      setVrDialogOpen(true);
      return;
    }
    if (paymentMethod === "alelo") {
      analytics.checkoutIniciado({
        itens: totalNonShippingItems,
        frete: free ? "gratis" : "pago",
        metodoEntrega: activeQuoteId === "lalamove" ? "lalamove" : getDeliveryMethod(totalNonShippingItems),
        metodoPagamento: "alelo",
      });
      setAleloDialogOpen(true);
      return;
    }
    // Em paralelo para não somar espera: window.open tardio é barrado pelo Safari.
    const [cartOk, checkoutUrl] = await Promise.all([verifyCartWithShopify(), prepareCartForCheckout()]);
    if (cartOk && checkoutUrl) {
      analytics.checkoutIniciado({
        itens: totalNonShippingItems,
        frete: free ? "gratis" : "pago",
        metodoEntrega: activeQuoteId === "lalamove" ? "lalamove" : getDeliveryMethod(totalNonShippingItems),
      });
      window.open(appendReturnToCheckoutUrl(checkoutUrl), "_blank");
    }
  };

  // Se usuário logou depois de clicar em "Ir para o Checkout", finaliza o fluxo automaticamente
  useEffect(() => {
    if (user && pendingCheckout) {
      setPendingCheckout(false);
      (async () => {
        if (!(await verifyCartWithShopify())) return;
        if (paymentMethod === "vr") {
          setVrDialogOpen(true);
          return;
        }
        if (paymentMethod === "alelo") {
          setAleloDialogOpen(true);
          return;
        }
        const checkoutUrl = await prepareCartForCheckout();
        if (checkoutUrl) {
          window.open(appendReturnToCheckoutUrl(checkoutUrl), "_blank");
        }
      })();
    }
  }, [user, pendingCheckout, prepareCartForCheckout, paymentMethod, verifyCartWithShopify]);

  const handleAddSuggestion = async (product: ShopifyProduct) => {
    const variant = product.node.variants.edges[0]?.node;
    if (!variant) return;
    await addItem({
      product,
      variantId: variant.id,
      variantTitle: variant.title,
      price: variant.price,
      quantity: 1,
      selectedOptions: variant.selectedOptions,
    });
  };

  const getCategoryEmoji = (product: ShopifyProduct) => {
    const type = product.node.productType?.toLowerCase() || "";
    const tags = product.node.tags?.map((t) => t.toLowerCase()) || [];
    if (tags.includes("vegano")) return "🌱 Vegano";
    if (type.includes("aves") || type.includes("suíno")) return "🍗 Aves & Suínos";
    if (type.includes("bovino")) return "🥩 Bovinos";
    if (type.includes("peixe") || type.includes("massa")) return "🐟 Peixes & Massas";
    return "🍽️ Prato";
  };

  const getBadge = (product: ShopifyProduct) => {
    const tags = product.node.tags?.map((t) => t.toLowerCase()) || [];
    if (tags.includes("mais-pedido")) return { label: "Mais pedido", color: "bg-[#d4a017] text-white" };
    if (tags.includes("low-carb")) return { label: "Low Carb", color: "bg-[#1e3a1e] text-white" };
    if (tags.includes("novo")) return { label: "Novo", color: "bg-[#e8e8e4] text-[#1a1a1a]" };
    return null;
  };

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#faf7f2]">
        <AnnouncementBar />
        <Header />
        <main className="container mx-auto px-4 py-16 text-center">
          <h1 className="font-['DM_Serif_Display'] text-3xl text-[#1a1a1a] mb-4">
            Meu Carrinho
          </h1>
          <p className="text-[#9b9b9b] mb-8">Seu carrinho está vazio 🛒</p>
          <Link
            to="/cardapio"
            className="inline-flex items-center gap-2 px-8 py-3 bg-[#1e3a1e] text-white rounded-[14px] text-sm font-bold hover:bg-[#1e3a1e]/90 transition-colors"
          >
            Ver cardápio
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf7f2]">
      <SEO
        title="Meu Carrinho | Jilo"
        description="Revise seus pratos, aplique cupom e calcule o frete antes de finalizar seu pedido Jilo."
        path="/carrinho"
      />
      <AnnouncementBar />
      <Header />

      <main className="container mx-auto px-4 pt-6 pb-16">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-1.5 text-sm text-[#9b9b9b] mb-6 font-sans">
          <Link to="/" className="hover:text-[#1a1a1a] transition-colors">
            Página Inicial
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-[#1a1a1a] font-medium">Meu Carrinho</span>
        </nav>

        {/* Title */}
        <div className="mb-8">
          <h1 className="font-['DM_Serif_Display'] text-3xl lg:text-4xl text-[#1a1a1a] mb-1">
            Meu Carrinho
          </h1>
          <p className="text-sm text-[#9b9b9b] font-sans">
            {totalItems} {totalItems === 1 ? "prato" : "pratos"} no seu carrinho.
            Revisão antes de finalizar.
          </p>
        </div>

        {/* Two-column layout */}
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Left Column — Cart Items */}
          <div className="flex-1">
            <FreeShippingProgress
              variant="page"
              totalNonShippingItems={totalNonShippingItems}
              className="mb-4"
            />

            {/* Cart Items Table */}
            <div className="bg-white rounded-2xl border border-[#e8e8e4] overflow-hidden mb-6">
              {/* Table Header */}
              <div className="hidden sm:grid grid-cols-[1fr_auto_auto] gap-4 px-6 py-3 border-b border-[#e8e8e4] text-xs text-[#9b9b9b] font-sans uppercase tracking-wider">
                <span>Produto</span>
                <span className="w-28 text-center">Qtd</span>
                <span className="w-24 text-right">Subtotal</span>
              </div>

              {/* Items */}
              {visibleItems.map((item) => {
                const itemTotal = parseFloat(item.price.amount) * item.quantity;
                const imageUrl =
                  item.product.node.images?.edges?.[0]?.node?.url;
                const description = item.product.node.description;

                return (
                  <div
                    key={item.variantId}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-4 px-6 py-5 border-b border-[#e8e8e4] last:border-b-0 items-center"
                  >
                    {/* Product Info */}
                    <div className="flex gap-4">
                      <Link
                        to={`/produto/${item.product.node.handle}`}
                        className="w-20 h-20 bg-[#f0efeb] rounded-xl overflow-hidden flex-shrink-0"
                      >
                        {imageUrl && (
                          <img
                            src={imageUrl}
                            alt={item.product.node.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </Link>
                      <div className="min-w-0">
                        <Link
                          to={`/produto/${item.product.node.handle}`}
                          className="text-sm font-semibold text-[#1a1a1a] hover:underline line-clamp-1 font-sans"
                        >
                          {item.product.node.title}
                        </Link>
                        <p className="text-xs text-[#1e3a1e] font-sans mt-0.5">
                          🥩 {item.product.node.productType || "Prato"}
                        </p>
                        {description && (
                          <p className="text-xs text-[#9b9b9b] font-sans mt-0.5 line-clamp-1">
                            {description}
                          </p>
                        )}
                        <p className="text-xs text-[#9b9b9b] font-sans mt-0.5">
                          R$ {parseFloat(item.price.amount).toFixed(2).replace(".", ",")} / un
                        </p>
                      </div>
                    </div>

                    {/* Quantity */}
                    <div className="flex items-center gap-3 sm:justify-center">
                      <div className="flex items-center border border-[#e8e8e4] rounded-lg">
                        <button
                          onClick={() =>
                            updateQuantity(
                              item.variantId,
                              Math.max(1, item.quantity - 1)
                            )
                          }
                          disabled={isLoading || item.quantity <= 1}
                          className="h-9 w-9 flex items-center justify-center hover:bg-[#f0efeb] transition-colors disabled:opacity-40 rounded-l-lg"
                        >
                          <Minus className="h-3.5 w-3.5 text-[#1a1a1a]" />
                        </button>
                        <span className="w-10 text-center text-sm font-semibold text-[#1a1a1a] border-x border-[#e8e8e4] h-9 flex items-center justify-center font-sans">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() =>
                            updateQuantity(item.variantId, item.quantity + 1)
                          }
                          disabled={isLoading}
                          className="h-9 w-9 flex items-center justify-center hover:bg-[#f0efeb] transition-colors disabled:opacity-40 rounded-r-lg"
                        >
                          <Plus className="h-3.5 w-3.5 text-[#1a1a1a]" />
                        </button>
                      </div>
                      <button
                        onClick={() => removeItem(item.variantId)}
                        disabled={isLoading}
                        className="text-xs text-[#d4a017] hover:text-[#b8891a] font-sans font-medium transition-colors disabled:opacity-40"
                      >
                        Remover
                      </button>
                    </div>

                    {/* Subtotal */}
                    <div className="text-right">
                      <p className="text-base font-bold text-[#1a1a1a] font-sans">
                        R$ {itemTotal.toFixed(2).replace(".", ",")}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Coupon */}
            {hasAppliedCoupon ? (
              <div className="bg-white rounded-2xl border border-[#1e3a1e]/20 p-4 mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#1e3a1e]/10 flex items-center justify-center">
                    <Tag className="h-4 w-4 text-[#1e3a1e]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1a1a1a] font-sans">
                      Cupom {appliedDiscount!.code} aplicado!
                    </p>
                    <p className="text-xs text-[#1e3a1e] font-sans">
                      Desconto será aplicado no checkout
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleRemoveCoupon}
                  className="text-xs text-[#d4a017] hover:text-[#b8891a] font-sans font-medium transition-colors"
                >
                  Remover
                </button>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#e8e8e4] p-4 mb-6">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Código do cupom"
                    className="flex-1 px-4 py-2.5 border border-[#e8e8e4] rounded-lg text-sm font-sans bg-transparent focus:outline-none focus:border-[#1e3a1e] transition-colors"
                    onKeyDown={(e) => e.key === "Enter" && handleApplyCoupon()}
                  />
                  <button
                    onClick={handleApplyCoupon}
                    disabled={applyingCoupon || !couponCode.trim()}
                    className="px-5 py-2.5 bg-[#1e3a1e] text-white rounded-lg text-sm font-semibold font-sans hover:bg-[#1e3a1e]/90 transition-colors disabled:opacity-50"
                  >
                    {applyingCoupon ? "Aplicando..." : "Aplicar"}
                  </button>
                </div>
                {couponError && (
                  <p className="text-xs text-red-500 mt-1 font-sans">{couponError}</p>
                )}
              </div>
            )}

            {/* Continue Shopping */}
            <Link
              to="/cardapio"
              className="inline-flex items-center gap-2 text-sm text-[#9b9b9b] hover:text-[#1a1a1a] font-sans transition-colors"
            >
              ← Continuar comprando
            </Link>
          </div>

          {/* Right Column — Order Summary */}
          <div className="lg:w-[380px] flex-shrink-0">
            <div className="bg-white rounded-2xl border border-[#e8e8e4] p-6 lg:sticky lg:top-24">
              <h2 className="font-['DM_Serif_Display'] text-xl text-[#1a1a1a] mb-5">
                Resumo do Pedido
              </h2>

              <BenefitsSummary className="mb-6" />

              {/* Delivery Address Selector */}
              <DeliveryAddressSelector
                onResult={(result) => setDeliveryCheck(result)}
                onAddressIdChange={(id) => setSelectedAddressId(id)}
                className="mb-4"
              />

              <ShippingMethodSelector
                totalNonShippingItems={totalNonShippingItems}
                deliveryCheck={deliveryCheck}
                onQuoteChange={(quoteId, feeCents) => {
                  setActiveQuoteId(quoteId);
                  setActiveShippingFeeCents(feeCents);
                }}
              />

              {/* Divider */}
              <div className="h-px bg-[#e8e8e4] mb-4" />

              {/* Price Breakdown */}
              <div className="space-y-2.5 mb-4 font-sans">
                {/* Subtotal */}
                <div className="flex justify-between text-sm">
                  <span className="text-[#1a1a1a]">Subtotal ({totalItems} {totalItems === 1 ? "prato" : "pratos"})</span>
                  <span className="font-semibold text-[#1a1a1a]">R$ {subtotal.toFixed(2).replace(".", ",")}</span>
                </div>

                {/* Desconto automático do Shopify */}
                {cartDiscountAllocations.length > 0 && cartDiscountAllocations.map((alloc, i) => (
                  <div key={i} className="flex justify-between text-sm">
                    <span className="text-[#1e3a1e]">{alloc.title || alloc.code || "Desconto de kit"}</span>
                    <span className="font-semibold text-[#1e3a1e]">-R$ {parseFloat(alloc.discountedAmount.amount).toFixed(2).replace(".", ",")}</span>
                  </div>
                ))}

                {/* Cupom manual */}
                {hasAppliedCoupon && (
                  <div className="flex justify-between text-sm">
                    <span className="text-[#1e3a1e]">
                      {pixApplied ? "Desconto PIX (5%)" : `Cupom ${appliedDiscount!.code}`}
                    </span>
                    <span className="font-semibold text-[#1e3a1e]">
                      {pixApplied
                        ? `-R$ ${(pixDiscountCents / 100).toFixed(2).replace(".", ",")}`
                        : "Aplicado ✓"}
                    </span>
                  </div>
                )}

                {/* Frete */}
                <div className="flex justify-between text-sm">
                  <span className="text-[#9b9b9b]">Frete</span>
                  <span className="font-semibold text-[#1a1a1a]">
                    {isFreeShipping(totalNonShippingItems)
                      ? <span className="text-[#1e3a1e]">Grátis</span>
                      : activeShippingFeeCents > 0
                        ? `R$ ${(activeShippingFeeCents / 100).toFixed(2).replace(".", ",")}`
                        : <span className="text-[#9b9b9b]">—</span>}
                  </span>
                </div>
              </div>

              {/* Divider */}
              <div className="h-px bg-[#e8e8e4] mb-4" />

              {/* Total */}
              <div className="flex justify-between items-baseline mb-1">
                <span className="text-lg font-bold text-[#1a1a1a] font-sans">TOTAL</span>
                {pixApplied && pixTotalCents > 0 ? (
                  <span className="flex flex-col items-end">
                    <span className="text-sm line-through text-[#9b9b9b] font-sans">
                      R$ {displayTotal.toFixed(2).replace(".", ",")}
                    </span>
                    <span className="text-2xl font-bold text-[#1e3a1e] font-sans">
                      R$ {(pixTotalCents / 100).toFixed(2).replace(".", ",")}
                    </span>
                  </span>
                ) : (
                  <span className="text-2xl font-bold text-[#1a1a1a] font-sans">
                    R$ {displayTotal.toFixed(2).replace(".", ",")}
                  </span>
                )}
              </div>
              {hasAppliedCoupon && (
                <p className="text-right text-xs mb-5 font-sans">
                  {pixApplied && pixTotalCents > 0 ? (
                    <span className="text-[#1e3a1e]">
                      Você economiza R$ {(pixDiscountCents / 100).toFixed(2).replace(".", ",")} pagando com PIX
                    </span>
                  ) : (
                    <span className="text-[#9b9b9b]">Seu cupom será aplicado no checkout</span>
                  )}
                </p>
              )}



              <KitQuantityNotice totalNonShippingItems={totalNonShippingItems} className="mb-4" />

              {/* Payment Method Selector */}
              <div className="mb-5">
                <PaymentMethodSelector
                  baseTotalCents={baseTotalCents}
                  pixTotalCents={pixTotalCents}
                  totalNonShippingItems={totalNonShippingItems}
                  value={paymentMethod}
                  onMethodChange={setPaymentMethod}
                />
              </div>

              {/* Checkout Button */}
              <button
                onClick={handleCheckout}
                disabled={items.length === 0 || isLoading || isSyncing || verifying || !canCheckout || vrDialogOpen || aleloDialogOpen}
                aria-busy={
                  isLoading ||
                  isSyncing ||
                  (!isFreeShipping(totalNonShippingItems) && !activeQuoteId) ||
                  freightSyncingWhilePaid ||
                  freightSyncingWhileFree
                }
                className="w-full h-14 bg-[#1e3a1e] text-white rounded-2xl font-bold text-base font-sans shadow-[0px_4px_20px_0px_rgba(30,58,30,0.28)] hover:bg-[#1e3a1e]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isLoading || isSyncing || verifying ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : !deliveryCheck ? (
                  "Selecione um endereço"
                ) : !deliveryCheck.isDeliverable ? (
                  "Endereço fora da cobertura"
                ) : !isQuantityValid ? (
                  "Complete seu kit de 7"
                ) : !isFreeShipping(totalNonShippingItems) && !activeQuoteId ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Calculando frete...
                  </>
                ) : freightSyncingWhilePaid ? (
                  // Quote Uber existe mas a variant fantasma ainda não entrou no Shopify Cart.
                  // Estado TRANSITÓRIO normal (~700ms-1.5s de latência da sincronização) — por isso
                  // mostramos loading explícito. Em falha real (ex: edge update-shipping-variant-price
                  // 401), o estado persiste como loading e o hard-block segue protegendo contra
                  // frete-zero (D1: loading infinito, sem timeout). NÃO adicionar timeout aqui.
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sincronizando frete...
                  </>
                ) : freightSyncingWhileFree ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Atualizando frete grátis…
                  </>
                ) : !paymentMethod ? (
                  "Escolha como quer pagar"
                ) : !user ? (
                  <>
                    Entrar para finalizar
                    <ChevronRight className="h-4 w-4" />
                  </>
                ) : paymentMethod === "vr" ? (
                  <>
                    Pagar com VR
                    <ChevronRight className="h-4 w-4" />
                  </>
                ) : paymentMethod === "alelo" ? (
                  <>
                    Pagar com Alelo
                    <ChevronRight className="h-4 w-4" />
                  </>
                ) : (
                  <>
                    Ir para o Checkout
                    <ChevronRight className="h-4 w-4" />
                  </>
                )}
              </button>

              {/* Trust Badges */}
              <div className="flex items-center justify-center gap-4 mt-4 text-xs text-[#9b9b9b] font-sans">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Compra 100% segura
                </span>
                <span className="flex items-center gap-1">
                  <Snowflake className="h-3.5 w-3.5" />
                  Entregue gelado
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Complete sua semana — Suggestions */}
        <section className="mt-16">
          <div className="mb-8">
            <h2 className="font-['DM_Serif_Display'] text-2xl lg:text-3xl text-[#1a1a1a] mb-1">
              Complete sua semana
            </h2>
            <p className="text-sm text-[#9b9b9b] font-sans">
              Pratos que combinam com o que você escolheu
            </p>
          </div>

          {loadingSuggestions ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[#1e3a1e]" />
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
              {suggestions.map((product) => {
                const variant = product.node.variants.edges[0]?.node;
                if (!variant) return null;
                const price = parseFloat(variant.price.amount);
                const compareAt = variant.compareAtPrice
                  ? parseFloat(variant.compareAtPrice.amount)
                  : null;
                const imageUrl =
                  product.node.images?.edges?.[0]?.node?.url;
                const badge = getBadge(product);

                return (
                  <div
                    key={product.node.id}
                    className="bg-white rounded-2xl border border-[#e8e8e4] overflow-hidden group"
                  >
                    {/* Image */}
                    <Link
                      to={`/produto/${product.node.handle}`}
                      className="block relative aspect-square overflow-hidden"
                    >
                      {imageUrl && (
                        <img
                          src={imageUrl}
                          alt={product.node.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                      {badge && (
                        <span
                          className={`absolute top-3 left-3 px-2.5 py-1 ${badge.color} rounded-full text-[10px] font-bold`}
                        >
                          {badge.label}
                        </span>
                      )}
                    </Link>

                    {/* Info */}
                    <div className="p-4">
                      <Link
                        to={`/produto/${product.node.handle}`}
                        className="block"
                      >
                        <h3 className="text-sm font-semibold text-[#1a1a1a] font-sans line-clamp-1 mb-1">
                          {product.node.title}
                        </h3>
                      </Link>
                      <p className="text-[11px] text-[#1e3a1e] font-sans mb-2">
                        {getCategoryEmoji(product)}
                      </p>

                      {/* Price */}
                      <div className="mb-3">
                        {compareAt && compareAt > price && (
                          <p className="text-xs text-[#9b9b9b] line-through font-sans">
                            R$ {compareAt.toFixed(2).replace(".", ",")}
                          </p>
                        )}
                        <p className="text-base font-bold text-[#1a1a1a] font-sans">
                          R$ {price.toFixed(2).replace(".", ",")}
                        </p>
                      </div>

                      {/* Add Button */}
                      <button
                        onClick={() => handleAddSuggestion(product)}
                        disabled={isLoading || !variant.availableForSale}
                        className="w-full py-2.5 bg-[#1e3a1e] text-white rounded-xl text-xs font-bold font-sans hover:bg-[#1e3a1e]/90 transition-colors disabled:opacity-50"
                      >
                        {variant.availableForSale ? "+ ADICIONAR" : "ESGOTADO"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {vrCheckoutInput && (
          <VrCardDialog open={vrDialogOpen} onOpenChange={setVrDialogOpen} checkout={vrCheckoutInput} />
        )}
        {vrCheckoutInput && (
          <AleloCardDialog open={aleloDialogOpen} onOpenChange={setAleloDialogOpen} checkout={vrCheckoutInput} />
        )}

        <AuthDialog
          open={authDialogOpen}
          onOpenChange={(open) => {
            setAuthDialogOpen(open);
            if (!open && !user) {
              // Usuário fechou o modal sem logar — cancela o pending checkout
              setPendingCheckout(false);
            }
          }}
          initialMode="login"
        />
      </main>

      <Footer />
    </div>
  );
};

export default Carrinho;
