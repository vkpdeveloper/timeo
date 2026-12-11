"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useActionError } from "../../_components/day-actions";
import { deleteWorkout } from "../actions";

export function DeleteWorkoutButton({ id }: { id: string }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const { error, attempt } = useActionError();
  return (
    <>
      <Button
        variant="danger"
        size={confirm ? "lg" : "icon"}
        loading={pending}
        className={confirm ? "flex-1" : "size-12 rounded-[12px]"}
        aria-label="Delete session"
        onClick={() => (confirm ? start(() => attempt(() => deleteWorkout(id))) : setConfirm(true))}
      >
        {confirm ? (error ? "Not deleted. Try again" : "Delete session") : <Trash2 className="size-[18px]" />}
      </Button>
      {/* The button's label says it in place; this tells screen readers. */}
      <span role="alert" className="sr-only">
        {error ? "That didn't delete. Try again." : ""}
      </span>
    </>
  );
}
