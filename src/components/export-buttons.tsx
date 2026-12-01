import { Download, Gift, ImageIcon, Megaphone } from "lucide-react";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSnapshot } from "valtio";
import { trackShapeEvent } from "../analytics";
import { launchCookie, launchSpot } from "../cookie-flight";
import { cookieSeed } from "../cookie-jar";
import { download } from "../export/download";
import { fileBase } from "../export/file-name";
import { makerWorldZip, nearestColor } from "../export/makerworld";
import { toStl } from "../export/stl";
import { toThreeMf } from "../export/three-mf";
import { MAKERWORLD_GREETING } from "../greeting";
import { SITE } from "../seo";
import { useCardColors } from "../site-context";
import {
  creationUrl,
  greetingLink,
  saveCookie,
  setName,
  store,
} from "../store";
import { hasEmboss } from "../url-state";
import { useAdmin } from "../use-admin";
import Button from "./button";
import CookieIcon from "./cookie-icon";
import { openDialog } from "./dialog";
import DownloadDialog, { type Format } from "./download-dialog";
import NameDialog from "./name-dialog";
import type { PreviewHandle } from "./preview-3d";
import RuleHeading from "./rule-heading";
import { showShareAs } from "./share-creation";
import { cookieInButton } from "./styles";

type Props = {
  /** The 3D view – its filament color is the MakerWorld pictures' color. */
  preview: RefObject<PreviewHandle | null>;
};

/**
 * The creation's ways on, each below a line with its word: saved – kept as a
 * cookie (untitled, a name is asked for first), or downloaded: 3MF or STL,
 * picked in a dialog that also names it –
 * and shared: as a greeting card or a picture, in the box further down.
 * Every download keeps it as a cookie, too. Logged in to the CMS, one more:
 * all it takes to put the cutter on MakerWorld (export/makerworld.ts).
 */
