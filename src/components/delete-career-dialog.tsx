import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { careerDeleteSummaryQuery } from "@/lib/career-queries";
import { CAREER_RESTORE_DAYS, deleteSummaryText } from "@/lib/career-trash";

type Props = {
  career: { id: string; name: string; club: string } | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (careerId: string) => void;
};

/** Asks before a career is deleted and says what it holds. Cancel has the focus. */
export function DeleteCareerDialog({ career, onOpenChange, onConfirm }: Props) {
  const summary = useQuery({ ...careerDeleteSummaryQuery(career?.id ?? ""), enabled: career !== null });
  const challenges = summary.data?.challenges ?? [];
  // Kept while the dialog closes, so its title never loses the name.
  const name = useRef("");
  if (career) name.current = career.name;

  return (
    <AlertDialog open={career !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{name.current}”?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-[15px] leading-relaxed text-ov-muted">
              <p className="text-ov-text" data-testid="delete-summary">
                {summary.data
                  ? deleteSummaryText(summary.data)
                  : summary.isError
                    ? "The contents could not be counted."
                    : "Counting players and photos…"}
              </p>
              {challenges.length > 0 && (
                <p data-testid="delete-challenges">
                  Linked {challenges.length === 1 ? "challenge" : "challenges"}: {challenges.join(", ")}
                </p>
              )}
              <p>
                The career moves to Recently deleted, where you can restore it for {CAREER_RESTORE_DAYS} days. After
                that it is permanently deleted with its photos.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (career) onConfirm(career.id);
            }}
            className="bg-ov-danger text-white hover:bg-ov-danger/90"
          >
            Delete career
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
