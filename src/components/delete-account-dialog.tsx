import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { deleteAccount } from "@/lib/account.functions";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; email: string };

/** Asks the user to type DELETE before their account and all its data are removed. */
export function DeleteAccountDialog({ open, onOpenChange, email }: Props) {
  const [typed, setTyped] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const remove = useServerFn(deleteAccount);
  const mutation = useMutation({
    mutationFn: () => remove({ data: { confirm: "DELETE" } }),
    onSuccess: async () => {
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      queryClient.clear();
      toast.success("Your account and all its data are deleted.");
      void navigate({ to: "/" });
    },
    onError: (error) => toast.error(error.message),
  });
  const ready = typed.trim() === "DELETE";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (mutation.isPending) return;
        if (!next) setTyped("");
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete your account?</DialogTitle>
          <DialogDescription className="text-[15px] leading-relaxed text-ov-muted">
            This permanently deletes {email ? <span className="text-ov-text">{email}</span> : "your account"}, every
            career with its squads, tactics and transfers, your challenge progress and all uploaded photos. This cannot
            be undone.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && !mutation.isPending) mutation.mutate();
          }}
        >
          <label className="grid gap-2 text-[13px] text-ov-muted">
            Type DELETE to confirm
            <input
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="h-12 rounded-xl border border-ov-line bg-ov-bg px-3 text-base text-ov-text outline-hidden focus:border-ov-text"
            />
          </label>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-ov-line px-5 text-[15px] text-ov-text"
              disabled={mutation.isPending}
              onClick={() => {
                setTyped("");
                onOpenChange(false);
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!ready || mutation.isPending}
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-ov-danger px-5 text-[15px] font-medium text-white disabled:opacity-40"
            >
              {mutation.isPending ? "Deleting…" : "Delete account"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
