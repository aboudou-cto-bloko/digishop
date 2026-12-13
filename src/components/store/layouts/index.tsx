"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LayoutProps } from "../types";
import { EditorialLayout } from "./editorial";
import { GridLayout } from "./grid";
import { SpotlightLayout } from "./spotlight";

/** Sans accents ni majuscules, pour une recherche tolérante (« formation » trouve « Formation vidéo »). */
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function StoreHome(props: LayoutProps) {
  const { products } = props;
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "fr")), [products]);
  const listed = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return products.filter((p) => {
      if (cat && p.category !== cat) return false;
      if (!words.length) return true;
      const hay = norm(`${p.title} ${p.tagline ?? ""} ${p.category ?? ""}`);
      return words.every((w) => hay.includes(w));
    });
  }, [products, q, cat]);

  // Recherche dès 5 produits, catégories dès qu'il y en a au moins deux
  const showSearch = products.length >= 5;
  const showCats = categories.length >= 2;
  const toolbar =
    showSearch || showCats ? (
      <div className="mb-5 space-y-3">
        {showSearch && (
          <label className="flex h-12 items-center gap-2 rounded-2xl bg-card px-4">
            <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un produit" aria-label="Rechercher un produit" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" />
            {q && (
              <button type="button" onClick={() => setQ("")} aria-label="Effacer la recherche" className="flex size-8 items-center justify-center rounded-full hover:bg-surface">
                <X className="size-4" />
              </button>
            )}
          </label>
        )}
        {showCats && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {[null, ...categories].map((c) => (
              <button
                key={c ?? "__all"}
                type="button"
                onClick={() => setCat(c)}
                aria-pressed={cat === c}
                className={cn("h-10 shrink-0 rounded-full px-4 text-sm font-semibold", cat === c ? "bg-foreground text-background" : "bg-card hover:bg-surface")}
              >
                {c ?? "Tout"}
              </button>
            ))}
          </div>
        )}
      </div>
    ) : null;

  const p = { ...props, toolbar, listed };
  if (props.theme.layout === "editorial") return <EditorialLayout {...p} />;
  if (props.theme.layout === "spotlight") return <SpotlightLayout {...p} />;
  return <GridLayout {...p} />;
}