const ExportButtons = ({ preview }: Props) => {
  const { t } = useTranslation();
  const { cutter, name, params } = useSnapshot(store);
  const { mesh, outline, icing, imprint, inlay } = cutter;
  const { size } = params;
  const title = name.trim() || "Cookie Cutter";
  const [saved, setSaved] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const downloadButton = useRef<HTMLButtonElement>(null);
  const downloadDialog = useRef<HTMLDialogElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const nameDialog = useRef<HTMLDialogElement>(null);
  const [naming, setNaming] = useState(false);
  const admin = useAdmin();
  const cardColors = useCardColors();
  // The button shows the cookie this creation bakes.
  const shape = useMemo(
    () =>
      outline.length > 0
        ? { dough: outline, icing, imprint, inlay, seed: cookieSeed(outline) }
        : null,
    [outline, icing, imprint, inlay]
  );

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [saved]);

  /**
   * Keeps the cookie and sends it flying from the button into the bar –
   * after a download from the one on the page: the dialog has closed.
   */
  const keep = (button: HTMLElement | null) => {
    const hash = saveCookie();
    if (hash && button) launchCookie(launchSpot(button), hash);
  };

  /** Kept as a cookie from its button – the button says so a moment. */
  const saveAsCookie = (button: HTMLElement | null) => {
    keep(button);
    setSaved(true);
    trackShapeEvent("cookie-saved");
  };

  /**
   * Untitled, it is asked for a name first (empty is fine too) – given to
   * the creation, so the cookie and the editor carry it.
   */
  const saveNamed = (typed: string) => {
    if (typed.trim()) setName(typed.trim());
    // Closed first: the cookie flies from the button, not from behind it.
    nameDialog.current?.close();
    saveAsCookie(saveButton.current);
    return true;
  };

  /**
   * The picked format, under the name in the dialog's field – given to the
   * creation first (emptied, it is untitled again), so the file, the 3MF's
   * title and the cookie all carry it.
   */
  const downloadAs = async (format: Format, typed: string) => {
    const { mesh } = store.cutter;
    if (!mesh) return;
    if (typed.trim() !== store.name.trim()) setName(typed.trim());
    const name = store.name;
    const file =
      format === "stl"
        ? toStl(mesh)
        : await toThreeMf(mesh, name.trim() || "Cookie Cutter");
    download(file, `${fileBase(name, store.params.size)}.${format}`);
    trackShapeEvent(`download-${format}`);
    if (hasEmboss(store.drawing)) trackShapeEvent("download-embossed");
    downloadDialog.current?.close();
    keep(downloadButton.current);
  };

  /**
   * In the color the cutter has on screen; the card's link can only name
   * one of the CMS's card colors – the closest. The links lead to the live
   * site, wherever the kit is made. Not counted in the statistics: it is
   * the admin's own.
   */
  const saveForMakerWorld = async (button: HTMLElement) => {
    if (!mesh) return;
    const color =
      preview.current?.filament() ?? cardColors[0]?.color ?? "#2a44ff";
    const cardColor = nearestColor(
      cardColors.map((entry) => entry.color),
      color
    );
    const { zip, folder } = await makerWorldZip({
      name: title,
      color,
      cutters: [
        {
          mesh,
          name: title,
          size,
          cookie: shape,
          editorUrl: creationUrl(SITE),
          cardUrl: greetingLink(
            { ...MAKERWORLD_GREETING, color: cardColor },
            "en",
            SITE
          ),
        },
      ],
    });
    download(zip, `${folder}.zip`);
    keep(button);
  };

  return (
    <>
      {/* Kept – below a line of its own, like sharing further down;
          centered under it, wrapping instead of sticking out of the card. */}
      <RuleHeading className="self-stretch">
        {t("export.saveTitle")}
      </RuleHeading>
      <div className="-mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-2.5 self-stretch">
        {admin && (
          <Button
            disabled={!mesh}
            onClick={(event) => saveForMakerWorld(event.currentTarget)}
            title={t("export.makerWorldHint")}
            type="button"
          >
            <CookieIcon
              className={cookieInButton}
              icing="#ff6a1f"
              icon={Megaphone}
              roll={-8}
              size={58}
            />
            {t("export.makerWorld")}
          </Button>
        )}
        <Button
          disabled={!mesh}
          onClick={(event) => {
            if (store.name.trim()) saveAsCookie(event.currentTarget);
            else {
              setNaming(true);
              openDialog(nameDialog);
            }
          }}
          ref={saveButton}
          title={t("jar.saveHint")}
          type="button"
        >
          {shape ? (
            <CookieIcon
              className={cookieInButton}
              roll={-10}
              shape={shape}
              size={58}
            />
          ) : (
            <CookieIcon
              className={cookieInButton}
              kind="chip"
              roll={-10}
              size={58}
            />
          )}
          {saved ? t("jar.saved") : t("jar.save")}
        </Button>
        <Button
          disabled={!mesh}
          kind="primary"
          onClick={() => {
            setDownloading(true);
            openDialog(downloadDialog);
          }}
          ref={downloadButton}
          type="button"
        >
          <CookieIcon
            className={cookieInButton}
            icon={Download}
            roll={12}
            size={58}
          />
          {t("export.download")}
        </Button>
      </div>
      {/* The ways to share below a line of their own – the greeting card
          first, the way few find on their own; each leads to the box further
          down, switched to it. */}
      <RuleHeading className="self-stretch">
        {t("export.shareTitle")}
      </RuleHeading>
      <div className="-mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-2.5 self-stretch">
        <Button
          disabled={!mesh}
          onClick={() => showShareAs("card")}
          title={t("export.shareCardHint")}
          type="button"
        >
          <CookieIcon
            className={cookieInButton}
            icing="#ff5fa8"
            icon={Gift}
            roll={10}
            size={58}
          />
          {t("export.asCard")}
        </Button>
        <Button
          disabled={!mesh}
          onClick={() => showShareAs("picture")}
          title={t("export.asPictureHint")}
          type="button"
        >
          <CookieIcon
            className={cookieInButton}
            icing="#2a44ff"
            icon={ImageIcon}
            roll={-10}
            size={58}
          />
          {t("export.asPicture")}
        </Button>
      </div>
      <NameDialog
        action={t("jar.nameSave")}
        name=""
        onClose={() => setNaming(false)}
        onSubmit={saveNamed}
        open={naming}
        ref={nameDialog}
        title={t("jar.nameAsk")}
      />
      <DownloadDialog
        name={name}
        onClose={() => setDownloading(false)}
        onDownload={downloadAs}
        open={downloading}
        ready={!!mesh}
        ref={downloadDialog}
      />
    </>
  );
};

export default ExportButtons;
