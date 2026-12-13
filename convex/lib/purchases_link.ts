import { sign } from "./sign";

/** Lien signé « Mes achats » : valable 7 jours, lié à une boutique et à un email. */
export const PURCHASES_SCOPE = "achats";
const LINK_DAYS = 7;

export const purchasesPayload = (storeId: string, email: string, exp: number) => `${storeId}|${email}|${exp}`;

export async function purchasesLink(baseUrl: string, storeId: string, email: string) {
  const exp = Date.now() + LINK_DAYS * 86_400_000;
  const sig = await sign(PURCHASES_SCOPE, purchasesPayload(storeId, email, exp));
  const q = new URLSearchParams({ e: email, x: String(exp), s: sig });
  return `${baseUrl.replace(/\/$/, "")}/mes-achats?${q.toString()}`;
}
