"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/primitives";

/** Safety net for the app's pages: a calm message instead of a blank screen. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="pt-16">
      <EmptyState
        title="Something didn't load."
        body="Check your connection and try again."
        action={
          <Button variant="outline" onClick={() => retry()}>
            Try again
          </Button>
        }
      />
    </div>
  );
}
