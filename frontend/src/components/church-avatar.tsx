"use client";

import { useState } from "react";

type AvatarSize = "xs" | "sm" | "md" | "lg";

const SIZE_MAP: Record<AvatarSize, { outer: string; ringPad: string; text: string; dot: string }> = {
  xs: { outer: "h-7 w-7", ringPad: "p-[1.5px]", text: "text-[11px]", dot: "h-2 w-2 border" },
  sm: { outer: "h-9 w-9", ringPad: "p-[2px]", text: "text-xs", dot: "h-2.5 w-2.5 border-[1.5px]" },
  md: { outer: "h-10 w-10", ringPad: "p-[2px]", text: "text-sm", dot: "h-2.5 w-2.5 border-2" },
  lg: { outer: "h-20 w-20", ringPad: "p-[3px]", text: "text-2xl", dot: "h-4 w-4 border-2" },
};

const STOP_WORDS = new Set(["da", "de", "do", "das", "dos", "e", "em", "a", "o"]);

function getInitials(name?: string | null): string {
  const words = (name || "")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w.toLowerCase()));
  if (words.length === 0) {
    const fallback = (name || "B").trim();
    return (fallback.charAt(0) || "B").toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase();
}

export default function ChurchAvatar({
  name,
  foto,
  size = "md",
  ring = false,
  online = false,
}: {
  name?: string | null;
  foto?: string | null;
  size?: AvatarSize;
  ring?: boolean;
  online?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const s = SIZE_MAP[size];
  const showImage = Boolean(foto && failedUrl !== foto);
  const initials = getInitials(name);

  const inner = showImage ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={foto!}
      alt={name || "Igreja"}
      onError={() => setFailedUrl(foto ?? null)}
      className="h-full w-full rounded-full object-cover"
    />
  ) : (
    <div
      className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-[#5B21B6] via-[#6D28D9] to-[#7C3AED] font-semibold tracking-tight text-white select-none ${s.text}`}
    >
      {initials}
    </div>
  );

  return (
    <div className={`relative shrink-0 ${s.outer}`}>
      {ring ? (
        <div className={`ig-story-ring h-full w-full rounded-full ${s.ringPad}`}>
          <div className="h-full w-full rounded-full bg-[var(--ig-bg)] p-[1.5px]">{inner}</div>
        </div>
      ) : (
        inner
      )}
      {online && (
        <span
          aria-hidden="true"
          className={`absolute bottom-0 right-0 rounded-full border-[#2E1065] bg-[#22C55E] shadow-[0_0_8px_rgba(34,197,94,0.7)] dark:border-[#0F0538] ${s.dot}`}
        />
      )}
    </div>
  );
}
