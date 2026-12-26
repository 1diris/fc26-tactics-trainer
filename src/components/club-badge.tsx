import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { clubIdentity, type BadgeIcon, type ClubIdentity } from "@/lib/club-identity";

/**
 * Our own generic line icons, one consistent style. None of them copies a club
 * crest, mascot or logo.
 */
const ICON_PATHS: Record<BadgeIcon, ReactNode> = {
  horns: (
    <>
      <path d="M9.5 19C5.5 17 3.5 11.5 5.5 4.5c1 4 3 6.8 6 8.5" />
      <path d="M14.5 19c4-2 6-7.5 4-14.5-1 4-3 6.8-6 8.5" />
      <path d="M9.5 19h5" />
    </>
  ),
  lion: (
    <>
      <path d="M12 2.5 14.3 4.7l3.2-.2.2 3.2L20 10l-1.8 2.6.6 3.1-3 1.1L14.3 19.5 12 21.5l-2.3-2-1.5-2.7-3-1.1.6-3.1L4 10l2.3-2.3.2-3.2 3.2.2z" />
      <circle cx="12" cy="11.5" r="4.2" />
      <path d="M10.8 12.5h2.4L12 14zM12 14v1.3" />
    </>
  ),
  eagle: (
    <>
      <path d="M2.5 7c3.5 0 6 1.5 7.5 4.5l2-2 2 2C15.5 8.5 18 7 21.5 7c-.8 4.5-3.5 7.5-7 8.5L12 19l-2.5-3.5C6 14.5 3.3 11.5 2.5 7z" />
      <path d="M12 9.5V6.5l1.5-1" />
    </>
  ),
  magpie: (
    <>
      <circle cx="8" cy="7" r="2.6" />
      <path d="M5.4 7 3 7.8" />
      <path d="M9.5 9.2c4 .3 6.5 2.8 7 6.3L21.5 20" />
      <path d="M7 9.5c-1 4.5 1.5 7.5 5.5 7.5h3" />
      <path d="M11 17v3.5M9.5 20.5h3" />
    </>
  ),
  wolf: (
    <>
      <path d="M5 3l3.5 4.5h7L19 3l.5 8.5-4 7.5L12 21.5 8.5 19l-4-7.5z" />
      <path d="M9 12l2 1M15 12l-2 1M11 18h2" />
    </>
  ),
  bull: (
    <>
      <path d="M3.5 4c0 4 2 6.5 5 6.5h7c3 0 5-2.5 5-6.5" />
      <path d="M8 10.5V15c0 3.3 1.8 6 4 6s4-2.7 4-6v-4.5" />
      <path d="M10.5 17.5h.010M13.5 17.5h.01" />
    </>
  ),
  horse: (
    <>
      <path d="M7 21h10.5c0-5.5-1.2-9-4-12.2L14 3.5 10.5 6C7.5 7.5 5.2 10.5 4.5 14.5L7 16l3-2.5" />
      <path d="M11.5 9.8h.01" />
    </>
  ),
  bee: (
    <>
      <ellipse cx="12" cy="14.5" rx="4" ry="6" />
      <path d="M8.3 13h7.4M8.3 16.5h7.4" />
      <path d="M9.5 9.5C6 10 3.5 8 4.5 5.5S9 4 10.5 8.5M14.5 9.5c3.5.5 6-1.5 5-4S15 4 13.5 8.5" />
    </>
  ),
  fox: (
    <>
      <path d="M3.5 4l5.5 3h6l5.5-3-1.5 9L12 21 5 13z" />
      <path d="M9 12.5h.010M15 12.5h.010M11 17.5h2" />
    </>
  ),
  crown: (
    <>
      <path d="M4 18.5 3 8l5 4 4-7.5L16 12l5-4-1 10.5z" />
      <path d="M4 18.5h16" />
    </>
  ),
  star: <path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z" />,
  anchor: (
    <>
      <circle cx="12" cy="5" r="2" />
      <path d="M12 7v14M8 11h8M4.5 14c.5 4 3.5 7 7.5 7s7-3 7.5-7" />
    </>
  ),
  ship: (
    <>
      <path d="M3 15.5h18l-2.5 5h-13z" />
      <path d="M12 15.5V3M12 4l6 8.5h-6M12 6.5l-4.5 6H12" />
    </>
  ),
  tower: (
    <>
      <path d="M7.5 21V9.5h9V21M5 21h14" />
      <path d="M6 9.5v-6h2.5v2.2h2.2V3.5h2.6v2.2h2.2V3.5H18v6z" />
      <path d="M10.5 21v-4a1.5 1.5 0 0 1 3 0v4" />
    </>
  ),
  tree: (
    <>
      <path d="M12 3a6 6 0 0 0-5.5 8.4 4.5 4.5 0 0 0 2 4.6h7a4.5 4.5 0 0 0 2-4.6A6 6 0 0 0 12 3z" />
      <path d="M12 11v10M9 21h6" />
    </>
  ),
  flame: <path d="M12 2.5c1 4 5.5 6 5.5 11.5a5.5 5.5 0 0 1-11 0c0-2.2 1-3.8 2.2-5 .3 1.7 1 2.6 2.1 2.8C10.3 8.5 11 5.5 12 2.5z" />,
  lightning: <path d="M13.5 2.5 5 13.5h6l-1.5 8 9-11.5h-6z" />,
  shield: <path d="M12 3l7.5 2.5v6c0 4.5-3 8-7.5 9.5-4.5-1.5-7.5-5-7.5-9.5v-6z" />,
  ball: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8.5l3.3 2.4-1.3 3.9h-4l-1.3-3.9z" />
      <path d="M12 8.5V3.2M15.3 10.9l5-1.6M14 14.8l3.2 4.3M10 14.8l-3.2 4.3M8.7 10.9l-5-1.6" />
    </>
  ),
  hammer: (
    <>
      <path d="M4.5 4.5h10v4.5h-10z" />
      <path d="M14.5 5.5H17a2.5 2.5 0 0 1 2.5 2.5v1.5" />
      <path d="M9.5 9v12" />
    </>
  ),
};

