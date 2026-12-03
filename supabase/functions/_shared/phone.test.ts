import { assertEquals } from "jsr:@std/assert";
import { toE164BR } from "./phone.ts";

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
