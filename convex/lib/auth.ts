import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/**
 * Super-administrateurs de la plateforme : adresses listées dans la variable d'environnement Convex
 * SUPERADMIN_EMAILS (séparées par des virgules). Ils voient et gèrent tous les comptes et toutes les boutiques.
 */
export function superAdminEmails(): Set<string> {
  return new Set(
    (process.env.SUPERADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function isSuperAdmin(ctx: QueryCtx, userId: Id<"users">): Promise<boolean> {
  const list = superAdminEmails();
  if (list.size === 0) return false;
  const email = (await ctx.db.get(userId))?.email?.trim().toLowerCase();
  return Boolean(email && list.has(email));
}

/** État du compte : en attente de validation, suspendu, ou actif. */
export async function accountState(ctx: QueryCtx, userId: Id<"users">): Promise<"pending" | "suspended" | "active"> {
  const flag = await ctx.db
    .query("accountFlags")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
  if (flag?.pending) return "pending";
  if (flag?.suspended) return "suspended";
  return "active";
}

export async function requireAdmin(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError("Non autorisé");
  const state = await accountState(ctx, userId);
  if (state === "pending") throw new ConvexError("Compte en attente de validation par l'équipe Chairow.");
  if (state === "suspended") throw new ConvexError("Compte suspendu : contacte l'équipe Chairow.");
  return userId;
}

export async function requireSuperAdmin(ctx: QueryCtx) {
  const userId = await requireAdmin(ctx);
  if (!(await isSuperAdmin(ctx, userId))) throw new ConvexError("Réservé à l'administrateur de la plateforme.");
  return userId;
}

export async function isAdmin(ctx: QueryCtx) {
  return (await getAuthUserId(ctx)) !== null;
}

/**
 * Accès à une boutique : son propriétaire, ou un super-administrateur.
 * Une boutique sans propriétaire (antérieure au multi-comptes) n'est plus ouverte à tout compte :
 * avec les inscriptions libres, un nouveau compte y aurait accès. Seul un super-administrateur la voit.
 */
export function canAccessStore(store: Doc<"stores">, userId: Id<"users">, superAdmin = false): boolean {
  return superAdmin || store.ownerId === userId;
}

/** Admin connecté + boutique existante dont il est propriétaire (ou super-admin). Toutes les fonctions du dashboard passent par ici. */
export async function requireStore(ctx: QueryCtx, storeId: Id<"stores">): Promise<Doc<"stores">> {
  const userId = await requireAdmin(ctx);
  const store = await ctx.db.get(storeId);
  // Même message qu'une boutique absente : on ne révèle pas l'existence des boutiques des autres
  if (!store || !canAccessStore(store, userId, store.ownerId !== userId && (await isSuperAdmin(ctx, userId)))) {
    throw new ConvexError("Boutique introuvable");
  }
  return store;
}

/** Vérifie qu'un document appartient bien à la boutique courante (anti-mélange entre boutiques). */
export function ownedBy<T extends { storeId: Id<"stores"> }>(doc: T | null, storeId: Id<"stores">, label = "Élément"): T {
  if (!doc || doc.storeId !== storeId) throw new ConvexError(`${label} introuvable dans cette boutique.`);
  return doc;
}
