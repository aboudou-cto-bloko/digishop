import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireStore } from "./lib/auth";

/**
 * Avis clients « achat vérifié » : laissés depuis la page de livraison (lien secret de la vente),
 * un par vente, modifiables par l'acheteur. Publiés tout de suite ; le vendeur peut les masquer.
 */

async function saleFor(ctx: QueryCtx, saleId: string, key: string) {
  const id = ctx.db.normalizeId("sales", saleId);
  const sale = id ? await ctx.db.get(id) : null;
  if (!sale || !key || sale.accessKey !== key || sale.status !== "paid" || sale.accessRevoked) return null;
  return sale;
}

/** Avis déjà laissé pour cette vente (page de livraison). */
export const mine = query({
  args: { saleId: v.string(), key: v.string() },
  handler: async (ctx, { saleId, key }) => {
    const sale = await saleFor(ctx, saleId, key);
    if (!sale) return null;
    const r = await ctx.db
      .query("reviews")
      .withIndex("by_sale", (q) => q.eq("saleId", sale._id))
      .first();
    return { canReview: true, name: sale.customerName.split(" ")[0] ?? "", review: r ? { rating: r.rating, text: r.text, name: r.name } : null };
  },
});

export const submit = mutation({
  args: { saleId: v.string(), key: v.string(), rating: v.number(), text: v.string(), name: v.string() },
  handler: async (ctx, { saleId, key, rating, text, name }) => {
    const sale = await saleFor(ctx, saleId, key);
    if (!sale) throw new ConvexError("Lien d'achat invalide.");
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ConvexError("Choisis une note de 1 à 5 étoiles.");
    const body = text.trim().replace(/\s+/g, " ");
    if (body.length < 10) throw new ConvexError("Écris au moins une phrase (10 caractères).");
    const who = (name.trim() || sale.customerName.split(" ")[0] || "Client").slice(0, 40);
    const existing = await ctx.db
      .query("reviews")
      .withIndex("by_sale", (q) => q.eq("saleId", sale._id))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { rating, text: body.slice(0, 1000), name: who, updatedAt: now });
      return;
    }
    await ctx.db.insert("reviews", {
      storeId: sale.storeId,
      productId: sale.productId,
      saleId: sale._id,
      name: who,
      rating,
      text: body.slice(0, 1000),
      status: "published",
      createdAt: now,
      updatedAt: now,
    });
  },
});

// ── Dashboard ───────────────────────────────────────────────────────────

export const list = query({
  args: { storeId: v.id("stores") },
  handler: async (ctx, { storeId }) => {
    await requireStore(ctx, storeId);
    const rows = await ctx.db
      .query("reviews")
      .withIndex("by_store", (q) => q.eq("storeId", storeId))
      .order("desc")
      .take(500);
    const titles = new Map<Id<"products">, string>();
    for (const r of rows) if (!titles.has(r.productId)) titles.set(r.productId, (await ctx.db.get(r.productId))?.title ?? "Produit supprimé");
    const published = rows.filter((r) => r.status === "published");
    return {
      average: published.length ? published.reduce((a, r) => a + r.rating, 0) / published.length : 0,
      published: published.length,
      items: rows.map((r) => ({ id: r._id, product: titles.get(r.productId) ?? "", name: r.name, rating: r.rating, text: r.text, status: r.status, createdAt: r.createdAt })),
    };
  },
});

export const setStatus = mutation({
  args: { storeId: v.id("stores"), id: v.id("reviews"), status: v.union(v.literal("published"), v.literal("hidden")) },
  handler: async (ctx, { storeId, id, status }) => {
    await requireStore(ctx, storeId);
    const r = await ctx.db.get(id);
    if (!r || r.storeId !== storeId) throw new ConvexError("Avis introuvable.");
    await ctx.db.patch(id, { status, updatedAt: Date.now() });
  },
});
