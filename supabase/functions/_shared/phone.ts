// Normaliza telefone BR para E.164 (+55DDDNUMERO). Retorna null se não houver
// dígitos suficientes (10 fixo / 11 celular nacionais), para não enviar telefone
// inválido à Shopify. Espelha `normalizeBrPhoneE164` de src/lib/shopify.ts
// (copiado, não importado — front e edge functions são módulos diferentes).
export function toE164BR(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  const national = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  return national.length === 10 || national.length === 11 ? `+55${national}` : null;
}

/** Primeiro telefone da lista que normaliza para E.164. Null se nenhum servir. */
export function firstValidPhoneE164(...candidates: Array<string | null | undefined>): string | null {
  for (const raw of candidates) {
    const phone = toE164BR(raw);
    if (phone) return phone;
  }
  return null;
}
