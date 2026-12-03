import { describe, it, expect } from "vitest";
import { buildBuyerIdentity, normalizeBrPhoneE164 } from "./shopify";

describe("normalizeBrPhoneE164", () => {
  it("celular com máscara vira E.164", () => {
    expect(normalizeBrPhoneE164("(12) 99999-8888")).toBe("+5512999998888");
  });
  it("fixo de 10 dígitos vira E.164", () => {
    expect(normalizeBrPhoneE164("1233334444")).toBe("+551233334444");
  });
  it("remove o 55 já presente", () => {
    expect(normalizeBrPhoneE164("+55 12 99999-8888")).toBe("+5512999998888");
  });
  it("vazio/nulo/curto vira undefined", () => {
    expect(normalizeBrPhoneE164("")).toBeUndefined();
    expect(normalizeBrPhoneE164(null)).toBeUndefined();
    expect(normalizeBrPhoneE164("99999-8888")).toBeUndefined();
  });
});

describe("buildBuyerIdentity", () => {
  it("apara e omite campos vazios", () => {
    expect(buildBuyerIdentity({ email: " a@b.com ", phone: "" })).toEqual({ email: "a@b.com", countryCode: "BR" });
  });
  it("sem dados só leva countryCode", () => {
    expect(buildBuyerIdentity({})).toEqual({ countryCode: "BR" });
  });
  it("telefone vira E.164", () => {
    expect(buildBuyerIdentity({ phone: "(12) 99999-8888" }).phone).toBe("+5512999998888");
  });
});
