"use client";

import { useTranslation } from "react-i18next";

/**
 * Above the legal text the app's version, below it when the text was last
 * saved – both outside the text from the CMS, so editing it never loses
 * them. The version is baked in at build time (next.config.ts).
 */

export const AppVersion = () => {
  const { t } = useTranslation();
  if (!process.env.APP_VERSION) return null;
  return (
    <p className="text-small text-muted">
      {t("legal.version", { version: process.env.APP_VERSION })}
    </p>
  );
};

export const LastEdited = ({
  at,
  locale,
}: {
  at: string | null;
  locale: "de" | "en";
}) => {
  const { t } = useTranslation();
  if (!at) return null;
  const date = new Date(at).toLocaleDateString(
    locale === "de" ? "de-DE" : "en-GB",
    { day: "numeric", month: "long", year: "numeric" }
  );
  return (
    <p className="mt-9 text-small text-muted">
      {t("legal.edited")} <time dateTime={at}>{date}</time>
    </p>
  );
};
