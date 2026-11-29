import { useTranslation } from "react-i18next";

/**
 * The printing tips – folded in the download dialog (download-dialog.tsx),
 * on the editor and on the card's page alike.
 */
export const PrintHintList = () => {
  const { t } = useTranslation();
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      <li>{t("hints.filament")}</li>
      <li>{t("hints.foodSafe")}</li>
      <li>{t("hints.orientation")}</li>
      <li>{t("hints.supports")}</li>
      <li>{t("hints.slicer")}</li>
      <li>{t("hints.bambu")}</li>
    </ul>
  );
};
