import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { ConvexError, v } from "convex/values";
import { getAuthUserId, invalidateSessions } from "@convex-dev/auth/server";
import { z } from "zod";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { accountState, isSuperAdmin, requireSuperAdmin } from "./lib/auth";
import { storeUrl } from "./lib/stores";
import { createInvited, verifyCurrent } from "./account";

// Tableau de bord de la plateforme (/admin/plateforme) : réservé aux super-administrateurs (SUPERADMIN_EMAILS).

async function signupsOpen(ctx: QueryCtx): Promise<boolean> {
  const row = await ctx.db.query("platform").first();
  return row ? row.signupsOpen : true;
}

/** Page de connexion : inscription possible ? première installation ? (aucune donnée personnelle) */
export const signupStatus = query({
  args: {},
  handler: async (ctx) => {
    const anyUser = await ctx.db.query("users").first();
    return { firstSetup: !anyUser, open: await signupsOpen(ctx) };
  },
});

/** Compte connecté : super-administrateur ? en attente de validation ? (menu « Plateforme », écran d'attente) */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { superAdmin: false, state: "anonymous" as const, email: null, pendingRequests: 0 };
    const superAdmin = await isSuperAdmin(ctx, userId);
    const pendingRequests = superAdmin ? (await ctx.db.query("accountFlags").collect()).filter((f) => f.pending).length : 0;
    return { superAdmin, state: await accountState(ctx, userId), email: (await ctx.db.get(userId))?.email ?? null, pendingRequests };
  },
});

type Money = { sales: number; revenue: number; sales30: number; revenue30: number };

async function salesByStore(ctx: QueryCtx): Promise<Map<Id<"stores">, Money>> {
  const since = Date.now() - 30 * 86_400_000;
  const out = new Map<Id<"stores">, Money>();
  const paid = await ctx.db
    .query("sales")
    .withIndex("by_status", (q) => q.eq("status", "paid"))
    .collect();
  for (const s of paid) {
    if (s.refund) continue;
    const m = out.get(s.storeId) ?? { sales: 0, revenue: 0, sales30: 0, revenue30: 0 };
    m.sales += 1;
    m.revenue += s.net;
    if ((s.paidAt ?? s._creationTime) >= since) {
      m.sales30 += 1;
      m.revenue30 += s.net;
    }
    out.set(s.storeId, m);
  }
  return out;
}

const zero: Money = { sales: 0, revenue: 0, sales30: 0, revenue30: 0 };

/** Vue d'ensemble : chiffres, comptes, boutiques, réglages. */
export const overview = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireSuperAdmin(ctx);
    const [users, stores, flags, money] = await Promise.all([
      ctx.db.query("users").collect(),
      ctx.db.query("stores").collect(),
      ctx.db.query("accountFlags").collect(),
      salesByStore(ctx),
    ]);
    const suspended = new Set(flags.filter((f) => f.suspended).map((f) => f.userId));
    const pendingFlags = new Map(flags.filter((f) => f.pending).map((f) => [f.userId, f]));
    const ownerOf = new Map<Id<"stores">, Doc<"users"> | undefined>(stores.map((s) => [s._id, users.find((u) => u._id === s.ownerId)]));

    const requests = users
      .filter((u) => pendingFlags.has(u._id))
      .map((u) => ({ id: u._id, email: u.email ?? "", requestedAt: pendingFlags.get(u._id)?.requestedAt ?? u._creationTime }))
      .sort((a, b) => b.requestedAt - a.requestedAt);

    const accounts = await Promise.all(
      users.filter((u) => !pendingFlags.has(u._id)).map(async (u) => {
        const own = stores.filter((s) => s.ownerId === u._id);
        const m = own.reduce((a, s) => {
          const x = money.get(s._id) ?? zero;
          return { sales: a.sales + x.sales, revenue: a.revenue + x.revenue, sales30: a.sales30 + x.sales30, revenue30: a.revenue30 + x.revenue30 };
        }, zero);
        const lastSession = await ctx.db
          .query("authSessions")
          .withIndex("userId", (q) => q.eq("userId", u._id))
          .order("desc")
          .first();
        return {
          id: u._id,
          email: u.email ?? "",
          createdAt: u._creationTime,
          lastLoginAt: lastSession?._creationTime ?? null,
          stores: own.length,
          ...m,
          suspended: suspended.has(u._id),
          superAdmin: await isSuperAdmin(ctx, u._id),
          me: u._id === me,
        };
      }),
    );

    const storeRows = await Promise.all(
      stores.map(async (s) => {
        const settings = await ctx.db
          .query("settings")
          .withIndex("by_store", (q) => q.eq("storeId", s._id))
          .first();
        const products = await ctx.db
          .query("products")
          .withIndex("by_store_status", (q) => q.eq("storeId", s._id).eq("status", "published"))
          .collect();
        return {
          id: s._id,
          name: s.name,
          slug: s.slug,
          status: s.status,
          url: storeUrl(s),
          createdAt: s.createdAt,
          ownerEmail: ownerOf.get(s._id)?.email ?? null,
          ownerSuspended: s.ownerId ? suspended.has(s.ownerId) : false,
          logoUrl: settings?.logoId ? await ctx.storage.getUrl(settings.logoId) : null,
          published: products.length,
          ...(money.get(s._id) ?? zero),
        };
      }),
    );

    const totals = [...money.values()].reduce(
      (a, x) => ({ sales: a.sales + x.sales, revenue: a.revenue + x.revenue, sales30: a.sales30 + x.sales30, revenue30: a.revenue30 + x.revenue30 }),
      zero,
    );
    const since30 = Date.now() - 30 * 86_400_000;
    return {
      totals: {
        ...totals,
        accounts: users.length - requests.length,
        newAccounts30: users.filter((u) => u._creationTime >= since30 && !pendingFlags.has(u._id)).length,
        stores: stores.length,
        activeStores: stores.filter((s) => s.status === "active").length,
      },
      signupsOpen: await signupsOpen(ctx),
      requests,
      accounts: accounts.sort((a, b) => b.createdAt - a.createdAt),
      stores: storeRows.sort((a, b) => b.revenue - a.revenue || b.createdAt - a.createdAt),
    };
  },
});

