import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SHIPPING_FREE_THRESHOLD } from "../_shared/shipping-constants.ts";
import { getShopifyAdminToken, forceRefreshShopifyAdminToken } from "../_shared/shopify-admin-auth.ts";
import { mapFinancialStatus } from "../_shared/order-status-map.ts";
import { resolveOrderPaymentMethod } from "../_shared/order-payment-method.ts";
import { readRawBody, verifyShopifyHmac } from "../_shared/shopify-webhook-body.ts";
import { firstValidPhoneE164 } from "../_shared/phone.ts";

const SHOPIFY_SHIPPING_VARIANT_GID = Deno.env.get("SHOPIFY_SHIPPING_VARIANT_ID") ?? "";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Webhooks registrados por app (register-shopify-webhooks) sao assinados pela Shopify com o
// CLIENT SECRET do app. SHOPIFY_WEBHOOK_SECRET (se definido) tem precedencia; senao usa o
// client secret. Achado 2026-09-14: com o secret ausente, o codigo antigo PULAVA o HMAC e
// aceitava qualquer POST (pedido forjado -> despacho Uber). Agora falha fechado.
const SHOPIFY_WEBHOOK_SECRET =
  Deno.env.get("SHOPIFY_WEBHOOK_SECRET") || Deno.env.get("SHOPIFY_CLIENT_SECRET") || "";
const SHOPIFY_STORE_DOMAIN = Deno.env.get("SHOPIFY_STORE_DOMAIN")!;
const SHOPIFY_API_VERSION = Deno.env.get("SHOPIFY_API_VERSION") ?? "2025-10";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

function extractOrderData(payload: any) {
  const totalCents = Math.round(parseFloat(payload.total_price || "0") * 100);
  const subtotalCents = Math.round(parseFloat(payload.subtotal_price || "0") * 100);
  const discountCents = Math.round(
    (payload.total_discounts ? parseFloat(payload.total_discounts) : 0) * 100
  );
  const shippingCents = Math.round(
    (payload.total_shipping_price_set?.shop_money?.amount
      ? parseFloat(payload.total_shipping_price_set.shop_money.amount)
      : 0) * 100
  );

  const lineItems = (payload.line_items || []).map((item: any) => ({
    title: item.title,
    variant_id: item.variant_id?.toString(),
    quantity: item.quantity,
    price_cents: Math.round(parseFloat(item.price || "0") * 100),
  }));

  const discountCode = payload.discount_codes?.[0]?.code || null;
  // Pedido pago fora da Shopify pelo vr-checkout (EAP pagamento-vr) chega como draft order
  // completado, sem gateway real. A marca confiável é a TAG "vr": tags só entram pela Admin
  // API (o cliente não forja via Storefront), diferente de note_attributes (auditoria B1).
  // Mesma regra para Cielo e Getnet Pix. Precedência: vr > alelo > getnet-pix > gateway —
  // esses fluxos nunca marcam o mesmo pedido; só staff edita tags (security.md B1).
  const paymentMethod = resolveOrderPaymentMethod(payload.tags, payload.payment_gateway_names);

  const { status, payment_status } = mapFinancialStatus(payload.financial_status, payload.cancelled_at);

  return {
    shopify_order_id: payload.admin_graphql_api_id || `gid://shopify/Order/${payload.id}`,
    shopify_order_number: payload.name || `#${payload.order_number}`,
    customer_email: payload.email || payload.customer?.email || "unknown@email.com",
    customer_name: payload.customer
      ? `${payload.customer.first_name || ""} ${payload.customer.last_name || ""}`.trim()
      : null,
    customer_phone: payload.customer?.phone || payload.shipping_address?.phone || null,
    status,
    payment_method: paymentMethod,
    payment_status,
    subtotal_cents: subtotalCents,
    discount_cents: discountCents,
    shipping_cents: shippingCents,
    total_cents: totalCents,
    coupon_code: discountCode,
    line_items: lineItems,
    shipping_address: payload.shipping_address || null,
    notes: payload.note || null,
    shopify_checkout_token: payload.checkout_token || null,
  };
}

