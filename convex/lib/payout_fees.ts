/**
 * Frais SasPay prévus sur un retrait, pour que le vendeur reçoive EXACTEMENT le montant demandé.
 * Relevés sur le tableau de bord SasPay (Tarification, colonne « Décaissement », frais ajoutés) le 13/12/2026,
 * plus le transfert entre wallets pays (1 % observé sur l'historique du wallet) : l'argent encaissé dans un
 * pays doit souvent être ramené dans le wallet du pays du numéro avant d'être envoyé.
 * Montants en F CFA (XOF ; le XAF a la même valeur).
 */

export type PayoutFeeRule = { pct: number; fixed: number; min: number };

/** Transfert entre wallets pays (part du montant). */
export const WALLET_TRANSFER_PCT = 0.01;

/** Réseau inconnu : règle prudente. */
const DEFAULT_RULE: PayoutFeeRule = { pct: 0.035, fixed: 100, min: 100 };

// pays → réseau (premier mot du code du moyen de retrait, ex. « mtn_bj ») → règle
const RULES: Record<string, Record<string, PayoutFeeRule>> = {
  BJ: { celtiis: { pct: 0.03, fixed: 50, min: 80 }, mtn: { pct: 0.022, fixed: 50, min: 52 }, moov: { pct: 0.023, fixed: 50, min: 52 } },
  BF: { moov: { pct: 0.045, fixed: 50, min: 52 }, orange: { pct: 0.045, fixed: 50, min: 52 } },
  CM: { mtn: { pct: 0.032, fixed: 50, min: 52 }, orange: { pct: 0.032, fixed: 50, min: 52 } },
  CI: {
    djamo: { pct: 0.015, fixed: 100, min: 101 },
    mtn: { pct: 0.032, fixed: 50, min: 52 },
    moov: { pct: 0.032, fixed: 50, min: 52 },
    orange: { pct: 0.032, fixed: 50, min: 52 },
    wave: { pct: 0.032, fixed: 50, min: 52 },
  },
  ML: { mobicash: { pct: 0.03, fixed: 0, min: 2 }, moov: { pct: 0.03, fixed: 0, min: 2 }, orange: { pct: 0.022, fixed: 100, min: 101 } },
  NE: { airtel: { pct: 0.045, fixed: 0, min: 691 } },
  SN: {
    djamo: { pct: 0.045, fixed: 0, min: 2 },
    expresso: { pct: 0.032, fixed: 50, min: 52 },
    e: { pct: 0.032, fixed: 50, min: 52 },
    free: { pct: 0.037, fixed: 0, min: 2 },
    orange: { pct: 0.03, fixed: 50, min: 52 },
    wave: { pct: 0.052, fixed: 0, min: 2 },
    wizall: { pct: 0.03, fixed: 0, min: 2 },
  },
  TG: { moov: { pct: 0.037, fixed: 0, min: 2 }, togocel: { pct: 0.032, fixed: 50, min: 52 }, tmoney: { pct: 0.032, fixed: 50, min: 52 } },
  GA: { airtel: { pct: 0.037, fixed: 100, min: 102 }, moov: { pct: 0.015, fixed: 700, min: 711 } },
  CG: { airtel: { pct: 0.012, fixed: 100, min: 101 }, mtn: { pct: 0.022, fixed: 100, min: 101 } },
};

export function payoutRule(methodCode: string): PayoutFeeRule {
  const parts = methodCode.toLowerCase().split("_");
  const country = (parts.length > 1 ? parts[parts.length - 1] : "").toUpperCase();
  return RULES[country]?.[parts[0]] ?? DEFAULT_RULE;
}

/** Frais (F CFA, arrondis au franc supérieur) pour faire recevoir `net` sur ce réseau. */
export function payoutFees(methodCode: string, net: number): number {
  if (!(net > 0)) return 0;
  const r = payoutRule(methodCode);
  const network = Math.max(r.min, r.pct * net + r.fixed);
  return Math.ceil(network + WALLET_TRANSFER_PCT * net);
}

/** Plus grand montant (F CFA entiers) que le vendeur peut recevoir avec ce solde, frais compris. */
export function maxNet(methodCode: string, balance: number): number {
  if (!(balance > 0)) return 0;
  const r = payoutRule(methodCode);
  let x = Math.floor((balance - r.fixed) / (1 + r.pct + WALLET_TRANSFER_PCT));
  while (x > 0 && x + payoutFees(methodCode, x) > balance) x -= 1;
  return Math.max(0, x);
}
