"use client";

import { Eye, EyeOff, Star } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { EmptyState, Panel } from "@/components/admin/ui";
import { Stars } from "@/components/store/conversion/blocks";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage, fmtDate } from "@/lib/format";
import { useStoreMutation, useStoreQuery } from "@/hooks/use-current-store";

/** Avis laissés par les acheteurs depuis leur page de téléchargement (achat vérifié). */
export default function ReviewsPage() {
  const data = useStoreQuery(api.reviews.list, {});
  const setStatus = useStoreMutation(api.reviews.setStatus);

  const toggle = async (id: Id<"reviews">, status: "published" | "hidden") => {
    try {
      await setStatus({ id, status });
      toast.success(status === "hidden" ? "Avis masqué de la boutique" : "Avis de nouveau visible");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (data === undefined) return <Skeleton className="h-64 rounded-3xl" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Avis clients</h1>
        {data.published > 0 && (
          <span className="flex items-center gap-2 text-sm font-semibold">
            <Stars value={data.average} /> {data.average.toFixed(1).replace(".", ",")} · {data.published} avis publiés
          </span>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Après l&apos;achat, chaque client peut noter le produit depuis sa page de téléchargement. Son avis apparaît sur la fiche avec « Achat vérifié ». Tu peux masquer un avis, pas le modifier.
      </p>
      {data.items.length === 0 ? (
        <Panel>
          <EmptyState icon={<Star />} title="Pas encore d'avis" text="Les avis de tes acheteurs apparaîtront ici dès qu'ils en laisseront." />
        </Panel>
      ) : (
        <Panel className="divide-y divide-border">
          {data.items.map((r) => (
            <div key={r.id} className={`flex flex-col gap-2 py-4 sm:flex-row sm:items-start ${r.status === "hidden" ? "opacity-55" : ""}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Stars value={r.rating} />
                  <span className="font-semibold">{r.name}</span>
                  <span className="text-sm text-muted-foreground">
                    · {r.product} · {fmtDate(r.createdAt)}
                  </span>
                  {r.status === "hidden" && <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold">Masqué</span>}
                </div>
                <p className="mt-1.5 text-[0.95rem] leading-relaxed [overflow-wrap:anywhere]">« {r.text} »</p>
              </div>
              <button
                type="button"
                onClick={() => toggle(r.id, r.status === "hidden" ? "published" : "hidden")}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-xl border border-border px-3 text-sm font-semibold hover:bg-surface"
              >
                {r.status === "hidden" ? (
                  <>
                    <Eye className="size-4" /> Afficher
                  </>
                ) : (
                  <>
                    <EyeOff className="size-4" /> Masquer
                  </>
                )}
              </button>
            </div>
          ))}
        </Panel>
      )}
    </div>
  );
}
