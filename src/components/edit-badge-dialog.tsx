import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ClubBadge } from "@/components/club-badge";
import { supabase } from "@/integrations/supabase/client";
import { prepareBadgeImage } from "@/lib/badge-image";
import { saveCareerBadge } from "@/lib/career.functions";
import {
  BADGE_ICONS,
  BADGE_ICON_LABELS,
  BADGE_IMAGE_TYPES,
  badgeImagePath,
  badgeImageProblem,
  clubIdentity,
  defaultClubIdentity,
  type BadgeIcon,
  type BadgeOverride,
} from "@/lib/club-identity";

type Career = { id: string; club: string; badge: unknown };
type Props = { career: Career | null; onOpenChange: (open: boolean) => void };

type Draft = {
  shortName: string;
  code: string;
  primary: string;
  secondary: string;
  icon: BadgeIcon | null;
  /** The image already saved for this career, if it is kept. */
  imagePath: string | null;
};

const BUCKET = "club-badges";

/** Edit for one career's badge: short name, code, colours, icon, code only or the owner's own image. */
export function EditBadgeDialog({ career, onOpenChange }: Props) {
  return (
    <Dialog open={career !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {career && <EditBadgeForm key={career.id} career={career} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function EditBadgeForm({ career, onClose }: { career: Career; onClose: () => void }) {
  const base = defaultClubIdentity(career.club);
  const current = clubIdentity(career.club, career.badge);
  const [draft, setDraft] = useState<Draft>({
    shortName: current.shortName,
    code: current.code,
    primary: current.primary,
    secondary: current.secondary,
    icon: current.icon,
    imagePath: current.imagePath,
  });
  const [picked, setPicked] = useState<{ blob: Blob; url: string } | null>(null);
  const [savedUrl, setSavedUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const save = useServerFn(saveCareerBadge);

  // A private link to the image already saved, for the preview.
  useEffect(() => {
    let cancelled = false;
    if (!current.imagePath) return;
    void supabase.storage
      .from(BUCKET)
      .createSignedUrl(current.imagePath, 600)
      .then(({ data }) => {
        if (!cancelled && data) setSavedUrl(data.signedUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [current.imagePath]);

  useEffect(() => () => {
    if (picked) URL.revokeObjectURL(picked.url);
  }, [picked]);

  const code = draft.code.trim().toUpperCase();
  const shortName = draft.shortName.trim();
  const codeOk = /^[A-Z0-9]{3}$/.test(code);
  const nameOk = shortName.length > 0 && shortName.length <= 24;
  const previewImage = picked?.url ?? (draft.imagePath ? savedUrl : null);
  const hasImage = picked !== null || draft.imagePath !== null;

  const finish = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: ["careers"] });
    void queryClient.invalidateQueries({ queryKey: ["career", career.id] });
    toast.success(message);
    onClose();
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const badge: BadgeOverride = {};
      if (shortName !== base.shortName) badge.shortName = shortName;
      if (code !== base.code) badge.code = code;
      if (draft.primary.toUpperCase() !== base.primary) badge.primary = draft.primary.toUpperCase();
      if (draft.secondary.toUpperCase() !== base.secondary) badge.secondary = draft.secondary.toUpperCase();
      if (draft.icon !== base.icon) badge.icon = draft.icon ?? "code";

      let uploaded: string | null = null;
      if (picked) {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) throw new Error("Sign in again to save your image.");
        uploaded = badgeImagePath(auth.user.id, career.id, crypto.randomUUID());
        const { error } = await supabase.storage
          .from(BUCKET)
          .upload(uploaded, picked.blob, { contentType: "image/png", upsert: false });
        if (error) throw new Error("The image could not be uploaded. Try again.");
        badge.imagePath = uploaded;
      } else if (draft.imagePath) {
        badge.imagePath = draft.imagePath;
      }

      try {
        await save({ data: { careerId: career.id, badge: Object.keys(badge).length > 0 ? badge : null } });
      } catch (error) {
        // Nothing is left behind when the save does not go through.
        if (uploaded) await supabase.storage.from(BUCKET).remove([uploaded]);
        throw error;
      }
    },
    onSuccess: () => finish("Badge saved."),
    onError: (error) => toast.error(error.message),
  });

  const resetMutation = useMutation({
    mutationFn: () => save({ data: { careerId: career.id, badge: null } }),
    onSuccess: () => finish("Badge reset to club default."),
    onError: (error) => toast.error(error.message),
  });

  const busy = saveMutation.isPending || resetMutation.isPending;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    const problem = badgeImageProblem(file);
    if (problem) {
      setImageError(problem);
      return;
    }
    try {
      const blob = await prepareBadgeImage(file);
      setImageError(null);
      setPicked({ blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      setImageError(error instanceof Error ? error.message : "This image could not be read. Choose another one.");
    }
  };

  const label = "text-[13px] text-ov-muted";
  const input =
    "h-11 w-full min-w-0 rounded-xl border border-ov-line bg-ov-bg px-3 text-base text-ov-text outline-hidden focus:border-ov-text sm:text-[15px]";
  const outline =
    "inline-flex min-h-11 items-center justify-center rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-line disabled:opacity-50";
  const choice = (active: boolean) =>
    `flex size-11 items-center justify-center rounded-xl border transition-colors duration-200 ${
      active ? "border-ov-text" : "border-transparent hover:border-ov-line"
    }`;
  const preview = { code: codeOk ? code : base.code, primary: draft.primary, secondary: draft.secondary, icon: draft.icon };

  return (
    <form
      className="grid min-w-0 gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (nameOk && codeOk && !busy) saveMutation.mutate();
      }}
    >
      <DialogHeader>
        <DialogTitle>Edit badge</DialogTitle>
        <DialogDescription className="text-[15px] leading-relaxed text-ov-muted">
          Only how {base.fullName} looks in the app. Your club, squad and saves are not changed.
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
        <ClubBadge identity={preview} size={64} imageUrl={previewImage} label="Badge preview" />
        <div className="min-w-0">
          <p className="truncate text-[17px] font-medium text-ov-text">{shortName || base.shortName}</p>
          <p className="mt-1 flex items-center gap-2 text-[13px] text-ov-muted">
            <ClubBadge identity={preview} size={24} imageUrl={previewImage} />
            Small size
          </p>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
        <label className={`grid gap-2 ${label}`}>
          Short name
          <input
            className={input}
            value={draft.shortName}
            maxLength={24}
            onChange={(event) => setDraft({ ...draft, shortName: event.target.value })}
          />
        </label>
        <label className={`grid gap-2 ${label}`}>
          Code
          <input
            className={`${input} uppercase`}
            value={draft.code}
            maxLength={3}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setDraft({ ...draft, code: event.target.value.toUpperCase() })}
          />
        </label>
        {(!nameOk || !codeOk) && (
          <p role="alert" className="col-span-2 text-[13px] text-ov-warn">
            {!nameOk ? "Enter a short name." : "The code is 3 letters or numbers."}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className={`grid gap-2 ${label}`}>
          First colour
          <input
            type="color"
            className="h-11 w-full cursor-pointer rounded-xl border border-ov-line bg-ov-bg p-1"
            value={draft.primary}
            onChange={(event) => setDraft({ ...draft, primary: event.target.value.toUpperCase() })}
          />
        </label>
        <label className={`grid gap-2 ${label}`}>
          Second colour
          <input
            type="color"
            className="h-11 w-full cursor-pointer rounded-xl border border-ov-line bg-ov-bg p-1"
            value={draft.secondary}
            onChange={(event) => setDraft({ ...draft, secondary: event.target.value.toUpperCase() })}
          />
        </label>
      </div>

      <fieldset className="min-w-0">
        <legend className={label}>Icon</legend>
        <div className="mt-2 flex flex-wrap gap-1">
          <button
            type="button"
            aria-pressed={draft.icon === null}
            aria-label="Show the code instead"
            className={choice(draft.icon === null)}
            onClick={() => setDraft({ ...draft, icon: null })}
          >
            <ClubBadge identity={{ ...preview, icon: null }} size={32} />
          </button>
          {BADGE_ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              aria-pressed={draft.icon === icon}
              aria-label={BADGE_ICON_LABELS[icon]}
              title={BADGE_ICON_LABELS[icon]}
              className={choice(draft.icon === icon)}
              onClick={() => setDraft({ ...draft, icon })}
            >
              <ClubBadge identity={{ ...preview, icon }} size={32} />
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-2">
        <p className={label}>Your own image</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={outline} disabled={busy} onClick={() => fileInput.current?.click()}>
            {hasImage ? "Replace image" : "Upload image"}
          </button>
          {hasImage && (
            <button
              type="button"
              className={outline}
              disabled={busy}
              onClick={() => {
                setPicked(null);
                setDraft({ ...draft, imagePath: null });
                setImageError(null);
              }}
            >
              Remove image
            </button>
          )}
        </div>
        <input
          ref={fileInput}
          type="file"
          aria-label="Badge image"
          accept={BADGE_IMAGE_TYPES.join(",")}
          className="sr-only"
          onChange={(event) => {
            void choose(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        {imageError ? (
          <p role="alert" className="text-[13px] text-ov-warn">
            {imageError}
          </p>
        ) : (
          <p className="text-[13px] leading-relaxed text-ov-muted">
            {hasImage
              ? "Your image is shown instead of the icon. Only you can see it."
              : "JPG, PNG or WebP, up to 2 MB. It is cropped to a circle and only you can see it."}
          </p>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
        <button
          type="button"
          className="min-h-11 justify-self-start text-[15px] text-ov-muted underline-offset-4 transition-colors duration-200 hover:text-ov-text hover:underline disabled:opacity-50"
          disabled={busy}
          onClick={() => resetMutation.mutate()}
        >
          Reset to club default
        </button>
        <button type="button" className={outline} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || !nameOk || !codeOk}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-ov-accent px-5 text-[15px] font-medium text-ov-bg transition-opacity duration-200 hover:opacity-90 disabled:opacity-50"
        >
          {saveMutation.isPending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
