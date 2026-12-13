"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import type { FunctionArgs, FunctionReference, FunctionReturnType } from "convex/server";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

export type StoreRow = FunctionReturnType<typeof api.stores.list>[number];

type Ctx = { store: StoreRow; stores: StoreRow[]; select: (slug: string, goTo?: string) => void; exitVisit: () => void };
const StoreCtx = createContext<Ctx | null>(null);
const KEY = "ds_current_store";
const VISIT_KEY = "ds_visit_store";
const VISIT_EVENT = "ds-visit";

function readVisit(): string | null {
  try {
    return sessionStorage.getItem(VISIT_KEY);
  } catch {
    return null;
  }
}

/** Super-admin : ouvrir la boutique d'un autre compte (onglet courant seulement, jamais retenue durablement). */
export function visitStore(slug: string | null) {
  try {
    if (slug) sessionStorage.setItem(VISIT_KEY, slug);
    else sessionStorage.removeItem(VISIT_KEY);
  } catch {}
  window.dispatchEvent(new Event(VISIT_EVENT));
}

/**
 * Boutique courante du dashboard. Priorité : ?boutique=slug (liens des emails) > dernier choix (localStorage) > 1re boutique.
 * Les enfants ne sont rendus qu'une fois la boutique connue : useStoreId() est donc toujours défini.
 */
export function CurrentStoreProvider({ children, fallback, empty }: { children: ReactNode; fallback: ReactNode; empty: ReactNode }) {
  const [visit, setVisit] = useState<string | null>(null);
  useEffect(() => {
    const sync = () => setVisit(readVisit());
    sync();
    window.addEventListener(VISIT_EVENT, sync);
    return () => window.removeEventListener(VISIT_EVENT, sync);
  }, []);
  const stores = useQuery(api.stores.list, visit ? { visit } : {});
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [slug, setSlug] = useState<string | null>(null);

  useEffect(() => {
    const fromUrl = params.get("boutique");
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture après hydratation (URL / localStorage)
    setSlug(fromUrl ?? saved);
    if (fromUrl) {
      try {
        localStorage.setItem(KEY, fromUrl);
      } catch {}
    }
  }, [params]);

  const select = useCallback(
    (next: string, goTo?: string) => {
      visitStore(null);
      setSlug(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {}
      // On revient à l'accueil de la boutique choisie (les pages de détail n'existent pas dans l'autre boutique)
      router.push(goTo ?? (pathname.startsWith("/admin/boutiques") ? pathname : "/admin"));
    },
    [router, pathname],
  );

  const exitVisit = useCallback(() => {
    visitStore(null);
    router.push("/admin/plateforme");
  }, [router]);

  const own = useMemo(() => (stores ?? []).filter((s) => !s.ownerEmail), [stores]);
  const value = useMemo<Ctx | null>(() => {
    if (!stores) return null;
    const visited = visit ? stores.find((s) => s.slug === visit && s.ownerEmail) : undefined;
    const store = visited ?? own.find((s) => s.slug === slug) ?? own[0];
    if (!store) return null;
    return { store, stores: visited ? [...own, visited] : own, select, exitVisit };
  }, [stores, own, visit, slug, select, exitVisit]);

  if (stores && !value) return <>{empty}</>;
  if (!value) return <>{fallback}</>;
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useCurrentStore(): Ctx {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useCurrentStore hors de CurrentStoreProvider");
  return ctx;
}

export function useStoreId(): Id<"stores"> {
  return useCurrentStore().store._id;
}

// ── Hooks Convex « scopés » : injectent automatiquement storeId ──────────

type WithStore = { storeId: Id<"stores"> };
type Without<R extends FunctionReference<"query" | "mutation" | "action">> = Omit<FunctionArgs<R>, "storeId">;

export function useStoreQuery<Q extends FunctionReference<"query">>(ref: Q, args: Without<Q> | "skip"): FunctionReturnType<Q> | undefined {
  const storeId = useStoreId();
  return useQuery(ref, (args === "skip" ? "skip" : { ...args, storeId }) as FunctionArgs<Q> & WithStore);
}

export function useStoreMutation<M extends FunctionReference<"mutation">>(ref: M) {
  const storeId = useStoreId();
  const mutate = useMutation(ref);
  return useCallback((args: Without<M>) => mutate({ ...args, storeId } as FunctionArgs<M>), [mutate, storeId]);
}

export function useStoreAction<A extends FunctionReference<"action">>(ref: A) {
  const storeId = useStoreId();
  const run = useAction(ref);
  return useCallback((args: Without<A>) => run({ ...args, storeId } as FunctionArgs<A>), [run, storeId]);
}
