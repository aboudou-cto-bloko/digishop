import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

// Rattache des documents à une autre boutique (transfert d'un produit et de son activité
// d'un compte vendeur à un autre). Interne : appelable seulement avec la clé de déploiement.
const TABLES = [
  "products",
  "sales",
  "pageviews",
  "events",
  "checkoutStarts",
  "metaEvents",
  "sessions",
  "customers",
  "reviews",
  "coupons",
  "emailLog",
] as const;

export const moveToStore = internalMutation({
  args: {
    table: v.union(...TABLES.map((t) => v.literal(t))),
    ids: v.array(v.string()),
    from: v.id("stores"),
    to: v.id("stores"),
  },
  handler: async (ctx, { table, ids, from, to }) => {
    if (!(await ctx.db.get(to))) throw new Error("boutique de destination introuvable");
    let moved = 0;
    for (const raw of ids) {
      const id = ctx.db.normalizeId(table, raw);
      if (!id) throw new Error(`id invalide pour ${table} : ${raw}`);
      const doc = (await ctx.db.get(id)) as { storeId?: string } | null;
      if (!doc) continue;
      if (doc.storeId === to) continue;
      if (doc.storeId !== from) throw new Error(`${table} ${raw} n'est pas dans la boutique d'origine`);
      await ctx.db.patch(id, { storeId: to } as never);
      moved++;
    }
    return moved;
  },
});
