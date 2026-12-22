import { Suspense } from "react";
import { FactoryStatus } from "@/components/FactoryStatus";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6">
      <h1 className="text-3xl font-semibold">Dark factory status</h1>
      <Suspense fallback={<p>Loading tickets…</p>}>
        <FactoryStatus />
      </Suspense>
    </main>
  );
}