function getShippingVariantNumericId(): string | null {
  if (!SHOPIFY_SHIPPING_VARIANT_GID) return null;
  return SHOPIFY_SHIPPING_VARIANT_GID.split("/").pop() ?? null;
}

function extractDeliveryAttributes(payload: any): {
  uber_quote_id: string | null;
  delivery_method_hint: string | null;
} {
  const noteAttributes = payload.note_attributes ?? [];
  const findAttr = (name: string): string | null => {
    const attr = noteAttributes.find((a: { name: string; value: string }) => a.name === name);
    return attr?.value ?? null;
  };
  return {
    uber_quote_id: findAttr("uber_quote_id"),
    delivery_method_hint: findAttr("delivery_method"),
  };
}

function extractSelectedAddressId(payload: any): string | null {
  const noteAttributes = payload.note_attributes ?? [];
  const attr = noteAttributes.find(
    (a: { name: string; value: string }) => a.name === "selected_address_id"
  );
  return attr?.value ?? null;
}

// Path B: produtos requiresShipping:false → Shopify não coleta endereço no checkout.
// O endereço real vem do Supabase via selected_address_id (note_attribute).
async function resolveShippingAddress(payload: any): Promise<Record<string, unknown> | null> {
  if (payload.shipping_address) return payload.shipping_address;

  const selectedAddressId = extractSelectedAddressId(payload);
  if (!selectedAddressId) return null;

  const { data: addr } = await supabase
    .from("addresses")
    .select("recipient_name, cep, street, number, complement, neighborhood, city, state, phone")
    .eq("id", selectedAddressId)
    .maybeSingle();

  if (!addr) {
    console.log("resolveShippingAddress: selected_address_id não encontrado em addresses");
    return null;
  }

  const recipientName = (addr.recipient_name ?? "").trim();
  const spaceIdx = recipientName.indexOf(" ");
  const firstName = recipientName ? (spaceIdx === -1 ? recipientName : recipientName.slice(0, spaceIdx)) : null;
  const lastName = recipientName && spaceIdx !== -1 ? recipientName.slice(spaceIdx + 1).trim() : null;

  console.log("resolveShippingAddress: endereço resolvido a partir do Supabase");

  return {
    address1: [addr.street, addr.number].filter(Boolean).join(", "),
    address2: [addr.complement, addr.neighborhood]
      .map((s: string | null) => s?.trim())
      .filter(Boolean)
      .join(" - "),
    city: addr.city,
    province: addr.state.trim().toUpperCase(),
    province_code: addr.state.trim().toUpperCase(),
    zip: addr.cep,
    country: "Brazil",
    country_code: "BR",
    first_name: firstName,
    last_name: lastName,
    name: addr.recipient_name,
    // Telefone do endereço (com DDD); endereço antigo sem telefone cai no de quem comprou.
    // A Shopify RECUSA o endereço de entrega sem telefone (R107).
    phone: firstValidPhoneE164(
      addr.phone,
      payload.billing_address?.phone,
      payload.phone,
      payload.customer?.phone
    ),
  };
}

function calculateNonShippingItemsTotal(lineItems: any[]): number {
  const shippingNumericId = getShippingVariantNumericId();
  return lineItems
    .filter((item) => {
      if (!shippingNumericId) return true;
      return String(item.variant_id) !== shippingNumericId;
    })
    .reduce((sum, item) => sum + (item.quantity ?? 0), 0);
}

function findShippingFeeCents(lineItems: any[]): number {
  const shippingNumericId = getShippingVariantNumericId();
  if (!shippingNumericId) return 0;
  const shippingItem = lineItems.find(
    (item) => String(item.variant_id) === shippingNumericId
  );
  if (!shippingItem) return 0;
  const unitCents = Math.round(parseFloat(shippingItem.price ?? "0") * 100);
  return unitCents * (shippingItem.quantity ?? 1);
}

