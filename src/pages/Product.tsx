import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Minus, Plus, ShoppingBag, Zap, ShieldCheck, ThermometerSnowflake, Leaf } from "lucide-react";
import { storefrontApiRequest, PRODUCT_BY_HANDLE_QUERY, PRODUCTS_QUERY, excludeInternalShipping, setCartAttributes, setCartBuyerIdentity, appendReturnToCheckoutUrl } from "@/lib/shopify";
import { SITE_URL } from "@/config/site";
import { useCartStore } from "@/stores/cartStore";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import Header from "@/components/sections/Header";
import Footer from "@/components/sections/Footer";
import ProductComposition from "@/components/sections/ProductComposition";
import FreeBadge from "@/components/FreeBadge";
import PixCallout from "@/components/PixCallout";
import SEO from "@/components/SEO";
import { toast } from "sonner";
import { analytics } from "@/analytics/events";

const formatPrice = (amount: string) => {
  return `R$ ${parseFloat(amount).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};



const CATEGORY_EMOJIS: Record<string, string> = {
  "Aves e Suinos": "🍗",
  "Aves & Suínos": "🍗",
  "Bovinos": "🥩",
  "Peixes e Massas": "🐟",
  "Peixes & Massas": "🐟",
  "Veganos": "🌱",
  "Sopas": "🥣",
};

const getBadgeVariant = (tag: string): "default" | "secondary" | "outline" | "destructive" => {
  const tagLower = tag.toLowerCase();
  if (tagLower.includes('mais-pedido') || tagLower.includes('mais pedido')) return "destructive";
  if (tagLower.includes('novo')) return "secondary";
  return "outline";
};

const getIngredientText = (productType: string) => {
  const typeMap: Record<string, string> = {
    "Carne Vermelha": "Proteína de carne vermelha premium + Arroz Branco + Acompanhamento(s) selecionados",
    "Frango": "Proteína de frango fresco + Arroz Branco + Acompanhamento(s) selecionados",
    "Peixe": "Proteína de peixe fresco + Arroz Branco + Acompanhamento(s) selecionados",
    "Vegano": "Proteína vegetal + Arroz Branco + Acompanhamento(s) selecionados",
    "Vegetariano": "Proteína vegetariana + Arroz Branco + Acompanhamento(s) selecionados",
  };

  return typeMap[productType] || "Feito com ingredientes frescos e selecionados artesanalmente pela DaJu.";
};

// Formata número vindo do Shopify ("46.8") em pt-BR ("46,8"); 1 casa decimal.
const fmtMacro = (n: number): string => n.toFixed(1).replace('.', ',');

const getMetafield = (metafields: any[] | null | undefined, key: string): string | null => {
  if (!metafields) return null;
  const field = metafields.find((m: any) => m?.key === key);
  return field?.value || null;
};

export default function Product() {
  const { handle } = useParams<{ handle: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const addItem = useCartStore((state) => state.addItem);
  const getCheckoutUrl = useCartStore((state) => state.getCheckoutUrl);
  const isLoading = useCartStore((state) => state.isLoading);

  const [quantity, setQuantity] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState(0);

  const { data: productData, isLoading: productLoading } = useQuery({
    queryKey: ['product', handle],
    queryFn: async () => {
      const data = await storefrontApiRequest(PRODUCT_BY_HANDLE_QUERY, { handle });
      return data?.data?.productByHandle;
    },
    enabled: !!handle,
  });

  const { data: relatedData } = useQuery({
    queryKey: ['related-products', productData?.productType],
    queryFn: async () => {
      const data = await storefrontApiRequest(PRODUCTS_QUERY, {
        first: 5,
        query: excludeInternalShipping(`product_type:${productData.productType}`),
      });
      return data?.data?.products?.edges || [];
    },
    enabled: !!productData?.productType,
  });

  useEffect(() => {
    if (productData?.variants?.edges?.[0]) {
      setSelectedVariantId(productData.variants.edges[0].node.id);
    }
  }, [productData]);

  useEffect(() => {
    if (!productData) return;
    const grupo: string | null = productData.productType || productData.tags?.[0] || null;
    const preco: number | null = Number(productData.priceRange?.minVariantPrice?.amount) || null;
    analytics.produtoVisualizado({ handle: handle!, grupo, preco });
  }, [productData, handle]);

  if (productLoading) {
    return (
      <div className="min-h-screen bg-[#FAF7F2]">
        <Header />
        <div className="container mx-auto px-4 py-20 text-center">
          <p className="text-[#1E3A1E]">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!productData) {
    return (
      <div className="min-h-screen bg-[#FAF7F2]">
        <Header />
        <div className="container mx-auto px-4 py-20 text-center">
          <p className="text-[#1E3A1E] text-xl mb-4">Produto não encontrado</p>
          <Button asChild>
            <Link to="/">Voltar para Home</Link>
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  const selectedVariant = productData.variants.edges.find(
    (v: any) => v.node.id === selectedVariantId
  )?.node;

  const price = selectedVariant?.price?.amount || productData.priceRange.minVariantPrice.amount;


  const images = productData.images.edges.map((e: any) => e.node);
  const relatedProducts = relatedData?.filter((p: any) => p.node.handle !== handle).slice(0, 4) || [];

  const metafields = productData.metafields;
  const metaProteina = getMetafield(metafields, 'proteina');
  const metaBase = getMetafield(metafields, 'base');
  const metaGuarnicao = getMetafield(metafields, 'guarnicao');
  const metaAlergicos = getMetafield(metafields, 'alergicos');
  const metaPreparo = getMetafield(metafields, 'modo_preparo');
  const metaPeso = getMetafield(metafields, 'peso');
  const metaConservacao = getMetafield(metafields, 'conservacao');
  const metaProteinaG = getMetafield(metafields, 'proteina_g');
  const metaCarboidratoG = getMetafield(metafields, 'carboidrato_g');
  const metaGorduraG = getMetafield(metafields, 'gordura_g');
  const metaEnergiaKcal = getMetafield(metafields, 'energia_kcal');

  // Informação nutricional (por marmita de 300g). Só exibe se os macros existirem.
  const nProteina = metaProteinaG != null ? parseFloat(metaProteinaG) : NaN;
  const nCarbo = metaCarboidratoG != null ? parseFloat(metaCarboidratoG) : NaN;
  const nGordura = metaGorduraG != null ? parseFloat(metaGorduraG) : NaN;
  const nKcal = metaEnergiaKcal != null ? parseFloat(metaEnergiaKcal) : NaN;
  const hasMacros = !Number.isNaN(nProteina) && !Number.isNaN(nKcal);
  const nutriRows = hasMacros ? [
    { label: 'Proteínas', per100: `${fmtMacro(nProteina / 3)} g`, per300: `${fmtMacro(nProteina)} g` },
    { label: 'Carboidratos', per100: Number.isNaN(nCarbo) ? '—' : `${fmtMacro(nCarbo / 3)} g`, per300: Number.isNaN(nCarbo) ? '—' : `${fmtMacro(nCarbo)} g` },
    { label: 'Gorduras totais', per100: Number.isNaN(nGordura) ? '—' : `${fmtMacro(nGordura / 3)} g`, per300: Number.isNaN(nGordura) ? '—' : `${fmtMacro(nGordura)} g` },
    { label: 'Valor energético', per100: `${Math.round(nKcal / 3)} kcal`, per300: `${Math.round(nKcal)} kcal` },
  ] : [];

  const handleAddToCart = async () => {
    if (!selectedVariant) {
      toast.error("Selecione uma variante");
      return;
    }

    await addItem({
      product: { node: productData },
      variantId: selectedVariant.id,
      variantTitle: selectedVariant.title,
      price: selectedVariant.price,
      quantity,
      selectedOptions: selectedVariant.selectedOptions,
    });

    toast.success("Produto adicionado ao carrinho!");
  };

  const handleBuyNow = async () => {
    if (!selectedVariant) {
      toast.error("Selecione uma variante");
      return;
    }

    await addItem({
      product: { node: productData },
      variantId: selectedVariant.id,
      variantTitle: selectedVariant.title,
      price: selectedVariant.price,
      quantity,
      selectedOptions: selectedVariant.selectedOptions,
    });

    // Grava return_url como cart attribute (rastreabilidade no Shopify Admin).
    // Fail-silent: erro NÃO bloqueia checkout (R26).
    const cartId = useCartStore.getState().cartId;
    if (cartId) {
      await setCartAttributes(cartId, [
        { key: "return_url", value: SITE_URL },
      ]);
      // R81: amarra o pedido ao customer do login; refresh renova o checkoutUrl (R80).
      if (user?.email) {
        await setCartBuyerIdentity(cartId, { email: user.email }).catch(() => {});
      }
      await useCartStore.getState().refreshCartDetails().catch(() => {});
    }

    const checkoutUrl = getCheckoutUrl();
    if (checkoutUrl) {
      analytics.checkoutIniciado({ itens: 1, frete: "pago", metodoEntrega: null });
      window.location.href = appendReturnToCheckoutUrl(checkoutUrl);
    } else {
      toast.error("Erro ao redirecionar para checkout");
    }
  };

  const mainImage = images[0]?.url;
  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: productData.title,
    description: productData.description || `${productData.title} — marmita artesanal Jilo congelada, pronta em 5 minutos.`,
    image: mainImage,
    sku: productData.variants.edges[0]?.node.sku || undefined,
    brand: { "@type": "Brand", name: "Jilo" },
    offers: {
      "@type": "Offer",
      url: `${SITE_URL}/produto/${handle}`,
      priceCurrency: "BRL",
      price: parseFloat(price).toFixed(2),
      availability: selectedVariant?.availableForSale
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    },
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2]">
      <SEO
        title={`${productData.title} | Jilo`}
        description={(productData.description || `Marmita artesanal Jilo — ${productData.title}. Pronta em 5 minutos.`).slice(0, 158)}
        path={`/produto/${handle}`}
        ogType="product"
        image={mainImage}
        jsonLd={productSchema}
      />
      <Header />

      <div className="container mx-auto px-4 py-8 lg:px-[40px] max-w-[1200px]">
        {/* Breadcrumb */}
        <nav className="flex flex-wrap items-center gap-[8px] text-[13px] font-['DM_Sans'] text-[#6b6b6b] mb-[32px] lg:mb-[48px]">
          <Link to="/" className="hover:text-[#1a1a1a] transition-colors">Página Inicial</Link>
          <ChevronRight className="w-[12px] h-[12px]" />
          <Link to={`/cardapio`} className="hover:text-[#1a1a1a] transition-colors">
            {productData.productType || "Cardápio"}
          </Link>
          <ChevronRight className="w-[12px] h-[12px]" />
          <span className="text-[#1a1a1a] font-medium">{productData.title}</span>
        </nav>

        <div className="grid lg:grid-cols-[1fr_480px] gap-[40px] lg:gap-[80px] mb-[64px] items-start">
          {/* Image Gallery */}
          <div className="flex flex-col gap-[16px] lg:sticky lg:top-[100px]">
            <div className="w-full aspect-square rounded-[24px] shadow-[0px_4px_24px_0px_rgba(0,0,0,0.04)] overflow-hidden bg-white">
              <img
                src={images[selectedImage]?.url || '/placeholder.svg'}
                alt={images[selectedImage]?.altText || productData.title}
                className="w-full h-full object-cover"
              />
            </div>
            {images.length > 1 && (
              <div className="flex gap-[12px] overflow-x-auto no-scrollbar pb-2">
                {images.map((img: any, idx: number) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedImage(idx)}
                    className={`shrink-0 w-[80px] h-[80px] rounded-[16px] overflow-hidden border-[2px] transition-all ${selectedImage === idx ? 'border-[#1e3a1e]' : 'border-transparent'
                      }`}
                  >
                    <img src={img.url} alt={img.altText || ''} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Info */}
          <div className="flex flex-col">

            {/* Category */}
            <div className="mb-[12px]">
              <span className="inline-flex items-center gap-1 bg-[#f0efeb] text-[#1e3a1e] text-[11px] font-bold font-sans px-[10px] py-[4px] rounded-[100px] uppercase tracking-[0.33px]">
                {CATEGORY_EMOJIS[productData.productType] || ""} {productData.productType || "Prato Principal"}
              </span>
            </div>

            <h1 className="font-['DM_Serif_Display'] text-[32px] md:text-[40px] leading-[42px] text-[#1a1a1a] mb-[12px]">
              {productData.title}
            </h1>

            {/* Código do produto (nota/avaliações por produto removidas: não existe base de avaliações por produto) */}
            <div className="flex flex-wrap items-center gap-[12px] mb-[24px]">
              <span className="text-[13px] text-[#b0aea8]">
                Cód: {productData.variants.edges[0]?.node.sku || productData.id?.slice(-6) || "JL01"}
              </span>
            </div>

            {/* Description */}
            {productData.description && (
              <p className="text-[16px] text-[#6b6b6b] font-sans leading-[25.6px] mb-[32px]">
                {productData.description}
              </p>
            )}

            {/* Price section */}
            <div className="flex flex-col mb-[32px]">
              <div className="flex items-baseline gap-[8px] mb-[4px]">
                {selectedVariant?.compareAtPrice ? (
                  <span className="text-[16px] text-[#b8b5b0] line-through font-sans">
                    {formatPrice(selectedVariant.compareAtPrice.amount)}
                  </span>
                ) : (
                  <span className="text-[16px] text-[#b8b5b0] line-through font-sans">
                    {formatPrice(price)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-baseline gap-[8px]">
                <span className="text-[36px] font-bold text-[#1e3a1e] font-sans leading-[36px] tracking-[-0.72px]">
                  {formatPrice(price.toString())}
                </span>
              </div>
              <FreeBadge size="md" className="mt-3" />
              <PixCallout variant="card" originalCents={Math.round(parseFloat(price) * 100)} className="mt-3" />
            </div>

            {/* Faixa de macros (informação nutricional) */}
            {hasMacros && (
              <div className="bg-white border-[1.5px] border-[#e8e8e4] rounded-[20px] p-[20px] mb-[24px] shadow-[0px_2px_12px_0px_rgba(0,0,0,0.02)]">
                <div className="flex items-center justify-between gap-[8px] mb-[14px]">
                  <h2 className="text-[13px] font-bold text-[#1a1a1a] font-sans">Informação nutricional</h2>
                  <span className="text-[11px] text-[#6b6b6b] bg-[#f0efeb] rounded-full px-[10px] py-[4px] font-sans whitespace-nowrap">porção: 1 marmita · 300g</span>
                </div>
                <div className="grid grid-cols-4 gap-[8px]">
                  <div className="rounded-[12px] border border-[#cfe4d4] bg-[#eef5ef] py-[12px] px-[4px] text-center">
                    <div className="text-[20px] font-bold text-[#256a3a] font-sans leading-[22px]">{fmtMacro(nProteina)}g</div>
                    <div className="text-[11px] font-semibold text-[#256a3a] font-sans mt-[4px]">Proteína</div>
                  </div>
                  <div className="rounded-[12px] border border-[#e8e8e4] bg-[#faf7f2] py-[12px] px-[4px] text-center">
                    <div className="text-[20px] font-bold text-[#1a1a1a] font-sans leading-[22px]">{Math.round(nKcal)}</div>
                    <div className="text-[11px] text-[#6b6b6b] font-sans mt-[4px]">kcal · Energia</div>
                  </div>
                  {!Number.isNaN(nCarbo) && (
                    <div className="rounded-[12px] border border-[#e8e8e4] bg-[#faf7f2] py-[12px] px-[4px] text-center">
                      <div className="text-[20px] font-bold text-[#1a1a1a] font-sans leading-[22px]">{fmtMacro(nCarbo)}g</div>
                      <div className="text-[11px] text-[#6b6b6b] font-sans mt-[4px]">Carb.</div>
                    </div>
                  )}
                  {!Number.isNaN(nGordura) && (
                    <div className="rounded-[12px] border border-[#e8e8e4] bg-[#faf7f2] py-[12px] px-[4px] text-center">
                      <div className="text-[20px] font-bold text-[#1a1a1a] font-sans leading-[22px]">{fmtMacro(nGordura)}g</div>
                      <div className="text-[11px] text-[#6b6b6b] font-sans mt-[4px]">Gordura</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Quantity and Actions row */}
            <div className="flex flex-col sm:flex-row gap-[16px] mb-[40px]">
              <div className="flex items-center justify-between border-[1.5px] border-[#e8e8e4] bg-white rounded-[16px] w-full sm:w-[140px] h-[56px] px-[8px]">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  disabled={quantity <= 1}
                  aria-label="Diminuir quantidade"
                  className="w-[36px] h-[36px] flex items-center justify-center text-[#1a1a1a] hover:bg-[#f0efeb] rounded-[10px] transition-colors disabled:opacity-50"
                >
                  <Minus className="w-[18px] h-[18px]" />
                </button>
                <span className="text-[16px] font-bold text-[#1a1a1a] font-sans select-none">{quantity}</span>
                <button
                  onClick={() => setQuantity(quantity + 1)}
                  aria-label="Aumentar quantidade"
                  className="w-[36px] h-[36px] flex items-center justify-center text-[#1a1a1a] hover:bg-[#f0efeb] rounded-[10px] transition-colors"
                >
                  <Plus className="w-[18px] h-[18px]" />
                </button>
              </div>

              <Button
                className="flex-1 h-[56px] bg-[#1E3A1E] hover:bg-[#1E3A1E]/90 text-white rounded-[16px] font-bold text-[14px] tracking-[0.84px] shadow-[0px_8px_24px_0px_rgba(30,58,30,0.25)] hover:shadow-[0px_12px_32px_0px_rgba(30,58,30,0.3)] transition-all flex items-center justify-center gap-[10px]"
                onClick={handleAddToCart}
                disabled={isLoading || !selectedVariant?.availableForSale}
              >
                {isLoading ? <span className="animate-spin w-5 h-5 border-2 border-white/30 border-t-white rounded-full"></span> : <ShoppingBag className="w-[20px] h-[20px]" />}
                ADICIONAR
              </Button>
            </div>

            {/* Calcule o Frete */}
            <div className="bg-white border-[1.5px] border-[#e8e8e4] rounded-[20px] p-[24px] mb-[40px] shadow-[0px_2px_12px_0px_rgba(0,0,0,0.02)]">
              <h2 className="text-[15px] font-bold text-[#1a1a1a] font-sans mb-[16px] flex items-center gap-[8px]">
                🚚 Calcule o frete e prazo de entrega
              </h2>
              <div className="flex flex-col sm:flex-row gap-[12px] mb-[12px]">
                <input
                  type="text"
                  placeholder="00000-000"
                  className="flex-1 h-[48px] border-[1.5px] border-[#e8e8e4] bg-[#faf7f2] rounded-[12px] px-[16px] text-[15px] text-[#1a1a1a] focus:outline-none focus:border-[#1e3a1e] transition-colors"
                />
                <button className="h-[48px] px-[32px] bg-[#e8e8e4] hover:bg-[#d4d4cf] text-[#1a1a1a] text-[14px] font-bold rounded-[12px] transition-colors font-sans uppercase tracking-[0.42px]">
                  OK
                </button>
              </div>
              <a href="#" className="inline-flex text-[13px] text-[#6b6b6b] hover:text-[#1a1a1a] font-medium font-sans underline underline-offset-4 decoration-[#e8e8e4] hover:decoration-[#1a1a1a] transition-colors items-center gap-[4px] w-fit">
                Não sei meu CEP <ChevronRight className="w-[12px] h-[12px] hidden sm:block" />
              </a>
            </div>

            {/* Trust Badges */}
            <div className="flex flex-wrap gap-[24px] mb-[40px] pt-[32px] border-t-[1.5px] border-[#e8e8e4]">
              <div className="flex items-center gap-[10px]">
                <div className="bg-[#f0efeb] w-[36px] h-[36px] rounded-full flex items-center justify-center">
                  <ShieldCheck className="w-[18px] h-[18px] text-[#1e3a1e]" />
                </div>
                <span className="text-[13px] font-bold text-[#1a1a1a] font-sans">Compra segura</span>
              </div>
              <div className="flex items-center gap-[10px]">
                <div className="bg-[#f0efeb] w-[36px] h-[36px] rounded-full flex items-center justify-center">
                  <ThermometerSnowflake className="w-[18px] h-[18px] text-[#1e3a1e]" />
                </div>
                <span className="text-[13px] font-bold text-[#1a1a1a] font-sans">Entregue gelado</span>
              </div>
              <div className="flex items-center gap-[10px]">
                <div className="bg-[#f0efeb] w-[36px] h-[36px] rounded-full flex items-center justify-center">
                  <Leaf className="w-[18px] h-[18px] text-[#1e3a1e]" />
                </div>
                <span className="text-[13px] font-bold text-[#1a1a1a] font-sans">Sem conservantes</span>
              </div>
            </div>

            {/* Como preparar */}
            <div className="bg-[#faf7f2] rounded-xl p-4 mb-6 border border-[#e8e8e4]/50">
              <h4 className="font-['DM_Sans'] font-semibold text-[14px] text-[#1a1a1a] mb-2">Como preparar</h4>
              {metaPreparo ? (
                <div className="text-[13px] text-[#6b6b6b] font-sans space-y-1.5">
                  {metaPreparo.split('\n').filter(Boolean).map((step: string, idx: number) => (
                    <p key={idx} className="flex gap-2">
                      <span className="text-[#d4a017] font-bold">{idx + 1}.</span> {step}
                    </p>
                  ))}
                </div>
              ) : (
                <ol className="space-y-1.5 text-[13px] text-[#6b6b6b] font-sans">
                  <li className="flex gap-2"><span className="text-[#d4a017] font-bold">1.</span> Retire a marmita do freezer</li>
                  <li className="flex gap-2"><span className="text-[#d4a017] font-bold">2.</span> Abra a tampa e leve ao micro-ondas</li>
                  <li className="flex gap-2"><span className="text-[#d4a017] font-bold">3.</span> Aqueça por 5 a 6 minutos (potência alta)</li>
                  <li className="flex gap-2"><span className="text-[#d4a017] font-bold">4.</span> Pronto! Sirva no prato ou direto na embalagem</li>
                </ol>
              )}
            </div>

            {/* Accordions */}
            <div className="space-y-[12px]">
              <Accordion type="single" collapsible className="w-full bg-white border-[1.5px] border-[#e8e8e4] rounded-[16px] px-[24px] shadow-[0px_2px_12px_0px_rgba(0,0,0,0.02)]">
                <AccordionItem value="ingredients" className="border-none">
                  <AccordionTrigger className="text-[#1A1A1A] font-bold font-sans text-[15px] hover:no-underline py-[20px] gap-2">
                    🌿 Ingredientes
                  </AccordionTrigger>
                  <AccordionContent className="text-[#6b6b6b] text-[15px] font-sans leading-[24px] pb-[24px]">
                    {metaProteina ? (
                      <div className="space-y-3">
                        <div>
                          <p className="font-medium text-[#1a1a1a] mb-1">Proteína</p>
                          {metaProteina.split('\n').map((item: string, idx: number) => (
                            <p key={idx} className="leading-relaxed">{item}</p>
                          ))}
                        </div>
                        {metaBase && (
                          <div>
                            <p className="font-medium text-[#1a1a1a] mb-1">Base</p>
                            {metaBase.split('\n').map((item: string, idx: number) => (
                              <p key={idx} className="leading-relaxed">{item}</p>
                            ))}
                          </div>
                        )}
                        {metaGuarnicao && (
                          <div>
                            <p className="font-medium text-[#1a1a1a] mb-1">Guarnição</p>
                            {metaGuarnicao.split('\n').map((item: string, idx: number) => (
                              <p key={idx} className="leading-relaxed">{item}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <p className="mb-2 font-medium text-[#1a1a1a]">Todos os pratos incluem:</p>
                        <p className="leading-relaxed">{getIngredientText(productData.productType)}</p>
                      </>
                    )}
                  </AccordionContent>
                </AccordionItem>
              </Accordion>

              {hasMacros && (
                <Accordion type="single" collapsible className="w-full bg-white border-[1.5px] border-[#e8e8e4] rounded-[16px] px-[24px] shadow-[0px_2px_12px_0px_rgba(0,0,0,0.02)]">
                  <AccordionItem value="nutricional" className="border-none">
                    <AccordionTrigger className="text-[#1A1A1A] font-bold font-sans text-[15px] hover:no-underline py-[20px] gap-2">
                      📊 Informação nutricional
                    </AccordionTrigger>
                    <AccordionContent className="text-[#6b6b6b] text-[15px] font-sans leading-[24px] pb-[24px]">
                      <table className="w-full text-[14px] font-sans">
                        <thead>
                          <tr className="border-b border-[#e8e8e4] text-[#1a1a1a]">
                            <th className="text-left font-bold py-[8px]">Por marmita (300g)</th>
                            <th className="text-right font-bold py-[8px]">100g</th>
                            <th className="text-right font-bold py-[8px]">Porção 300g</th>
                          </tr>
                        </thead>
                        <tbody>
                          {nutriRows.map((row) => (
                            <tr key={row.label} className="border-b border-[#e8e8e4]/60 last:border-none">
                              <td className="py-[8px] text-[#1a1a1a]">{row.label}</td>
                              <td className="py-[8px] text-right">{row.per100}</td>
                              <td className="py-[8px] text-right font-medium text-[#1a1a1a]">{row.per300}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="text-[12px] text-[#9a9a95] mt-[12px] leading-[18px]">
                        Valores médios por marmita de 300g, conforme etiqueta. A proteína considera a refeição completa, com os acompanhamentos.
                      </p>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              )}

              <Accordion type="single" collapsible className="w-full bg-white border-[1.5px] border-[#e8e8e4] rounded-[16px] px-[24px] shadow-[0px_2px_12px_0px_rgba(0,0,0,0.02)]">
                <AccordionItem value="alergicos" className="border-none">
                  <AccordionTrigger className="text-[#1A1A1A] font-bold font-sans text-[15px] hover:no-underline py-[20px] gap-2">
                    ⚠️ Alérgicos
                  </AccordionTrigger>
                  <AccordionContent className="text-[#6b6b6b] text-[15px] font-sans leading-[24px] pb-[24px]">
                    {metaAlergicos || "Contém glúten, leite e derivados. Pode conter traços de nozes."}
                  </AccordionContent>
                </AccordionItem>
              </Accordion>

              <Accordion type="single" collapsible className="w-full bg-white border-[1.5px] border-[#e8e8e4] rounded-[16px] px-[24px] shadow-[0px_2px_12px_0px_rgba(0,0,0,0.02)]">
                <AccordionItem value="preparo" className="border-none">
                  <AccordionTrigger className="text-[#1A1A1A] font-bold font-sans text-[15px] hover:no-underline py-[20px] gap-2">
                    ♨️ Modo de preparo
                  </AccordionTrigger>
                  <AccordionContent className="text-[#6b6b6b] text-[15px] font-sans leading-[24px] pb-[24px]">
                    {metaPreparo || "Micro-ondas: Retire a película protetora, coloque a bandeja no micro-ondas e aqueça em potência alta por 5 a 6 minutos. Verifique se está totalmente quente antes de consumir."}
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </div>
        </div>

        <ProductComposition
          productType={productData.productType}
          metafields={{
            proteina: metaProteina,
            base: metaBase,
            guarnicao: metaGuarnicao,
            peso: metaPeso,
            conservacao: metaConservacao,
          }}
        />

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <div className="mb-[64px] border-t border-[#e8e8e4] pt-[64px]">
            <h2 className="font-['DM_Serif_Display'] text-[32px] md:text-[40px] text-[#1a1a1a] mb-[24px]">
              Quem viu, comprou
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-[16px] md:gap-[24px]">
              {relatedProducts.map((product: any) => (
                <div
                  key={product.node.id}
                  className="group flex flex-col h-full bg-white rounded-[20px] shadow-[0px_2px_16px_0px_rgba(0,0,0,0.04)] overflow-hidden transition-all duration-300 cursor-pointer hover:shadow-lg"
                  onClick={() => {
                    navigate(`/produto/${product.node.handle}`);
                    window.scrollTo(0, 0);
                  }}
                >
                  <div className="relative aspect-square bg-[#f0efeb] overflow-hidden">
                    <img
                      src={product.node.images.edges[0]?.node.url || '/placeholder.svg'}
                      alt={product.node.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="flex flex-col flex-1 p-[16px] bg-white">
                    <h3 className="text-[13px] font-bold text-[#1a1a1a] mb-[8px] font-['DM_Sans'] leading-[18px] line-clamp-2">
                      {product.node.title}
                    </h3>
                    <div className="mt-auto flex items-center gap-[6px]">
                      <span className="text-[14px] font-bold text-[#1e3a1e] font-sans">
                        {formatPrice(product.node.priceRange.minVariantPrice.amount)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <Footer />
    </div>
  );
}
