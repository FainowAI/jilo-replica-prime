import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { ShoppingCart, Minus, Plus, Trash2, Loader2, ArrowLeft, Truck } from "lucide-react";
import { useCartStore } from "@/stores/cartStore";
import PixCallout from "@/components/PixCallout";
import KitQuantityNotice from "@/components/KitQuantityNotice";
import { FreeShippingProgress } from "@/components/FreeShippingProgress";
import { isFreeShipping, SHIPPING_FREE_THRESHOLD, DELIVERY_PROMISE_LABEL } from "@/config/shipping";
import { useNonShippingTotalItems, useVisibleCartItems } from "@/hooks/useNonShippingTotalItems";
import { analytics } from "@/analytics/events";

const formatBRL = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const CartDrawer = () => {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const { items, isLoading, isSyncing, updateQuantity, removeItem, getCheckoutUrl, syncCart, reconcileDiscountsOnLoad, cartDiscountAllocations } = useCartStore();
  const totalNonShippingItems = useNonShippingTotalItems();
  const visibleItems = useVisibleCartItems();
  const totalItems = totalNonShippingItems;
  const subtotal = visibleItems.reduce(
    (sum, item) => sum + parseFloat(item.price.amount) * item.quantity,
    0
  );
  // Desconto de kit agregado — mesmo cálculo do /carrinho (Carrinho.tsx): soma
  // TODAS as cartDiscountAllocations e subtrai do subtotal cru. O "Total estimado"
  // do drawer NÃO inclui frete (exibido à parte como "Grátis"/"Calculado no carrinho").
  const kitDiscountTotal = cartDiscountAllocations.reduce(
    (sum, alloc) => sum + parseFloat(alloc.discountedAmount.amount),
    0
  );
  const totalWithDiscount = subtotal - kitDiscountTotal;
  const isFree = isFreeShipping(totalNonShippingItems);
  const itemsRemaining = SHIPPING_FREE_THRESHOLD - totalNonShippingItems;

  useEffect(() => {
    if (isOpen) {
      analytics.carrinhoAberto({ itens: totalNonShippingItems, subtotal });
      syncCart();
      reconcileDiscountsOnLoad();
    }
  }, [isOpen, syncCart, reconcileDiscountsOnLoad]);

  const handleCheckout = () => {
    setIsOpen(false);
    navigate('/carrinho');
  };

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <button aria-label={`Abrir carrinho (${totalItems} ${totalItems === 1 ? 'item' : 'itens'})`} className="relative p-2 hover:opacity-70 transition-opacity">
          <ShoppingCart className="h-5 w-5" />
          {totalItems > 0 && (
            <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-accent text-accent-foreground text-[10px] flex items-center justify-center font-bold">
              {totalItems}
            </span>
          )}
        </button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-[420px] flex flex-col h-full p-0 bg-white border-l border-[#e8e8e4]">
        {/* Header */}
        <div className="border-b border-[#e8e8e4] px-5 py-4 flex items-center justify-between">
          <button
            onClick={() => setIsOpen(false)}
            className="flex items-center gap-1.5 text-[#9b9b9b] hover:text-[#1a1a1a] transition-colors text-[13px]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Continuar comprando</span>
          </button>
          <h2 className="font-['DM_Serif_Display'] text-lg text-[#1a1a1a]">Meu Carrinho</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#9b9b9b]">{totalItems} {totalItems === 1 ? 'item' : 'itens'}</span>
            <button
              onClick={() => setIsOpen(false)}
              aria-label="Fechar carrinho"
              className="p-1 hover:bg-[#f0efeb] rounded transition-colors"
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="text-[#1a1a1a]" aria-hidden="true">
                <path d="M15 5L5 15M5 5L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-5 bg-[#faf7f2]">
            <ShoppingCart className="h-16 w-16 text-[#9b9b9b] mb-4" />
            <p className="text-[#9b9b9b] text-sm mb-6">Seu carrinho está vazio 🛒</p>
            <a
              href="/#cardapio"
              onClick={() => setIsOpen(false)}
              className="px-6 py-3 bg-[#1e3a1e] text-white rounded-[14px] text-sm font-semibold hover:bg-[#1e3a1e]/90 transition-colors"
            >
              Ver cardápio
            </a>
          </div>
        ) : (
          <>
            {/* Progresso até o frete grátis (topo) */}
            <div className="bg-[#faf7f2] px-5 pt-3">
              <FreeShippingProgress variant="drawer" totalNonShippingItems={totalNonShippingItems} />
            </div>

            {/* Free Shipping */}
            <div className="bg-[#faf7f2] px-5 pt-3 pb-4">
              <div className="flex items-center gap-2 px-4 py-2 bg-[#1e3a1e]/5 rounded-lg mb-3">
                <Truck className="h-4 w-4 text-[#1e3a1e]" />
                <p className="text-xs text-[#1e3a1e] font-sans font-medium">
                  {isFree
                    ? `Frete grátis pela frota Jilo. ${DELIVERY_PROMISE_LABEL}.`
                    : `Frete grátis a partir de ${SHIPPING_FREE_THRESHOLD} marmitas (faltam ${itemsRemaining}). ${DELIVERY_PROMISE_LABEL}.`}
                </p>
              </div>
            </div>

            <div className="px-5 pb-2">
              <KitQuantityNotice
                totalNonShippingItems={totalNonShippingItems}
                variant="inline"
                onNavigate={() => setIsOpen(false)}
              />
            </div>

            {/* Items List */}
            <div className="flex-1 overflow-y-auto px-5 pt-4 pb-3">
              <div className="space-y-3">
                {visibleItems.map((item) => {
                  const itemTotal = parseFloat(item.price.amount) * item.quantity;
                  const imageUrl = item.product.node.images?.edges?.[0]?.node?.url;
                  const optionLabels = item.selectedOptions.filter(o => o.value !== "Default Title").map(o => o.value);

                  return (
                    <div key={item.variantId} className="flex gap-3">
                      {/* Product Image */}
                      <div className="w-20 h-20 bg-[#f0efeb] rounded-[10px] overflow-hidden flex-shrink-0">
                        {imageUrl && (
                          <img
                            src={imageUrl}
                            alt={item.product.node.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>

                      {/* Product Info */}
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-semibold text-[#1a1a1a] leading-[18.2px] mb-0.5 line-clamp-2">
                          {item.product.node.title}
                        </h4>
                        {optionLabels.length > 0 && (
                          <p className="text-xs text-[#9b9b9b] leading-3 mb-0.5">
                            {optionLabels.join(' • ')}
                          </p>
                        )}
                        <p className="text-[11px] italic text-[#b0aea8] leading-[14.3px] mb-0.5">
                          R$ {formatBRL(parseFloat(item.price.amount))} / un
                        </p>
                      </div>

                      {/* Quantity & Price */}
                      <div className="flex flex-col items-end gap-2">
                        {/* Quantity Stepper */}
                        <div className="flex items-center border border-[#e8e8e4] rounded-full px-0.5 h-8">
                          <button
                            onClick={() => updateQuantity(item.variantId, Math.max(1, item.quantity - 1))}
                            disabled={isLoading || item.quantity <= 1}
                            aria-label={`Diminuir quantidade de ${item.product.node.title}`}
                            className="h-8 w-8 flex items-center justify-center hover:bg-[#f0efeb] rounded-full transition-colors disabled:opacity-50"
                          >
                            <Minus className="h-3 w-3 text-[#1a1a1a]" />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold text-[#1a1a1a]">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                            disabled={isLoading}
                            aria-label={`Aumentar quantidade de ${item.product.node.title}`}
                            className="h-8 w-8 flex items-center justify-center hover:bg-[#f0efeb] rounded-full transition-colors disabled:opacity-50"
                          >
                            <Plus className="h-3 w-3 text-[#1a1a1a]" />
                          </button>
                        </div>

                        {/* Item Total Price */}
                        <p className="text-sm font-semibold text-[#1e3a1e]">
                          R$ {formatBRL(itemTotal)}
                        </p>

                        {/* Remove Button */}
                        <button
                          onClick={() => removeItem(item.variantId)}
                          disabled={isLoading}
                          aria-label={`Remover ${item.product.node.title} do carrinho`}
                          className="h-[19px] w-[19px] flex items-center justify-center hover:bg-[#f0efeb] rounded transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[#9b9b9b]" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Order Summary Footer */}
            <div className="border-t border-[#e8e8e4] bg-white px-5 pt-4 pb-5 shadow-[0px_-4px_16px_0px_rgba(0,0,0,0.06)]">
              {/* Summary Details */}
              <div className="space-y-2 mb-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-[#1a1a1a]">Subtotal ({totalItems} {totalItems === 1 ? 'prato' : 'pratos'})</span>
                  <span className="text-sm font-semibold text-[#1a1a1a]">R$ {formatBRL(subtotal)}</span>
                </div>
                {cartDiscountAllocations.length > 0 && cartDiscountAllocations.map((alloc, i) => (
                  <div key={i} className="flex justify-between items-center">
                    <span className="text-xs text-[#1e3a1e] font-sans font-medium">
                      {alloc.title || alloc.code || "Desconto de kit"}
                    </span>
                    <span className="text-xs font-semibold text-[#1e3a1e]">
                      -R$ {formatBRL(parseFloat(alloc.discountedAmount.amount))}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between items-center">
                  <span className="text-[13px] text-[#9b9b9b]">Frete</span>
                  <span className="text-[13px] font-semibold text-[#1e3a1e]">
                    {isFree ? "Grátis" : "Calculado no carrinho"}
                  </span>
                </div>
              </div>

              {/* Divider */}
              <div className="h-px bg-[#e8e8e4] my-3" />

              {/* Total */}
              <div className="flex justify-between items-center mb-3">
                <span className="text-base font-bold text-[#1a1a1a]">Total estimado</span>
                <span className="text-base font-bold text-[#1a1a1a]">R$ {formatBRL(totalWithDiscount)}</span>
              </div>

              <PixCallout variant="card" className="mb-3" />

              {/* Checkout Button */}
              <button
                onClick={handleCheckout}
                disabled={items.length === 0 || isLoading || isSyncing}
                className="w-full h-[52px] bg-[#1e3a1e] text-[#faf7f2] rounded-[14px] font-bold text-[15px] shadow-[0px_4px_20px_0px_rgba(30,58,30,0.28)] hover:bg-[#1e3a1e]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isLoading || isSyncing ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <span>Finalizar Compra</span>
                    <span className="opacity-60">→</span>
                    <span>R$ {formatBRL(totalWithDiscount)}</span>
                  </>
                )}
              </button>

              {/* Payment Note */}
              <p className="text-center text-xs text-[#9b9b9b] mt-3">
                ✅ Aceita Pix e Cartão
              </p>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};
