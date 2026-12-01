"use client";

import { Globe, Navigation } from "lucide-react";
import type { ReactNode } from "react";
import {
  type SimpleIcon,
  siBambulab,
  siDuckduckgo,
  siEcosia,
  siFacebook,
  siGithub,
  siGoogle,
  siInstagram,
  siPerplexity,
  siPinterest,
  siReddit,
  siWhatsapp,
  siX,
  siYcombinator,
  siYoutube,
} from "simple-icons";

/**
 * The sources' logos (Simple Icons, CC0) – bundled with the admin, so no
 * favicon is fetched from anyone. MakerWorld wears Bambu Lab's, whose site
 * it is; sources without a logo there (Bing, LinkedIn, ChatGPT …) a globe.
 */
const LOGOS: Record<string, SimpleIcon> = {
  Google: siGoogle,
  DuckDuckGo: siDuckduckgo,
  Ecosia: siEcosia,
  Instagram: siInstagram,
  Facebook: siFacebook,
  X: siX,
  Reddit: siReddit,
  "old.reddit.com": siReddit,
  Pinterest: siPinterest,
  MakerWorld: siBambulab,
  YouTube: siYoutube,
  GitHub: siGithub,
  "Hacker News": siYcombinator,
  Perplexity: siPerplexity,
  WhatsApp: siWhatsapp,
};

/** Too dark for the dark theme – those take the text's color instead. */
const dark = (hex: string) => {
  const [r, g, b] = [0, 2, 4].map((i) =>
    Number.parseInt(hex.slice(i, i + 2), 16)
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 60;
};

const SIZE = 15;

/** A source's mark before its name in the lists. */
export const sourceIcon = (name: string): ReactNode => {
  const logo = LOGOS[name];
  if (logo) {
    return (
      <svg
        aria-hidden="true"
        fill={dark(logo.hex) ? "currentColor" : `#${logo.hex}`}
        height={SIZE}
        role="img"
        style={{ flex: "none" }}
        viewBox="0 0 24 24"
        width={SIZE}
      >
        <path d={logo.path} />
      </svg>
    );
  }
  const Icon = name === "direct" ? Navigation : Globe;
  return (
    <Icon
      aria-hidden="true"
      size={SIZE}
      strokeWidth={2}
      style={{ color: "var(--theme-elevation-500)", flex: "none" }}
    />
  );
};
