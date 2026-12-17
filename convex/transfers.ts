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

// Plan courant (voir transferPlan.ts), lancé à la main depuis le tableau de bord Convex (Functions › transfers:runPlan › Run).
// Sans effet si tout est déjà déplacé.
import { TRANSFER } from "./transferPlan";
export const runPlan = internalMutation({
  args: {},
  handler: async (ctx) => {
    const res: Record<string, number> = {};
    for (const [table, ids] of Object.entries(TRANSFER.plan)) {
      for (const raw of ids as readonly string[]) {
        const id = ctx.db.normalizeId(table as (typeof TABLES)[number], raw);
        if (!id) continue;
        const doc = (await ctx.db.get(id)) as { storeId?: string } | null;
        if (!doc || doc.storeId !== TRANSFER.from) continue;
        await ctx.db.patch(id, { storeId: TRANSFER.to } as never);
        res[table] = (res[table] ?? 0) + 1;
      }
    }
    return res;
  },
});
