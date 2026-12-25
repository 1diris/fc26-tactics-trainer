import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { updateCareerSettings } from "@/lib/career.functions";

type Props = {
  careerId: string;
  budget: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Sets or clears the career's transfer budget without leaving the page. */
export function BudgetDialog({ careerId, budget, open, onOpenChange }: Props) {
  const queryClient = useQueryClient();
  const update = useServerFn(updateCareerSettings);
  const [value, setValue] = useState("");

  useEffect(() => {
    if (open) setValue(budget != null ? String(Math.round(budget)) : "");
  }, [open, budget]);

  const digits = value.replace(/[^\d]/g, "");
  const next = value.trim() === "" ? null : Number(digits);
  const invalid = value.trim() !== "" && digits === "";

  const save = useMutation({
    mutationFn: () => update({ data: { careerId, transferBudget: next } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["career", careerId] });
      toast.success(next == null ? "Budget cleared" : "Budget saved");
      onOpenChange(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!invalid) save.mutate();
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>Transfer budget</DialogTitle>
            <DialogDescription>Enter the budget shown in your save, in euros.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="transfer-budget">Transfer budget (€)</Label>
            <Input
              id="transfer-budget"
              inputMode="numeric"
              autoFocus
              placeholder="e.g. 50000000"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
            {invalid && <p className="text-xs text-destructive">Enter a number.</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={invalid || save.isPending}>
              Save budget
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
