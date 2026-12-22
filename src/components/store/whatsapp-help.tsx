import { WhatsAppIcon } from "@/components/shared/whatsapp-icon";
import { waLink } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Bouton d'aide WhatsApp. Le client ouvre lui-même la discussion avec un message déjà écrit (produit, commande) :
 * le vendeur peut alors lui répondre librement, sans lui écrire à froid.
 */
export function WhatsAppHelp({ whatsapp, label, message, className }: { whatsapp?: string; label: string; message: string; className?: string }) {
  if (!whatsapp) return null;
  return (
    <a
      href={waLink(whatsapp, message)}
      target="_blank"
      rel="noreferrer"
      className={cn("flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-center font-semibold transition hover:bg-surface", className)}
    >
      <WhatsAppIcon className="size-5 shrink-0" /> {label}
    </a>
  );
}
