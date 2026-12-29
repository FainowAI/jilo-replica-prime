import { assertEquals } from "jsr:@std/assert";
import { firstValidPhoneE164, toE164BR } from "./phone.ts";

Deno.test("toE164BR formata celular (11 dígitos) com máscara", () => {
  assertEquals(toE164BR("(12) 99999-8888"), "+5512999998888");
});

Deno.test("toE164BR formata fixo (10 dígitos)", () => {
  assertEquals(toE164BR("1233334444"), "+551233334444");
});

Deno.test("toE164BR remove o 55 já presente", () => {
  assertEquals(toE164BR("+55 12 99999-8888"), "+5512999998888");
});

Deno.test("toE164BR retorna null para vazio/nulo/curto", () => {
  assertEquals(toE164BR(""), null);
  assertEquals(toE164BR(null), null);
  assertEquals(toE164BR(undefined), null);
  assertEquals(toE164BR("99999-8888"), null);
});

Deno.test("firstValidPhoneE164 pula os inválidos e usa o primeiro que serve", () => {
  assertEquals(firstValidPhoneE164("(12) 99999-8888", "1233334444"), "+5512999998888");
  assertEquals(firstValidPhoneE164(null, "123", "1233334444"), "+551233334444");
  assertEquals(firstValidPhoneE164(null, undefined, ""), null);
});