export const setSignupsOpen = mutation({
  args: { open: v.boolean() },
  handler: async (ctx, { open }) => {
    await requireSuperAdmin(ctx);
    const row = await ctx.db.query("platform").first();
    if (row) await ctx.db.patch(row._id, { signupsOpen: open, updatedAt: Date.now() });
    else await ctx.db.insert("platform", { signupsOpen: open, updatedAt: Date.now() });
  },
});

/** Valider une demande d'inscription : le compte peut se connecter et créer sa boutique. */
export const approveAccount = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    await requireSuperAdmin(ctx);
    const flag = await ctx.db
      .query("accountFlags")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (!flag?.pending) throw new ConvexError("Cette demande n'est plus en attente.");
    await ctx.db.patch(flag._id, { pending: false, updatedAt: Date.now() });
  },
});

/** Refuser une demande : le compte est supprimé (l'adresse pourra refaire une demande). */
export const rejectAccount = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    await requireSuperAdmin(ctx);
    const flag = await ctx.db
      .query("accountFlags")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (!flag?.pending) throw new ConvexError("Seule une demande en attente peut être refusée.");
    const owned = await ctx.db.query("stores").withIndex("by_owner", (q) => q.eq("ownerId", userId)).first();
    if (owned) throw new ConvexError("Ce compte possède déjà une boutique.");
    for (const a of await ctx.db.query("authAccounts").withIndex("userIdAndProvider", (q) => q.eq("userId", userId)).collect()) await ctx.db.delete(a._id);
    for (const x of await ctx.db.query("authSessions").withIndex("userId", (q) => q.eq("userId", userId)).collect()) await ctx.db.delete(x._id);
    await ctx.db.delete(flag._id);
    await ctx.db.delete(userId);
  },
});

/** Mettre en pause / remettre en ligne n'importe quelle boutique. */
export const setStoreStatus = mutation({
  args: { storeId: v.id("stores"), status: v.union(v.literal("active"), v.literal("paused")) },
  handler: async (ctx, { storeId, status }) => {
    await requireSuperAdmin(ctx);
    const store = await ctx.db.get(storeId);
    if (!store) throw new ConvexError("Boutique introuvable");
    await ctx.db.patch(storeId, { status });
  },
});

export const flagAccount = internalMutation({
  args: { by: v.id("users"), userId: v.id("users"), suspended: v.boolean() },
  handler: async (ctx, { by, userId, suspended }) => {
    if (!(await isSuperAdmin(ctx, by))) throw new ConvexError("Réservé à l'administrateur de la plateforme.");
    if (by === userId) throw new ConvexError("Tu ne peux pas suspendre ton propre compte.");
    if (suspended && (await isSuperAdmin(ctx, userId))) throw new ConvexError("Un super-administrateur ne peut pas être suspendu.");
    const row = await ctx.db
      .query("accountFlags")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (row) await ctx.db.patch(row._id, { suspended, updatedAt: Date.now() });
    else await ctx.db.insert("accountFlags", { userId, suspended, updatedAt: Date.now() });
  },
});

/** Suspendre (sessions coupées immédiatement) ou réactiver un compte. */
export const suspendAccount = action({
  args: { userId: v.id("users"), suspended: v.boolean() },
  handler: async (ctx, { userId, suspended }) => {
    const by = await getAuthUserId(ctx);
    if (!by) throw new ConvexError("Non autorisé");
    await ctx.runMutation(internal.platform.flagAccount, { by, userId, suspended });
    if (suspended) await invalidateSessions(ctx, { userId });
  },
});

const emailSchema = z.email("Adresse email invalide.").max(120);

/** Créer un compte Chairow pour quelqu'un : mot de passe provisoire envoyé par email (et affiché une fois). */
export const createAccount = action({
  args: { email: v.string(), current: v.string() },
  handler: async (ctx, { email, current }): Promise<{ tempPassword: string; emailed: boolean }> => {
    const parsed = emailSchema.safeParse(email.trim().toLowerCase());
    if (!parsed.success) throw new ConvexError(parsed.error.issues[0]?.message ?? "Adresse email invalide.");
    const { userId, email: by } = await verifyCurrent(ctx, current);
    const ok = await ctx.runQuery(internal.platform.isSuper, { userId });
    if (!ok) throw new ConvexError("Réservé à l'administrateur de la plateforme.");
    const secret = await createInvited(ctx, parsed.data, userId, true);
    const emailed = await ctx.runAction(internal.email.send.adminInvite, { to: parsed.data, tempPassword: secret, invitedBy: by });
    return { tempPassword: secret, emailed };
  },
});

export const isSuper = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => await isSuperAdmin(ctx, userId),
});
