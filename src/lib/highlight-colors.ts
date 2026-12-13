import { safeColor } from "./rich-style";

/** Couleurs de surlignage proposées en premier dans l'éditeur (douces, lisibles sur texte foncé). */
export const HIGHLIGHT_COLORS = [
  { value: "#fdf0b0", label: "Jaune" },
  { value: "#d3f5d8", label: "Vert" },
  { value: "#d6e8ff", label: "Bleu" },
  { value: "#ffd9e6", label: "Rose" },
  { value: "#ffe1c7", label: "Orange" },
  { value: "#e6dcff", label: "Violet" },
] as const;

/** Couleur de surlignage valide réécrite en #rrggbb (toutes les teintes sont permises), sinon null. */
export function safeHighlight(color: string | null | undefined): string | null {
  return safeColor(color);
}
