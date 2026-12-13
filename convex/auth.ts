import { superAdminEmails } from "./lib/auth";
import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";
import { ConvexError } from "convex/values";

// Comptes Chairow :
//  - Tout premier compte : ADMIN_EMAIL + code d'installation (ADMIN_SETUP_CODE).
//  - Ensuite : demande d'inscription depuis /login (si la plateforme les accepte) : le compte reste EN ATTENTE
//    jusqu'à sa validation par un super-administrateur (page Plateforme). Les invités sont validés d'office.
//  - Chaque compte a ses propres boutiques ; les super-administrateurs (SUPERADMIN_EMAILS) voient tout.
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Password({
      profile(params) {
        const email = String(params.email ?? "").trim().toLowerCase();
        if (params.flow === "signUp") {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ConvexError("Adresse email invalide.");
          // Le compte d'installation reste protégé par son code
          const admin = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
          const setup = process.env.ADMIN_SETUP_CODE?.trim();
          if (admin && email === admin && setup && String(params.setupCode ?? "").trim() !== setup) {
            throw new ConvexError("Code d'installation incorrect.");
          }
        }
        return { email };
      },
    }),
  ],
  callbacks: {
    // Garde-fou transactionnel : un nouveau compte doit être le compte d'installation, invité, ou inscrit librement
    async afterUserCreatedOrUpdated(ctx, { userId, existingUserId, profile }) {
      if (existingUserId) return;
      const email = String(profile.email ?? "").trim().toLowerCase();
      const users = await ctx.db.query("users").take(2);
      if (users.length <= 1) {
        const admin = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
        if (!admin || email !== admin) throw new ConvexError("Cet email n'a pas accès au dashboard.");
        return;
      }
      // Super-administrateurs (SUPERADMIN_EMAILS) : jamais en attente de validation
      if (superAdminEmails().has(email)) return;
      const invite = (
        await ctx.db
          .query("adminInvites")
          .filter((q) => q.eq(q.field("email"), email)) // contexte non typé ici ; table minuscule
          .collect()
      ).find((i) => !i.usedAt);
      if (invite) {
        await ctx.db.patch(invite._id, { usedAt: Date.now() });
        return;
      }
      const platform = await ctx.db.query("platform").first();
      const open = platform ? Boolean(platform.signupsOpen) : true;
      if (!open) throw new ConvexError("Les inscriptions sont fermées : demande une invitation.");
      // Compte créé mais bloqué tant qu'un super-administrateur ne l'a pas validé
      await ctx.db.insert("accountFlags", { userId, suspended: false, pending: true, requestedAt: Date.now(), updatedAt: Date.now() });
    },
  },
});