function extractOrderItems(payload: any): any[] {
  const shippingNumericId = getShippingVariantNumericId();
  const lineItems = payload.line_items ?? [];
  return lineItems
    .filter((item: any) => {
      if (!shippingNumericId) return true;
      return String(item.variant_id) !== shippingNumericId; // exclui a variant fantasma de frete
    })
    .map((item: any) => {
      const qty = item.quantity ?? 1;
      const unitCents = Math.round(parseFloat(item.price ?? "0") * 100);
      // properties do Shopify vêm como array [{name,value}] — normaliza p/ objeto jsonb
      const props = Array.isArray(item.properties)
        ? item.properties.reduce((acc: Record<string, unknown>, p: any) => {
            if (p && typeof p.name === "string") acc[p.name] = p.value;
            return acc;
          }, {})
        : {};
      return {
        shopify_line_item_id: item.id?.toString() ?? null,
        shopify_variant_id: item.variant_id?.toString() ?? null,
        shopify_product_id: item.product_id?.toString() ?? null,
        product_handle: null, // REST order payload não traz handle
        product_title: item.title || "Item",
        variant_title: item.variant_title ?? null,
        quantity: qty,
        unit_price_cents: Math.max(0, unitCents),
        line_total_cents: Math.max(0, unitCents * qty),
        properties: props,
      };
    })
    .filter((row: any) => row.quantity > 0); // order_items_quantity_check exige quantity > 0
}

async function syncOrderItems(orderId: string, payload: any): Promise<void> {
  const items = extractOrderItems(payload).map((it) => ({ ...it, order_id: orderId }));
  // limpa itens antigos desse pedido antes de reinserir (idempotência)
  await supabase.from("order_items").delete().eq("order_id", orderId);
  if (items.length > 0) {
    const { error } = await supabase.from("order_items").insert(items);
    if (error) console.error("Failed to insert order_items:", error);
  }
}

/**
 * Faz POST GraphQL para Shopify Admin API com retry automático em 401.
 * Token revogado server-side dispara force refresh + retry uma vez.
 */
