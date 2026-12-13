"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import { useDeferredValue, useState } from "react";
import { Ban, Check, Copy, ExternalLink, Loader2, Pause, Play, RotateCcw, Search, ShieldCheck, Store, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { Money } from "@/components/admin/ui";
import { visitStore } from "@/hooks/use-current-store";
import { useRouter } from "next/navigation";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";

const date = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");

/** Tableau de bord de la plateforme : tous les comptes et toutes les boutiques (super-administrateurs seulement). */
export default function PlatformPage() {
  const me = useQuery(api.platform.me);
  const data = useQuery(api.platform.overview, me?.superAdmin ? {} : "skip");

  if (me && !me.superAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 pt-16 text-center">
        <h1 className="font-heading text-3xl">Accès réservé</h1>
        <p className="mt-2 text-muted-foreground">Cette page est réservée à l&apos;administrateur de la plateforme.</p>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex justify-center pt-24">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const t = data.totals;
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 pb-24 lg:px-0">
      <div>
        <h1 className="flex items-center gap-3 font-heading text-4xl">
          <ShieldCheck className="size-8 stroke-[1.5]" /> Plateforme
        </h1>
        <p className="mt-1 text-[0.95rem] text-muted-foreground">Tous les comptes et toutes les boutiques Chairow. Visible seulement par toi.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Revenu total" value={<Money value={t.revenue} />} hint={`${t.sales} ventes`} />
        <Stat label="30 derniers jours" value={<Money value={t.revenue30} />} hint={`${t.sales30} ventes`} />
        <Stat label="Comptes" value={t.accounts} hint={`+${t.newAccounts30} en 30 jours`} />
        <Stat label="Boutiques" value={t.stores} hint={`${t.activeStores} en ligne`} />
      </div>

      <Requests rows={data.requests} />

      <Payouts rows={data.payouts} />

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <SignupsCard open={data.signupsOpen} />
        <CreateAccountCard />
      </div>

      <Accounts rows={data.accounts} />
      <Stores rows={data.stores} />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-3xl bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Card({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-border p-5 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {desc && <p className="mt-0.5 text-sm text-muted-foreground">{desc}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function SignupsCard({ open }: { open: boolean }) {
  const set = useMutation(api.platform.setSignupsOpen);
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Demandes d'inscription" desc="Ouvertes : n'importe qui peut demander un compte depuis la page de connexion ; il reste bloqué jusqu'à ta validation. Fermées : comptes sur invitation seulement.">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold", open ? "bg-[var(--success-bg)] text-[var(--success-fg)]" : "bg-[#fef3c7] text-[#92400e]")}>
          {open ? <Check className="size-4" /> : <Pause className="size-4" />} {open ? "Acceptées" : "Fermées (invitation seulement)"}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await set({ open: !open });
            } catch (e) {
              toast.error(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
          className="h-11 rounded-xl bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-60"
        >
          {open ? "Ne plus accepter de demandes" : "Accepter les demandes"}
        </button>
      </div>
    </Card>
  );
}

function CreateAccountCard() {
  const create = useAction(api.platform.createAccount);
  const [email, setEmail] = useState("");
  const [current, setCurrent] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ email: string; tempPassword: string; emailed: boolean } | null>(null);

  return (
    <Card title="Créer un compte" desc="Un mot de passe provisoire est envoyé par email à la personne ; elle le change à sa première connexion.">
      {done ? (
        <div className="space-y-3 text-sm">
          <p>
            Compte créé pour <strong>{done.email}</strong>. {done.emailed ? "Le mot de passe provisoire lui a été envoyé par email." : "L'email n'a pas pu partir : transmets-lui ce mot de passe provisoire."}
          </p>
          <div className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2">
            <code className="flex-1 font-mono text-base">{done.tempPassword}</code>
            <button
              type="button"
              aria-label="Copier le mot de passe"
              onClick={() => {
                void navigator.clipboard.writeText(done.tempPassword);
                toast.success("Copié");
              }}
              className="flex size-9 items-center justify-center rounded-lg hover:bg-card"
            >
              <Copy className="size-4" />
            </button>
          </div>
          <button type="button" onClick={() => setDone(null)} className="font-semibold underline-offset-4 hover:underline">
            Créer un autre compte
          </button>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const r = await create({ email, current });
              setDone({ email: email.trim().toLowerCase(), ...r });
              setEmail("");
              setCurrent("");
            } catch (err) {
              toast.error(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email de la personne"
            autoComplete="off"
            className="h-12 w-full rounded-xl border border-border px-3 text-base outline-none focus:ring-2 focus:ring-foreground/10"
          />
          <input
            type="password"
            required
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder="Ton mot de passe (pour confirmer)"
            autoComplete="current-password"
            className="h-12 w-full rounded-xl border border-border px-3 text-base outline-none focus:ring-2 focus:ring-foreground/10"
          />
          <button type="submit" disabled={busy} className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand px-5 font-semibold text-brand-foreground hover:bg-brand-hover disabled:opacity-60">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />} Créer le compte
          </button>
        </form>
      )}
    </Card>
  );
}

/** Demandes d'inscription en attente : valider ouvre le compte, refuser le supprime. */
function Requests({ rows }: { rows: { id: Id<"users">; email: string; requestedAt: number }[] }) {
  const approve = useMutation(api.platform.approveAccount);
  const reject = useMutation(api.platform.rejectAccount);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const run = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(id);
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  };
  return (
    <section className={cn("rounded-3xl p-5 sm:p-6", rows.length ? "bg-[#fef3c7]/60" : "border border-border")}>
      <h2 className="text-lg font-semibold">Comptes à valider ({rows.length})</h2>
      {rows.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">Aucune demande en attente. Les nouvelles demandes apparaissent ici.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border/70">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{r.email}</p>
                <p className="text-xs text-muted-foreground">Demande du {new Date(r.requestedAt).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
              </div>
              <button
                type="button"
                disabled={busy === r.id}
                onClick={() => run(r.id, () => approve({ userId: r.id }), `Compte ${r.email} validé.`)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-60"
              >
                {busy === r.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Valider
              </button>
              {confirm === r.id ? (
                <button
                  type="button"
                  disabled={busy === r.id}
                  onClick={() => run(r.id, () => reject({ userId: r.id }), "Demande refusée, compte supprimé.")}
                  className="h-10 rounded-xl bg-destructive px-4 text-sm font-semibold text-white disabled:opacity-60"
                >
                  Confirmer le refus
                </button>
              ) : (
                <button type="button" onClick={() => setConfirm(r.id)} className="h-10 rounded-xl px-4 text-sm font-semibold text-destructive hover:bg-destructive/10">
                  Refuser
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Remet le solde retirable d'une boutique au solde réel (retraits faits directement sur SasPay). */
function AdjustBalance({ storeId, name, available }: { storeId: Id<"stores">; name: string; available: number }) {
  const adjust = useMutation(api.platform.adjustBalance);
  const [open, setOpen] = useState(false);
  const [keep, setKeep] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <div className="flex flex-col items-end">
        <Money value={available} className="font-semibold" />
        <button type="button" onClick={() => { setOpen(true); setKeep(String(available)); }} className="text-xs font-semibold underline underline-offset-2">
          Ajuster au solde réel
        </button>
      </div>
    );
  }
  const value = Math.floor(Number(keep.replace(/\s/g, "")) || 0);
  return (
    <div className="flex min-w-56 flex-col items-end gap-1.5">
      <label className="text-xs text-muted-foreground">Solde réellement disponible (F CFA)</label>
      <input inputMode="numeric" value={keep} onChange={(e) => setKeep(e.target.value.replace(/[^\d]/g, ""))} className="h-9 w-32 rounded-lg border border-border px-2 text-right font-semibold" />
      <p className="max-w-56 text-right text-xs text-muted-foreground">
        {available - value > 0 ? `${new Intl.NumberFormat("fr-FR").format(available - value)} F CFA seront marqués « déjà retirés sur SasPay ».` : "Le solde ne peut que baisser."}
      </p>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setOpen(false)} className="h-8 rounded-lg px-2 text-xs font-semibold hover:bg-surface">
          Annuler
        </button>
        <button
          type="button"
          disabled={busy || value >= available}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await adjust({ storeId, keep: value });
              toast.success(`${name} : solde retirable ${new Intl.NumberFormat("fr-FR").format(r.available)} F CFA.`);
              setOpen(false);
            } catch (e) {
              toast.error(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
          className="h-8 rounded-lg bg-foreground px-3 text-xs font-semibold text-background disabled:opacity-50"
        >
          {busy ? "…" : "Confirmer"}
        </button>
      </div>
    </div>
  );
}

type PayoutRowP = {
  id: Id<"payouts">;
  createdAt: number;
  completedAt: number | null;
  status: string;
  amount: number;
  currency: string;
  label: string;
  method: string;
  msisdn: string;
  country: string | null;
  reference: string | null;
  fees: number;
  reason: string | null;
  storeName: string;
  ownerEmail: string | null;
};

const fmtWhen = (t: number) => new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const fmtMoney = (n: number, c: string) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n)} ${c === "XOF" ? "F CFA" : c}`;

/** Demandes de retrait : à payer à la main sur SasPay, puis à marquer payées (ou refusées). */
function Payouts({ rows }: { rows: PayoutRowP[] }) {
  const paid = useMutation(api.platform.markPayoutPaid);
  const reject = useMutation(api.platform.rejectPayout);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; mode: "paid" | "reject" } | null>(null);
  const [text, setText] = useState("");
  const todo = rows.filter((r) => r.status === "pending");
  const done = rows.filter((r) => r.status !== "pending");
  const run = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(id);
    try {
      await fn();
      toast.success(ok);
      setOpen(null);
      setText("");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const copy = (v: string) => {
    void navigator.clipboard.writeText(v);
    toast.success("Copié");
  };
  return (
    <section id="retraits" className={cn("scroll-mt-24 rounded-3xl p-5 sm:p-6", todo.length ? "bg-[#fef3c7]/60" : "border border-border")}>
      <h2 className="text-lg font-semibold">Retraits à payer ({todo.length})</h2>
      <p className="mt-1 text-sm text-muted-foreground">Envoie exactement le montant « À envoyer » depuis SasPay sur le numéro indiqué (les frais sont déjà retenus sur le solde du vendeur), puis marque la demande payée : le vendeur reçoit un email.</p>
      {todo.length > 0 && (
        <ul className="mt-3 divide-y divide-border/70">
          {todo.map((r) => (
            <li key={r.id} className="py-3">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold">À envoyer : {fmtMoney(r.amount, r.currency)}</p>
                  <p className="text-xs text-muted-foreground">Frais SasPay prévus : {fmtMoney(r.fees, r.currency)} (déjà retenus sur le solde du vendeur)</p>
                  <p className="text-sm">
                    <span className="font-semibold">{r.storeName}</span>
                    {r.ownerEmail ? ` · ${r.ownerEmail}` : ""}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                    {r.label} ({r.method}{r.country ? ` · ${r.country}` : ""}) ·
                    <button type="button" onClick={() => copy(`+${r.msisdn}`)} className="inline-flex items-center gap-1 font-semibold text-foreground underline-offset-2 hover:underline">
                      +{r.msisdn} <Copy className="size-3.5" />
                    </button>
                  </p>
                  <p className="text-xs text-muted-foreground">Demandé le {fmtWhen(r.createdAt)}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setOpen({ id: r.id, mode: "paid" }); setText(""); }} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-foreground px-4 text-sm font-semibold text-background">
                    <Check className="size-4" /> Payé
                  </button>
                  <button type="button" onClick={() => { setOpen({ id: r.id, mode: "reject" }); setText(""); }} className="h-10 rounded-xl px-4 text-sm font-semibold text-destructive hover:bg-destructive/10">
                    Refuser
                  </button>
                </div>
              </div>
              {open?.id === r.id && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={open.mode === "paid" ? "Référence SasPay (facultatif)" : "Motif du refus (envoyé au vendeur)"}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-card px-3"
                  />
                  <button
                    type="button"
                    disabled={busy === r.id || (open.mode === "reject" && !text.trim())}
                    onClick={() =>
                      open.mode === "paid"
                        ? run(r.id, () => paid({ payoutId: r.id, reference: text || undefined }), "Retrait marqué payé, vendeur prévenu.")
                        : run(r.id, () => reject({ payoutId: r.id, reason: text }), "Retrait refusé, montant rendu au vendeur.")
                    }
                    className={cn("inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white disabled:opacity-50", open.mode === "paid" ? "bg-[#15803d]" : "bg-destructive")}
                  >
                    {busy === r.id && <Loader2 className="size-4 animate-spin" />} {open.mode === "paid" ? "Confirmer : payé" : "Confirmer le refus"}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-semibold">Derniers retraits traités ({done.length})</summary>
          <ul className="mt-2 divide-y divide-border/70 text-sm">
            {done.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="font-semibold">{fmtMoney(r.amount, r.currency)}</span>
                <span className="text-muted-foreground">{r.storeName} · +{r.msisdn}</span>
                <span className={cn("ml-auto font-semibold", r.status === "success" ? "text-[#15803d]" : "text-destructive")}>
                  {r.status === "success" ? `Payé${r.reference ? ` · ${r.reference}` : ""}` : `Refusé${r.reason ? ` · ${r.reason}` : ""}`}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

type AccountRow = {
  id: Id<"users">;
  email: string;
  createdAt: number;
  lastLoginAt: number | null;
  stores: number;
  sales: number;
  revenue: number;
  revenue30: number;
  suspended: boolean;
  superAdmin: boolean;
  me: boolean;
};

function useFilter<T>(rows: T[], text: (r: T) => string) {
  const [q, setQ] = useState("");
  const query = useDeferredValue(q.trim().toLowerCase());
  return { q, setQ, rows: query ? rows.filter((r) => text(r).toLowerCase().includes(query)) : rows };
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="flex h-11 w-full max-w-xs items-center gap-2 rounded-xl border border-border px-3">
      <Search className="size-4 text-muted-foreground" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" />
    </label>
  );
}

function Accounts({ rows }: { rows: AccountRow[] }) {
  const suspend = useAction(api.platform.suspendAccount);
  const [busy, setBusy] = useState<string | null>(null);
  const f = useFilter(rows, (r) => r.email);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-bold">Comptes ({rows.length})</h2>
        <SearchBox value={f.q} onChange={f.setQ} placeholder="Rechercher un email" />
      </div>
      <div className="overflow-x-auto rounded-3xl border border-border">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-surface text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Compte</th>
              <th className="px-4 py-3 font-medium">Inscrit le</th>
              <th className="px-4 py-3 font-medium">Dernière connexion</th>
              <th className="px-4 py-3 text-right font-medium">Boutiques</th>
              <th className="px-4 py-3 text-right font-medium">Revenu</th>
              <th className="px-4 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {f.rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-4 py-3">
                  <span className="font-semibold">{r.email || "(sans email)"}</span>
                  {r.me && <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-xs">toi</span>}
                  {r.superAdmin && !r.me && <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-xs">super-admin</span>}
                  {r.suspended && <span className="ml-2 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">suspendu</span>}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{date(r.createdAt)}</td>
                <td className="px-4 py-3 text-muted-foreground">{date(r.lastLoginAt)}</td>
                <td className="px-4 py-3 text-right tabular">{r.stores}</td>
                <td className="px-4 py-3 text-right">
                  <Money value={r.revenue} className="font-semibold" />
                  <span className="block text-xs text-muted-foreground">{r.sales} ventes</span>
                </td>
                <td className="px-4 py-3 text-right">
                  {!r.me && !r.superAdmin && (
                    <button
                      type="button"
                      disabled={busy === r.id}
                      onClick={async () => {
                        setBusy(r.id);
                        try {
                          await suspend({ userId: r.id, suspended: !r.suspended });
                          toast.success(r.suspended ? "Compte réactivé." : "Compte suspendu : ses sessions sont coupées.");
                        } catch (e) {
                          toast.error(errorMessage(e));
                        } finally {
                          setBusy(null);
                        }
                      }}
                      className={cn(
                        "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold disabled:opacity-60",
                        r.suspended ? "bg-surface hover:bg-[#eceeec]" : "text-destructive hover:bg-destructive/10",
                      )}
                    >
                      {busy === r.id ? <Loader2 className="size-4 animate-spin" /> : r.suspended ? <RotateCcw className="size-4" /> : <Ban className="size-4" />}
                      {r.suspended ? "Réactiver" : "Suspendre"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

type StoreRowP = {
  id: Id<"stores">;
  name: string;
  slug: string;
  status: "active" | "paused";
  url: string;
  createdAt: number;
  ownerEmail: string | null;
  ownerSuspended: boolean;
  logoUrl: string | null;
  published: number;
  available: number;
  sales: number;
  revenue: number;
  sales30: number;
  revenue30: number;
};

function Stores({ rows }: { rows: StoreRowP[] }) {
  const setStatus = useMutation(api.platform.setStoreStatus);
  const router = useRouter();
  const select = (slug: string, goTo: string) => {
    visitStore(slug);
    router.push(goTo);
  };
  const [busy, setBusy] = useState<string | null>(null);
  const f = useFilter(rows, (r) => `${r.name} ${r.slug} ${r.ownerEmail ?? ""}`);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-bold">Boutiques ({rows.length})</h2>
        <SearchBox value={f.q} onChange={f.setQ} placeholder="Nom, adresse ou propriétaire" />
      </div>
      <div className="overflow-x-auto rounded-3xl border border-border">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-surface text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Boutique</th>
              <th className="px-4 py-3 font-medium">Propriétaire</th>
              <th className="px-4 py-3 text-right font-medium">Produits</th>
              <th className="px-4 py-3 text-right font-medium">30 jours</th>
              <th className="px-4 py-3 text-right font-medium">Total</th>
              <th className="px-4 py-3 text-right font-medium">Solde retirable</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {f.rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-foreground text-background">
                      {r.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.logoUrl} alt="" className="size-full object-cover" />
                      ) : (
                        <Store className="size-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {r.name}{" "}
                        <span className={cn("ml-1 rounded-full px-2 py-0.5 text-xs font-semibold", r.status === "active" ? "bg-[var(--success-bg)] text-[var(--success-fg)]" : "bg-[#fef3c7] text-[#92400e]")}>
                          {r.status === "active" ? "En ligne" : "En pause"}
                        </span>
                      </p>
                      <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                        {r.url.replace(/^https?:\/\//, "")} <ExternalLink className="size-3" />
                      </a>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {r.ownerEmail ?? "—"}
                  {r.ownerSuspended && <span className="ml-1 text-xs font-semibold text-destructive">(suspendu)</span>}
                </td>
                <td className="px-4 py-3 text-right tabular">{r.published}</td>
                <td className="px-4 py-3 text-right">
                  <Money value={r.revenue30} />
                  <span className="block text-xs text-muted-foreground">{r.sales30} ventes</span>
                </td>
                <td className="px-4 py-3 text-right">
                  <Money value={r.revenue} className="font-semibold" />
                  <span className="block text-xs text-muted-foreground">{r.sales} ventes</span>
                </td>
                <td className="px-4 py-3 text-right">
                  <AdjustBalance storeId={r.id} name={r.name} available={r.available} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1.5">
                    <button type="button" onClick={() => select(r.slug, "/admin")} className="h-9 rounded-lg bg-surface px-3 text-sm font-semibold hover:bg-[#eceeec]">
                      Gérer
                    </button>
                    <button
                      type="button"
                      disabled={busy === r.id}
                      title={r.status === "active" ? "Mettre en pause" : "Remettre en ligne"}
                      aria-label={r.status === "active" ? `Mettre ${r.name} en pause` : `Remettre ${r.name} en ligne`}
                      onClick={async () => {
                        setBusy(r.id);
                        try {
                          await setStatus({ storeId: r.id, status: r.status === "active" ? "paused" : "active" });
                        } catch (e) {
                          toast.error(errorMessage(e));
                        } finally {
                          setBusy(null);
                        }
                      }}
                      className="flex size-9 items-center justify-center rounded-lg hover:bg-surface disabled:opacity-60"
                    >
                      {busy === r.id ? <Loader2 className="size-4 animate-spin" /> : r.status === "active" ? <Pause className="size-4" /> : <Play className="size-4" />}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
