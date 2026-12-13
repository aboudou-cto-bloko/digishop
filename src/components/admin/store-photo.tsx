"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { Camera, Loader2, Store } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { squareImage } from "@/lib/image-prep";
import { uploadToConvex } from "@/lib/upload";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Photo (ou logo) d'une boutique, modifiable d'un clic : recadrée en carré et compressée avant l'envoi.
 * Remplace l'icône Chairow partout pour cette boutique : onglet du navigateur, appli installée, en-tête, dashboard.
 */
export function StorePhoto({ storeId, url, className }: { storeId: Id<"stores">; url: string | null | undefined; className?: string }) {
  const genUrl = useMutation(api.settings.generateUploadUrl);
  const save = useMutation(api.settings.updateSettings);
  const [busy, setBusy] = useState(false);

  const onFile = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Choisis une image (photo JPG, PNG ou WebP).");
    if (file.size > 20 * 1024 * 1024) return toast.error("Image trop lourde (20 Mo max).");
    setBusy(true);
    try {
      const square = await squareImage(file);
      const id = await uploadToConvex(await genUrl(), square);
      await save({ storeId, logoId: id as Id<"_storage"> });
      toast.success("Photo de la boutique enregistrée.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <label
      title={url ? "Changer la photo de la boutique" : "Ajouter une photo de la boutique"}
      className={cn("group relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl bg-foreground text-background", className)}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <Store className="size-5" />
      )}
      <span className={cn("absolute inset-0 flex items-center justify-center bg-black/45 text-white transition-opacity", busy ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100")}>
        {busy ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
      </span>
      {!url && !busy && (
        <span className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border-2 border-background bg-brand text-brand-foreground">
          <Camera className="size-3" />
        </span>
      )}
      <span className="sr-only">{url ? "Changer la photo de la boutique" : "Ajouter une photo de la boutique"}</span>
      <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
  );
}
