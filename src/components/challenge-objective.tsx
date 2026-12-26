import { useRef, useState } from "react";
import { Upload, CheckCircle2, AlertTriangle, ChevronDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { type Challenge, type Verify, type Completion, MAX_UPLOADS, MAX_IMAGES } from "@/lib/challenges/catalogue";
import type { getChallengeProgress } from "@/lib/challenges.functions";
import type { LiveGoal } from "@/lib/challenges/live-goals";

type History = Awaited<ReturnType<typeof getChallengeProgress>>["history"];
export function ChallengeObjective({ challenge, id, title, description, points, verify, live, hard, completion, history, busy, onToggle, onUpload }: { challenge: Challenge; id: string; title: string; description?: string | undefined; points?: number | undefined; verify: Verify; live?: LiveGoal | undefined; hard?: boolean | undefined; completion?: Completion | undefined; history: History; busy: boolean; onToggle: (completed: boolean) => void; onUpload: (files: File[]) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const records = history.filter((row) => row.goal_id === id);
  const latest = records[0];
  const metric = verify.metric ? challenge.metrics[verify.metric] : undefined;
  const screen = metric ? challenge.screens[metric.screen] : undefined;
  const manual = completion?.source === "manual";
  const status = manual ? "Self-reported" : latest?.status === "approved" ? "Approved" : latest?.status === "not_met" ? "Not met" : latest ? "Pending" : "";
  const statusClass = manual ? "text-ov-muted" : latest?.status === "approved" ? "text-ov-accent" : latest ? "text-ov-warn" : "text-ov-muted";
  return (
    <div className="border-b border-ov-line py-4">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center">
          <Checkbox
            id={`goal-${id}`}
            aria-label={title}
            checked={completion?.completed ?? false}
            disabled={busy || uploading}
            onCheckedChange={(value) => onToggle(value === true)}
            className="size-5 border-ov-muted data-[state=checked]:border-ov-text data-[state=checked]:bg-ov-text data-[state=checked]:text-ov-bg"
          />
        </span>
        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="min-h-11 py-2.5 text-left text-[15px] leading-6">
              {title}
            </button>
            {points !== undefined && <span className="shrink-0 py-2.5 text-[13px] leading-6 tabular-nums text-ov-muted">+{points} p</span>}
          </div>
          {description && <p className="mt-1 text-[13px] leading-relaxed text-ov-muted">{description}</p>}
          {verify.method === "career" && <div className="mt-2"><p className="text-[13px] text-ov-muted">{live?.label ?? "Link a career to see live squad progress."}</p>{live?.value === null && <p className="mt-1 text-[13px] text-ov-muted">No complete data for this season. Import that season’s squad to check.</p>}{live?.reached && !completion?.completed && <><p className="mt-2 text-[13px] text-ov-muted">Target reached. Confirm to award points.</p><button type="button" disabled={busy} onClick={() => onToggle(true)} className="mt-2 inline-flex min-h-11 items-center rounded-xl border border-ov-line px-4 text-[15px]">Confirm completed</button></>}</div>}
          {(hard !== undefined || status) && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
              {hard !== undefined && <span className="text-ov-muted">{hard ? "Hard rule" : "Soft rule"}</span>}
              {status && (
                <span className={`inline-flex items-center gap-1 ${statusClass}`}>
                  {status === "Approved" && <CheckCircle2 className="size-3.5" aria-hidden />}
                  {status}
                </span>
              )}
            </p>
          )}
          {screen && expanded && (
            <>
              <p className="mt-4 text-[13px]">{screen.label}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-ov-muted">{screen.hint}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || uploading || records.length >= MAX_UPLOADS}
                  onClick={() => input.current?.click()}
                  className="min-h-11 rounded-xl border-ov-line bg-transparent px-4 text-[15px] font-normal shadow-none hover:bg-ov-card"
                >
                  {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
                  {uploading ? "Reading screenshots…" : points === undefined ? "Check rule" : "Upload screenshot"}
                </Button>
                <span className="text-[13px] text-ov-muted">
                  {records.length}/{MAX_UPLOADS} uploads · 1–{MAX_IMAGES} images
                </span>
              </div>
              <input
                ref={input}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                aria-label={`Screenshots for ${title}`}
                onChange={async (event) => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = "";
                  if (!files.length) return;
                  if (files.length > MAX_IMAGES || files.some((file) => file.size === 0 || file.size > 10 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type))) {
                    setError("Choose 1–3 PNG, JPG or WebP images, up to 10 MB each.");
                    return;
                  }
                  setError("");
                  setUploading(true);
                  try {
                    await onUpload(files);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Upload failed.");
                  } finally {
                    setUploading(false);
                  }
                }}
              />
              {latest && (
                <div className="mt-3 text-[13px] leading-relaxed">
                  <p className="text-ov-muted">
                    Read: {latest.extracted_value === null ? "—" : String(latest.extracted_value)} · Requirement: {verify.operator}{" "}
                    {Array.isArray(verify.value) ? verify.value.join(" / ") : verify.value}
                  </p>
                  <p className="mt-1 text-ov-muted">{latest.details}</p>
                  {points === undefined && latest.status === "not_met" && (
                    <p className="mt-2 flex items-center gap-2 text-ov-warn">
                      <AlertTriangle className="size-4 shrink-0" aria-hidden />
                      Rule breached. Consider adding a house-rule penalty (−5 p).
                    </p>
                  )}
                </div>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="mt-3 text-[15px] text-ov-warn">
              {error}
            </p>
          )}
          {expanded && records.length > 0 && (
            <details className="mt-2">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-[13px] text-ov-muted [&::-webkit-details-marker]:hidden">
                <ChevronDown className="size-3.5" aria-hidden />
                Verification history ({records.length})
              </summary>
              <div className="mt-2 space-y-3">
                {records.map((row) => (
                  <div key={row.id} className="border-l border-ov-line pl-3 text-[13px] text-ov-muted">
                    <p>
                      {new Date(row.created_at).toLocaleString()} · {row.status}
                    </p>
                    <p className="mt-1">Read: {row.extracted_value === null ? "—" : String(row.extracted_value)}</p>
                    <p className="mt-1">{row.details}</p>
                    {row.photos_deleted_at && <p className="mt-1">Screenshot deleted after reading.</p>}
                    <div className="mt-2 flex gap-2">
                      {row.imageUrls.map((url, index) => (
                        <a key={url} href={url} target="_blank" rel="noreferrer">
                          <img src={url} alt={`Evidence ${index + 1}`} loading="lazy" className="h-16 w-24 rounded-xl border border-ov-line object-cover" />
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