async function callShopifyAdmin(payload: object, isRetry = false): Promise<Response> {
  const token = isRetry
    ? await forceRefreshShopifyAdminToken()
    : await getShopifyAdminToken();

  const res = await fetch(
    `https://${SHOPIFY_STORE_DOMAIN}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": token,
      },
      body: JSON.stringify(payload),
    }
  );

  if (res.status === 401 && !isRetry) {
    console.warn("[shopify-webhook-receiver] Got 401, forcing token refresh and retrying");
    return callShopifyAdmin(payload, true);
  }

  return res;
}

const ORDER_UPDATE_MUTATION = `
  mutation orderUpdate($input: OrderInput!) {
    orderUpdate(input: $input) {
      order { id }
      userErrors { field message }
    }
  }
`;

// Preenche o campo nativo "Endereço de entrega" do pedido no Admin Shopify quando
// o endereço veio do Supabase (Path B — produtos requiresShipping:false não coletam
// endereço no checkout). FAIL-SOFT: nunca lança, nunca loga PII.
async function setShopifyOrderShippingAddress(
  orderGid: string,
  addr: Record<string, unknown>
): Promise<void> {
  if (!orderGid || !addr) return;

  try {
    const shippingAddress: Record<string, unknown> = {
      firstName: addr.first_name ?? null,
      lastName: addr.last_name ?? null,
      address1: addr.address1 ?? null,
      city: addr.city ?? null,
      provinceCode: addr.province_code ?? null,
      zip: addr.zip ?? null,
      countryCode: addr.country_code ?? null,
    };
    if (addr.address2) shippingAddress.address2 = addr.address2;
    // R107: sem telefone a Shopify devolve userErrors [shippingAddress, phone] e o pedido
    // fica sem endereço de entrega (foi o que aconteceu do #1072 ao #1095).
    if (addr.phone) shippingAddress.phone = addr.phone;

    const res = await callShopifyAdmin({
      query: ORDER_UPDATE_MUTATION,
      variables: { input: { id: orderGid, shippingAddress } },
    });

    if (!res.ok) {
      console.error("[shopify-webhook-receiver] orderUpdate HTTP error:", res.status);
      return;
    }

    const data = await res.json();
    const userErrors = data?.data?.orderUpdate?.userErrors ?? [];
    if (userErrors.length > 0) {
      console.error(
        "[shopify-webhook-receiver] orderUpdate userErrors:",
        JSON.stringify(userErrors.map((e: { field?: string[] }) => e.field))
      );
      return;
    }

    console.log("[shopify-webhook-receiver] orderUpdate shippingAddress: sucesso");
  } catch (err) {
    console.error("[shopify-webhook-receiver] setShopifyOrderShippingAddress threw");
  }
}

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const body = await readRawBody(req);
  const hmacHeader = req.headers.get("x-shopify-hmac-sha256") || "";
  const topic = req.headers.get("x-shopify-topic") || "";

  // Validate HMAC — fail-closed: sem secret configurado, recusa tudo.
  if (!SHOPIFY_WEBHOOK_SECRET) {
    console.error("[shopify-webhook-receiver] SHOPIFY_WEBHOOK_SECRET/SHOPIFY_CLIENT_SECRET ausentes — recusando webhook");
    return new Response("Unauthorized", { status: 401 });
  }
  const valid = await verifyShopifyHmac(body, hmacHeader, SHOPIFY_WEBHOOK_SECRET);
  if (!valid) {
    console.error("Invalid HMAC signature");
    return new Response("Unauthorized", { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(body);
  } catch {
    console.error("[shopify-webhook-receiver] JSON inválido com HMAC válido");
    return new Response(JSON.stringify({ status: "bad_json" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  // orders/updated dispara várias vezes por pedido: a chave inclui updated_at para não
  // descartar as atualizações seguintes como duplicata.
  const baseId = payload.id?.toString() || payload.admin_graphql_api_id || "unknown";
  const externalId =
    topic === "orders/updated" && payload.updated_at ? `${baseId}:${payload.updated_at}` : baseId;

  try {
    // Idempotency check
    const { data: existing } = await supabase
      .from("webhook_events")
      .select("id")
      .eq("source", "shopify")
      .eq("event_type", topic)
      .eq("external_id", externalId)
      .maybeSingle();

    if (existing) {
      console.log(`Duplicate webhook: ${topic} ${externalId}`);
      return new Response(JSON.stringify({ status: "duplicate" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Log webhook event
    await supabase.from("webhook_events").insert({
      source: "shopify",
      event_type: topic,
      external_id: externalId,
      payload: payload,
    });

    // Process by topic
    if (topic === "orders/create") {
      const orderData = extractOrderData(payload);
      if (!orderData.shipping_address) {
        orderData.shipping_address = await resolveShippingAddress(payload);
      }
      const { data: createdOrder, error: createErr } = await supabase
        .from("orders")
        .upsert(orderData, { onConflict: "shopify_order_id" })
        .select("id")
        .maybeSingle();
      if (createErr) console.error("Failed to upsert order on create event:", createErr);
      if (createdOrder?.id) {
        await syncOrderItems(createdOrder.id, payload);
      }
    } else if (topic === "orders/paid") {
      const lineItems = payload.line_items ?? [];

      const totalNonShippingItems = calculateNonShippingItemsTotal(lineItems);
      const { uber_quote_id, delivery_method_hint } = extractDeliveryAttributes(payload);

      const deliveryMethod: "uber_direct" | "jilo_own" | "lalamove" =
        delivery_method_hint === "lalamove"
          ? "lalamove"
          : totalNonShippingItems >= SHIPPING_FREE_THRESHOLD
            ? "jilo_own"
            : "uber_direct";
      const shippingFeeCents = findShippingFeeCents(lineItems);
      const initialDeliveryStatus =
        deliveryMethod === "uber_direct" ? "pending_dispatch"
        : deliveryMethod === "lalamove"  ? "lalamove_pending"
        : "jilo_pending"; // jilo_own

      const baseOrderData = extractOrderData(payload);
      if (!baseOrderData.shipping_address) {
        baseOrderData.shipping_address = await resolveShippingAddress(payload);
      }
      const { data: updatedOrder, error: updateErr } = await supabase
        .from("orders")
        .upsert(
          {
            ...baseOrderData,
            payment_status: "paid",
            status: "paid",
            delivery_method: deliveryMethod,
            uber_quote_id,
            shipping_fee_cents: shippingFeeCents,
            delivery_status: initialDeliveryStatus,
          },
          { onConflict: "shopify_order_id" }
        )
        .select("id")
        .maybeSingle();

      if (updateErr) {
        console.error("Failed to update order on paid event:", updateErr);
      }

      // Endereço resolvido via Supabase (Path B) não aparece nativamente no pedido
      // Shopify — preenche via Admin API orderUpdate. Fail-soft, não bloqueia o fluxo.
      if (!payload.shipping_address && baseOrderData.shipping_address) {
        await setShopifyOrderShippingAddress(
          baseOrderData.shopify_order_id,
          baseOrderData.shipping_address as Record<string, unknown>
        );
      }

      // Sincroniza order_items (cobre o caso de paid criar a linha antes de create chegar)
      if (updatedOrder?.id) {
        await syncOrderItems(updatedOrder.id, payload);
      }

      // Dispatch Uber se aplicável (fire-and-forget — webhook tem timeout curto)
      if (
        updatedOrder?.id &&
        deliveryMethod === "uber_direct" &&
        uber_quote_id
      ) {
        const dispatchUrl = `${SUPABASE_URL}/functions/v1/uber-create-delivery`;
        fetch(dispatchUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ order_id: updatedOrder.id }),
        }).catch((err) =>
          console.error("uber-create-delivery dispatch failed:", err)
        );
      } else if (deliveryMethod === "uber_direct" && !uber_quote_id) {
        console.warn(
          `Order ${updatedOrder?.id} é uber_direct mas não tem uber_quote_id — admin precisa intervir manualmente`
        );
      }
    } else if (topic === "orders/updated" || topic === "orders/cancelled") {
      // Expirado/cancelado/estornado nunca geram orders/paid. "paid" fica com orders/paid
      // (despacho Uber); aqui só update, sem upsert e sem rebaixar dispatched/delivered.
      const mapped = mapFinancialStatus(payload.financial_status, payload.cancelled_at);
      if (mapped.status !== "paid") {
        const shopifyOrderId = payload.admin_graphql_api_id || `gid://shopify/Order/${payload.id}`;
        const { error: syncErr } = await supabase
          .from("orders")
          .update(mapped)
          .eq("shopify_order_id", shopifyOrderId)
          .in("status", mapped.status === "pending" ? ["pending"] : ["pending", "paid", "preparing"]);
        if (syncErr) console.error(`Failed to sync order on ${topic}:`, syncErr);
        else console.log(`${topic}: ${mapped.status}/${mapped.payment_status}`);
      }
    } else if (topic === "orders/fulfilled") {
      const shopifyOrderId = payload.admin_graphql_api_id || `gid://shopify/Order/${payload.id}`;
      await supabase
        .from("orders")
        .update({ status: "dispatched" })
        .eq("shopify_order_id", shopifyOrderId);
    }

    // Mark as processed
    await supabase
      .from("webhook_events")
      .update({ processed: true, processed_at: new Date().toISOString() })
      .eq("source", "shopify")
      .eq("event_type", topic)
      .eq("external_id", externalId);

    return new Response(JSON.stringify({ status: "ok" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Webhook processing error:", error);

    // Log error but return 200 to prevent Shopify retries
    await supabase
      .from("webhook_events")
      .update({ error: String(error) })
      .eq("source", "shopify")
      .eq("event_type", topic)
      .eq("external_id", externalId);

    return new Response(JSON.stringify({ status: "error" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
});
