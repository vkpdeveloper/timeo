"use client";

import { Loader2, LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";
import { RowIcon } from "@/components/ui/primitives";

/** The Sign out row's button. Says so while it works, so a slow sign-out doesn't read as a dead tap. */
export function SignOutButton({ className }: { className: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={className}>
      <RowIcon>{pending ? <Loader2 className="animate-spin" /> : <LogOut />}</RowIcon>
      <span className="flex-1 text-[15px] font-medium text-ink">{pending ? "Signing out" : "Sign out"}</span>
    </button>
  );
}
