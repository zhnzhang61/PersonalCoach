"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { apiPost } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { FormSheet } from "@/components/ui/form-rows";
import {
  ManualActivityForm,
  type ManualActivityFormValues,
} from "@/components/activity/manual-activity-form";
import type { ManualActivity } from "@/lib/types";

export function AddActivityForm() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const mutation = useMutation({
    mutationFn: (payload: ManualActivityFormValues) =>
      apiPost<{ ok: boolean; activity: ManualActivity }>(
        "/api/manual-activities",
        payload as unknown as Record<string, unknown>,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["manual-activities"] });
      setOpen(false);
    },
  });

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden />
        Add
      </Button>
      {open && (
        <FormSheet label="New activity" onClose={() => setOpen(false)}>
          <ManualActivityForm
            title="New activity"
            pending={mutation.isPending}
            error={
              mutation.isError ? (mutation.error as Error).message : undefined
            }
            onSubmit={(v) => mutation.mutate(v)}
            onCancel={() => setOpen(false)}
          />
        </FormSheet>
      )}
    </>
  );
}
