import { SHIPPING_VARIANT_ID } from "@/config/shipping";
import { updateShippingVariantPrice } from "@/lib/uberDirect";
import { useCartStore } from "@/stores/cartStore";
import type { ShopifyProduct } from "@/lib/shopify";

/** Mock mínimo da variant fantasma: o produto é interno e não vem de query. */
function buildShippingVariantProduct(feeCents: number): ShopifyProduct {
  const priceReais = (feeCents / 100).toFixed(2);
  return {
    node: {
      id: "shipping-product-mock",
      title: "Frete Uber Direct",
      description: "Frete cobrado via Uber Direct",
      handle: "frete-uber-direct",
      productType: "Shipping",
      tags: ["__internal_shipping"],
      priceRange: {
        minVariantPrice: { amount: priceReais, currencyCode: "BRL" },
      },
      images: { edges: [] },
      variants: { edges: [] },
      options: [],
    },
  };
}

/**
 * Põe o preço na variant fantasma e a linha de frete no carrinho. O `addItem` detecta a
 * variant de frete e faz REPLACE atômico com quantity=1 (R50). No Lalamove só muda o preço.
 */
export async function syncShippingLine(feeCents: number): Promise<void> {
  if (!SHIPPING_VARIANT_ID) return;
  await updateShippingVariantPrice(feeCents);
  await useCartStore.getState().addItem({
    product: buildShippingVariantProduct(feeCents),
    variantId: SHIPPING_VARIANT_ID,
    variantTitle: "Default",
    price: { amount: (feeCents / 100).toFixed(2), currencyCode: "BRL" },
    quantity: 1,
    selectedOptions: [],
  });
}
