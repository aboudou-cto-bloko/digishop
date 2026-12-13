"use client";

import { useMutation, useQuery } from "convex/react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Loader2, Mail, ShoppingBag } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { errorMessage, fmtDate } from "@/lib/format";
import { formatMoney } from "@/lib/geo";

/**
 * « Mes achats » : sans lien signé, formulaire email (le lien arrive par email) ;
 * avec un lien valide, la liste des achats et leur page de téléchargement.
 */
export function MyPurchases({ storeId }: { storeId: Id<"stores"> }) {
  const params = useSearchParams();
  const email = params.get("e");
  const exp = Number(params.get("x"));
  const sig = params.get("s");
  const signed = Boolean(email && exp && sig);
  const data = useQuery(api.purchases.list, signed ? { storeId, email: email!, exp, sig: sig! } : "skip");

  if (!signed) return <RequestLink storeId={storeId} />;
  if (data === undefined) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!data.ok) {
    return (
      <div className="space-y-4">
        <p className="rounded-2xl bg-card p-5 text-center">{data.reason === "expire" ? "Ce lien a expiré." : "Ce lien n'est pas valide."} Demande un nouveau lien ci-dessous.</p>
        <RequestLink storeId={storeId} />
      </div>
    );
  }
  return (
    <section className="rounded-[28px] bg-card p-6 sm:p-8">
      <h1 className="font-heading text-[2rem] leading-tight sm:text-4xl">Mes achats</h1>
      <p className="mt-1 text-sm text-muted-foreground">{data.email}</p>
      {data.purchases.length === 0 ? (
        <p className="mt-6 text-muted-foreground">Aucun achat trouvé pour cette adresse dans cette boutique.</p>
      ) : (
        <ul className="mt-6 divide-y divide-border">
          {data.purchases.map((p) => (
            <li key={p.id}>
              <a href={p.url} className="flex items-center gap-3 py-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface">
                  <ShoppingBag className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.title}</span>
                  <span className="block text-sm text-muted-foreground">
                    {fmtDate(p.paidAt)} · {formatMoney(p.amount, p.currency)} · n° {p.number}
                  </span>
                </span>
                <span className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-brand px-4 text-sm font-semibold text-brand-foreground">
                  Accéder <ArrowRight className="size-4" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RequestLink({ storeId }: { storeId: Id<"stores"> }) {
  const request = useMutation(api.purchases.requestLink);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="rounded-[28px] bg-card p-6 sm:p-8">
      <h1 className="font-heading text-[2rem] leading-tight sm:text-4xl">Mes achats</h1>
      {sent ? (
        <div className="mt-4 flex gap-3 rounded-2xl bg-surface p-4">
          <Mail className="mt-0.5 size-5 shrink-0" />
          <p>
            Si <span className="font-semibold">{email}</span> a déjà acheté dans cette boutique, tu vas recevoir un email avec le lien vers tes achats. Pense à regarder dans les spams.
          </p>
        </div>
      ) : (
        <>
          <p className="mt-2 text-muted-foreground">Saisis l&apos;email utilisé lors de ton achat : on t&apos;envoie un lien pour retrouver et télécharger tous tes produits.</p>
          <form
            className="mt-5 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError(null);
              try {
                await request({ storeId, email });
                setSent(true);
              } catch (err) {
                setError(errorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ton@email.com"
              className="h-12 w-full rounded-xl border border-border bg-background px-4 text-base"
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-brand-foreground disabled:opacity-60">
              {busy && <Loader2 className="size-4 animate-spin" />} Recevoir mon lien
            </button>
          </form>
        </>
      )}
    </section>
  );
}
