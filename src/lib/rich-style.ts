/**
 * Mise en forme libre des contenus riches : couleur du texte, taille, police, surlignage.
 * Une seule source pour l'éditeur et les deux nettoyeurs (serveur + navigateur) :
 * toute valeur est relue et réécrite ici, rien d'autre ne passe dans l'attribut style.
 */

/** Palette proposée dans l'éditeur (le sélecteur « Autre couleur » permet n'importe quelle teinte). */
export const PALETTE: readonly string[] = [
  // Gris
  "#000000", "#262626", "#434343", "#666666", "#999999", "#b7b7b7", "#cccccc", "#d9d9d9", "#efefef", "#ffffff",
  // Couleurs vives
  "#980000", "#ff0000", "#ff9900", "#ffff00", "#00ff00", "#00ffff", "#4a86e8", "#0000ff", "#9900ff", "#ff00ff",
  // Clair 3
  "#e6b8af", "#f4cccc", "#fce5cd", "#fff2cc", "#d9ead3", "#d0e0e3", "#c9daf8", "#cfe2f3", "#d9d2e9", "#ead1dc",
  // Clair 2
  "#dd7e6b", "#ea9999", "#f9cb9c", "#ffe599", "#b6d7a8", "#a2c4c9", "#a4c2f4", "#9fc5e8", "#b4a7d6", "#d5a6bd",
  // Clair 1
  "#cc4125", "#e06666", "#f6b26b", "#ffd966", "#93c47d", "#76a5af", "#6d9eeb", "#6fa8dc", "#8e7cc3", "#c27ba0",
  // Foncé 1
  "#a61c00", "#cc0000", "#e69138", "#f1c232", "#6aa84f", "#45818e", "#3c78d8", "#3d85c6", "#674ea7", "#a64d79",
  // Foncé 2
  "#85200c", "#990000", "#b45f06", "#bf9000", "#38761d", "#134f5c", "#1155cc", "#0b5394", "#351c75", "#741b47",
  // Foncé 3
  "#5b0f00", "#660000", "#783f04", "#7f6000", "#274e13", "#0c343d", "#1c4587", "#073763", "#20124d", "#4c1130",
];

/** Tailles proposées (px). Les nettoyeurs acceptent tout entier de 10 à 72. */
export const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64] as const;

/** Polices proposées : noms sans espace ni guillemet, pour un HTML stable d'un navigateur à l'autre. */
export const FONTS = [
  { label: "Titre élégant", value: "var(--font-display), Georgia, serif" },
  { label: "Moderne", value: "var(--font-outfit), Arial, sans-serif" },
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Tahoma", value: "Tahoma, Verdana, sans-serif" },
  { label: "Impact", value: "Impact, Haettenschweiler, sans-serif" },
  { label: "Machine à écrire", value: "Courier, monospace" },
] as const;

const key = (s: string) => s.replace(/["'\s]/g, "").toLowerCase();
const FONT_BY_KEY = new Map<string, string>(FONTS.map((f) => [key(f.value), f.value]));

const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");

/** Couleur CSS sûre réécrite en #rrggbb (accepte #rgb, #rrggbb, rgb(…) / rgba(…) opaque), sinon null. */
export function safeColor(value: string | null | undefined): string | null {
  const v = value?.trim().toLowerCase();
  if (!v) return null;
  let m = /^#([0-9a-f]{6})$/.exec(v);
  if (m) return `#${m[1]}`;
  m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
  if (m) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
  m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(1|1\.0+|0?\.\d+)\s*)?\)$/.exec(v);
  if (m && (m[4] === undefined || Number(m[4]) > 0)) return `#${hex2(+m[1])}${hex2(+m[2])}${hex2(+m[3])}`;
  return null;
}

/** Taille en px entière de 10 à 72, sinon null. */
export function safeFontSize(value: string | null | undefined): string | null {
  const m = /^(\d{1,3})(?:\.\d+)?px$/.exec(value?.trim().toLowerCase() ?? "");
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 10 && n <= 72 ? `${n}px` : null;
}

/** Police de la liste de l'éditeur (forme canonique), sinon null. */
export function safeFontFamily(value: string | null | undefined): string | null {
  return value ? (FONT_BY_KEY.get(key(value)) ?? null) : null;
}

/** Lit un attribut style et renvoie uniquement couleur / taille / police validées, réécrites. */
export function safeSpanStyle(style: string | null | undefined): string {
  if (!style) return "";
  const out: string[] = [];
  for (const decl of style.split(";")) {
    const i = decl.indexOf(":");
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim().toLowerCase();
    const raw = decl.slice(i + 1).trim().replace(/&quot;/g, '"');
    if (prop === "color") {
      const c = safeColor(raw);
      if (c) out.push(`color:${c}`);
    } else if (prop === "font-size") {
      const s = safeFontSize(raw);
      if (s) out.push(`font-size:${s}`);
    } else if (prop === "font-family") {
      const f = safeFontFamily(raw);
      if (f) out.push(`font-family:${f}`);
    }
  }
  return out.join(";");
}