/** Width of one code character, as a share of the font size. */
function glyph(character: string): number {
  if ("MW".includes(character)) return 0.92;
  if ("I1".includes(character)) return 0.36;
  return 0.7;
}

type BadgeProps = {
  identity: Pick<ClubIdentity, "code" | "primary" | "secondary" | "icon">;
  size: number;
  /** The owner's own image, when it could be opened. */
  imageUrl?: string | null;
  /** Read out by screen readers; leave empty when the name stands next to the badge. */
  label?: string;
  className?: string;
};

/** A round badge in the club's two colours with its icon, code or own image. */
export function ClubBadge({ identity, size, imageUrl, label, className }: BadgeProps) {
  const [broken, setBroken] = useState<string | null>(null);
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  if (imageUrl && broken !== imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={label ?? ""}
        width={size}
        height={size}
        decoding="async"
        onError={() => setBroken(imageUrl)}
        style={{ width: size, height: size }}
        className={`shrink-0 rounded-full border border-ov-line object-cover ${className ?? ""}`}
      />
    );
  }
  const codeWidth = [...identity.code].reduce((sum, character) => sum + glyph(character), 0);
  const fontSize = Math.min(17, 30 / Math.max(codeWidth, 1));
  return (
    <svg
      {...a11y}
      viewBox="0 0 48 48"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 ${className ?? ""}`}
    >
      <circle cx="24" cy="24" r="23.5" fill={identity.secondary} />
      <circle cx="24" cy="24" r="21" fill={identity.primary} />
      <circle cx="24" cy="24" r="23.5" fill="none" stroke="rgb(128 128 128 / 0.45)" strokeWidth="1" />
      {identity.icon ? (
        <g
          transform="translate(9 9) scale(1.25)"
          fill="none"
          stroke={identity.secondary}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {ICON_PATHS[identity.icon]}
        </g>
      ) : (
        <text
          x="24"
          y="24"
          textAnchor="middle"
          dominantBaseline="central"
          fill={identity.secondary}
          fontSize={fontSize}
          fontWeight="700"
          fontFamily="Inter, system-ui, sans-serif"
        >
          {identity.code}
        </text>
      )}
    </svg>
  );
}

/** A short-lived private link to the owner's own badge image. */
function useBadgeImage(path: string | null): string | null {
  const { data } = useQuery({
    queryKey: ["badge-image", path],
    enabled: path !== null,
    staleTime: 1000 * 60 * 45,
    gcTime: 1000 * 60 * 50,
    retry: false,
    queryFn: async () => {
      if (!path) return null;
      const { data: signed, error } = await supabase.storage.from("club-badges").createSignedUrl(path, 3600);
      // The automatic badge is shown when the image cannot be opened.
      return error ? null : signed.signedUrl;
    },
  });
  return data ?? null;
}

type CareerBadgeProps = { club: string; badge: unknown; size: number; label?: string; className?: string };

/** The badge of a career: automatic from its club, with the owner's edits on top. */
export function CareerBadge({ club, badge, size, label, className }: CareerBadgeProps) {
  const identity = clubIdentity(club, badge);
  const imageUrl = useBadgeImage(identity.imagePath);
  return (
    <ClubBadge
      identity={identity}
      size={size}
      imageUrl={imageUrl}
      {...(label ? { label } : {})}
      {...(className ? { className } : {})}
    />
  );
}

/** The full club name, or the short name when the full one does not fit on the line. */
export function ClubName({ full, short, className }: { full: string; short: string; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);

  useEffect(() => {
    const measure = () => {
      if (box.current && probe.current) setFits(probe.current.offsetWidth <= box.current.clientWidth + 0.5);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (box.current) observer.observe(box.current);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [full]);

  return (
    <span ref={box} title={full} className={`relative block min-w-0 truncate ${className ?? ""}`}>
      {/* Measures the full name without putting it in the page text twice. */}
      <span
        ref={probe}
        aria-hidden
        data-text={full}
        className="invisible absolute left-0 top-0 whitespace-nowrap after:content-[attr(data-text)]"
      />
      {fits ? full : short}
    </span>
  );
}
