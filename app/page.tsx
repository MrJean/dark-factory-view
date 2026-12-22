import { Suspense } from "react";
import { FactoryStatus } from "@/components/FactoryStatus";
import { PageHeader } from "@/components/PageHeader";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-4 px-4 py-4 sm:px-6">
      <Suspense fallback={<PageHeader updated="Loading tickets…" />}>
        <FactoryStatus />
      </Suspense>
    </main>
  );
}
