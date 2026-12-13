import type { Metadata } from "next";
import { Suspense } from "react";
import { getStore } from "@/lib/store-context";
import { MyPurchases } from "./my-purchases";

export const metadata: Metadata = { title: "Mes achats", robots: { index: false } };

export default async function MyPurchasesPage() {
  const store = await getStore();
  return (
    <main className="mx-auto max-w-2xl px-4 pt-6 sm:pt-12">
      <Suspense>
        <MyPurchases storeId={store._id} />
      </Suspense>
    </main>
  );
}
