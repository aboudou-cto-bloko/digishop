"use client";

import { useQuery } from "convex/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../../../convex/_generated/api";
import { convertFromXof } from "../../../convex/lib/fx";
import { countryFromTimezone, currencyOfCountry, formatMoney, isCountryCode } from "@/lib/geo";

const KEY = "ds_country";

type Visitor = {
  country?: string;
  /** Devise de PAIEMENT : celle du pays si le vendeur l'a activée (et encaissable), sinon XOF */
  currency: string;
  /** Devise d'AFFICHAGE des prix : toujours celle du pays de l'acheteur dès qu'un taux existe */
  display: string;
  setCountry: (c: string) => void;
  /** Pays couverts par la boutique ([] = partout) */
  coverage: string[];
  acceptedCurrencies: string[];
  /** Conversion dans la devise d'affichage (taux du moment) */
  convert: (xof: number) => { amount: number; currency: string; converted: boolean };
  format: (xof: number) => string;
  /** Montant réellement encaissé (devise de paiement) */
  pay: (xof: number) => { amount: number; currency: string; converted: boolean };
  /** Date du taux utilisé (ms) */
  ratesAt?: number;
};

const Ctx = createContext<Visitor | null>(null);

export function VisitorProvider({
  initialCountry,
  acceptedCurrencies,
  coverage,
  children,
}: {
  initialCountry?: string;
  acceptedCurrencies: string[];
  coverage: string[];
  children: ReactNode;
}) {
  const [country, setCountryState] = useState<string | undefined>(initialCountry);
  const fx = useQuery(api.catalog.rates);

  useEffect(() => {
    // Choix manuel du visiteur > géolocalisation IP (serveur) > fuseau horaire du navigateur
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {}
    /* eslint-disable react-hooks/set-state-in-effect -- lecture après hydratation (localStorage / Intl indisponibles côté serveur) */
    if (saved && isCountryCode(saved)) setCountryState(saved);
    else if (!initialCountry) {
      const tz = countryFromTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone);
      if (tz) setCountryState(tz);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [initialCountry]);

  const setCountry = useCallback((c: string) => {
    setCountryState(c);
    try {
      localStorage.setItem(KEY, c);
    } catch {}
  }, []);

  const value = useMemo<Visitor>(() => {
    const local = currencyOfCountry(country);
    const hasRate = (c: string) => c === "XOF" || Boolean(fx?.rates[c]);
    const currency = local && acceptedCurrencies.includes(local) && hasRate(local) ? local : "XOF";
    const display = local && hasRate(local) ? local : currency;
    const conv = (to: string) => (xof: number) => {
      if (to === "XOF" || !fx) return { amount: xof, currency: "XOF", converted: false };
      const c = convertFromXof(xof, to, fx.rates);
      return c ? { amount: c.amount, currency: to, converted: true } : { amount: xof, currency: "XOF", converted: false };
    };
    const convert = conv(display);
    return {
      country,
      currency,
      display,
      setCountry,
      coverage,
      acceptedCurrencies,
      convert,
      pay: conv(currency),
      ratesAt: fx?.fetchedAt,
      format: (xof: number) => {
        const c = convert(xof);
        return formatMoney(c.amount, c.currency);
      },
    };
  }, [country, acceptedCurrencies, coverage, fx, setCountry]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const FALLBACK: Visitor = {
  currency: "XOF",
  display: "XOF",
  pay: (xof) => ({ amount: xof, currency: "XOF", converted: false }),
  setCountry: () => {},
  coverage: [],
  acceptedCurrencies: ["XOF"],
  convert: (xof) => ({ amount: xof, currency: "XOF", converted: false }),
  format: (xof) => formatMoney(xof, "XOF"),
};

export function useVisitor(): Visitor {
  return useContext(Ctx) ?? FALLBACK;
}
