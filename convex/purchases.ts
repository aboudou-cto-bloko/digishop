import { ConvexError, v } from "convex/values";
import { internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { sameSig, sign } from "./lib/sign";
import { PURCHASES_SCOPE as scope, purchasesPayload as payload } from "./lib/purchases_link";
import { storeUrl } from "./lib/stores";
import { thankYouUrl } from "./payments/shared";

/**
 * « Mes achats » : l'acheteur saisit son email sur la boutique, reçoit un lien signé (valable 7 jours)
 * et retrouve tous ses achats de cette boutique. Aucune information n'est révélée sans ce lien.
 */

const RESEND_MS = 2 * 60_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Demande du lien : réponse identique que l'email ait acheté ou non (rien n'est révélé). */
export const requestLink = mutation({
  args: { storeId: v.id("stores"), email: v.string() },
  handler: async (ctx, { storeId, email }) => {
    const clean = email.trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) throw new ConvexError("Adresse email invalide.");
    const customer = await ctx.db
      .query("customers")
      .withIndex("by_store_email", (q) => q.eq("storeId", storeId).eq("email", clean))
      .first();
    if (!customer || customer.salesCount <= 0) return { ok: true };
    if (customer.purchasesLinkAt && Date.now() - customer.purchasesLinkAt < RESEND_MS) return { ok: true };
    await ctx.db.patch(customer._id, { purchasesLinkAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.email.send.purchasesLink, { storeId, email: clean });
    return { ok: true };
  },
});

export const linkData = internalQuery({
  args: { storeId: v.id("stores"), email: v.string() },
  handler: async (ctx, { storeId, email }) => {
    const store = await ctx.db.get(storeId);
    if (!store) return null;
    const customer = await ctx.db
      .query("customers")
      .withIndex("by_store_email", (q) => q.eq("storeId", storeId).eq("email", email))
      .first();
    const settings = await ctx.db
      .query("settings")
      .withIndex("by_store", (q) => q.eq("storeId", storeId))
      .first();
    return { url: storeUrl(store), storeName: settings?.storeName ?? store.name, name: customer?.name ?? "", replyTo: settings?.supportEmail ?? null };
  },
});

/** Liste des achats, seulement avec un lien signé et non expiré. */
export const list = query({
  args: { storeId: v.id("stores"), email: v.string(), exp: v.number(), sig: v.string() },
  handler: async (ctx, { storeId, email, exp, sig }) => {
    if (exp < Date.now()) return { ok: false as const, reason: "expire" as const };
    if (!sameSig(sig, await sign(scope, payload(storeId, email, exp)))) return { ok: false as const, reason: "lien" as const };
    const store = await ctx.db.get(storeId);
    const customer = await ctx.db
      .query("customers")
      .withIndex("by_store_email", (q) => q.eq("storeId", storeId).eq("email", email))
      .first();
    if (!store || !customer) return { ok: true as const, email, purchases: [] };
    const sales = await ctx.db
      .query("sales")
      .withIndex("by_customer", (q) => q.eq("customerId", customer._id))
      .collect();
    const base = storeUrl(store);
    const purchases = sales
      .filter((s) => s.storeId === storeId && s.status === "paid" && !s.accessRevoked && !s.refund)
      .sort((a, b) => (b.paidAt ?? b._creationTime) - (a.paidAt ?? a._creationTime))
      .map((s) => ({
        id: s._id,
        number: s.number,
        title: s.productTitle,
        paidAt: s.paidAt ?? s._creationTime,
        amount: s.charged?.amount ?? s.net,
        currency: s.charged?.currency ?? "XOF",
        url: thankYouUrl(base, s._id, s.accessKey),
      }));
    return { ok: true as const, email, purchases };
  },
});
