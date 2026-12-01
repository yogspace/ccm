import { ArrowRight, Download, Gift, Share2 } from "lucide-react";
import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useSnapshot } from "valtio";
import { trackShapeEvent } from "../analytics";
import { cn } from "../cn";
import { download } from "../export/download";
import { resolveColors } from "../glaze";
import type { Greeting } from "../greeting";
import { useCardColor } from "../site-context";
import { creationUrl, store } from "../store";
import Button from "./button";
import CanvasView from "./canvas-view";
import { Card, CardHead, CardTitle } from "./card";
import CardComposer from "./card-composer";
import {
  paintSharePicture,
  SHARE_CARD,
  SHARE_PICTURE_COLORS,
} from "./card-image";
import ColorSwatches from "./color-swatches";
import CookieIcon from "./cookie-icon";
import LinkField, { useShareLink } from "./link-field";
import type { PreviewHandle } from "./preview-3d";
import RingText from "./ring-text";
import Segmented from "./segmented";
import SharePicture from "./share-picture";
import {
  cookieInButton,
  ringOnGlaze,
  shareContent,
  shareMore,
  shareVisual,
} from "./styles";
import { useMounted } from "./use-browser";
import { useGrow } from "./use-grow";
import { useLivePicture } from "./use-live-picture";

type Props = {
  /** The 3D view – it renders the picture from above. */
  preview: RefObject<PreviewHandle | null>;
};

export type ShareMode = "picture" | "card";

/** The picture painted for what the box showed – kept until that changes. */
type Painted = {
  cutter: HTMLCanvasElement;
  key: string;
  file: Promise<File | null>;
};

/** The box's id – the editor's “Share” leads here (showShare). */
const SHARE_ID = "share";

/**
 * Brings the box into view – smoothly, unless motion is reduced; whole
 * where it fits, else from its top – and the focus along, so the keyboard
 * goes on from there.
 */
export const showShare = () => {
  const box = document.getElementById(SHARE_ID);
  if (!box) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fits = box.offsetHeight < window.innerHeight * 0.9;
  box.scrollIntoView({
    behavior: still ? "auto" : "smooth",
    block: fits ? "center" : "start",
  });
  box.focus({ preventScroll: true });
};

/** Set by the box while it is on the page: switches it to a way of sharing. */
let toMode: ((mode: ShareMode) => void) | null = null;

/**
 * The editor's “As a greeting card” and “As a picture”: the box switched to
 * it, then brought into view – measured after the switch, the box grows
 * along.
 */
export const showShareAs = (mode: ShareMode) => {
  toMode?.(mode);
  requestAnimationFrame(showShare);
};

/**
 * “Share creation”: one box below the editor, only what is needed. As a
 * picture: the picture as it will be shared – built by the page, painted
 * only once it is saved or shared – in the favorite color, the link (a
 * click copies it), sharing and saving the picture. As a greeting card: the
 * little card with the message around the cutter, the fields beside it –
 * and the box grows along. The color is the same for both.
 */
const ShareCreation = ({ preview }: Props) => {
  const { t } = useTranslation();
  const { cutter, name } = useSnapshot(store);
  const boxRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const pictureRef = useRef<HTMLDivElement>(null);
  const painted = useRef<Painted | null>(null);
  const [mode, setMode] = useState<ShareMode>("picture");
  useEffect(() => {
    toMode = setMode;
    return () => {
      toMode = null;
    };
  }, []);
  // Kept while switching back and forth – its color for the picture too.
  const [greeting, setGreeting] = useState<Greeting>({
    to: "",
    from: "",
    message: "",
    // The first favorite color – the default.
    color: 0,
  });
  const { chosen, glaze } = useCardColor(greeting.color);
  /** After “Share image”: a note that text and link were copied too. */
  const [textCopied, setTextCopied] = useState(false);
  const title = name.trim() || "Cookie Cutter Maker";
  const pictureName = name.trim() || "Cookie Cutter";
  // The creation's link – short if it is online (link-field.tsx); the
  // browser's, its address is not the server's to know.
  const mounted = useMounted();
  const url = useShareLink(mounted ? creationUrl() : "");
  useGrow(boxRef, bodyRef);

  // The cutter from above in the favorite color, for the picture and the
  // little card alike: anew shortly after drawing, right away for a color.
  const cutterView = useLivePicture<HTMLCanvasElement>(
    boxRef,
    [cutter.mesh],
    () => preview.current?.renderTop(SHARE_CARD.w, SHARE_CARD.h, glaze) ?? null,
    {
      quick: [glaze],
      // Freed once the next has faded in over it (canvas-view.tsx).
      release: (canvas) => {
        setTimeout(() => {
          canvas.width = canvas.height = 0;
        }, 1000);
      },
    }
  );

  /**
   * The picture as a file, for what the box shows – painted on the first
   * press (it starts on pointer down already), kept while nothing changes.
   */
  const pictureFile = () => {
    const place = pictureRef.current;
    if (!(cutterView && place)) return Promise.resolve(null);
    const key = `${glaze}\n${pictureName}`;
    const last = painted.current;
    if (last?.cutter === cutterView && last.key === key) return last.file;
    const fileName = `${title.replace(/[^\p{L}\p{N}]+/gu, "-")}.png`;
    const file = paintSharePicture(
      cutterView,
      pictureName,
      resolveColors(place, SHARE_PICTURE_COLORS)
    ).then((blob) => blob && new File([blob], fileName, { type: "image/png" }));
    painted.current = { cutter: cutterView, key, file };
    return file;
  };

  const shareImage = async () => {
    trackShapeEvent("share-image");
    // The link on its own line, so it does not stick to the text.
    const text = `${t("share.text")}\n${url}`;
    // Some apps (e.g. Signal) take only the image and drop the text – so it is
    // on the clipboard as well, link included. Called right in the click,
    // the share menu as soon as the picture is painted – both before the
    // permission for them expires.
    navigator.clipboard
      ?.writeText(text)
      .then(() => setTextCopied(true))
      .catch(() => undefined);
    const file = await pictureFile();
    if (!file) return;
    navigator.share({ files: [file], title, text }).catch((error: unknown) => {
      // Cancelling the share menu is not an error.
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        console.error(error);
      }
    });
  };

  const saveImage = async () => {
    const file = await pictureFile();
    if (!file) return;
    download(file, file.name);
    trackShapeEvent("save-image");
  };

  // Whether pictures can be shared at all – asked with a stand-in.
  const canShareImage = useMemo(
    () =>
      mounted &&
      !!navigator.canShare?.({
        files: [new File([], "cookie.png", { type: "image/png" })],
        text: url,
      }),
    [mounted, url]
  );

  // In front of the fan's lower edge (editor-app.tsx); the box only holds its
  // content, with the content's own gaps – it grows along (use-grow.ts).
  // Named by its title, it is a region the focus can be moved to.
  return (
    <Card
      aria-labelledby={`${SHARE_ID}-title`}
      className="relative z-10 mt-[calc(var(--fan-card)*-0.45)] block w-[min(100%,52rem)] scroll-mt-6 self-center outline-none"
      id={SHARE_ID}
      ref={boxRef}
      tabIndex={-1}
    >
      <div className="flex flex-col gap-4" ref={bodyRef}>
        <CardHead className="flex-wrap">
          <CardTitle id={`${SHARE_ID}-title`}>{t("share.creation")}</CardTitle>
          <Segmented
            label={t("share.creation")}
            onChange={setMode}
            options={[
              { value: "picture", label: t("share.asPicture") },
              { value: "card", label: t("share.asCard") },
            ]}
            tone="card"
            value={mode}
          />
        </CardHead>
        {/* The picture on the left, the rest beside it; on phones above. */}
        <div className="grid grid-cols-[16rem_minmax(0,1fr)] items-stretch gap-6 max-sm:grid-cols-1">
          {mode === "card" ? (
            <CardComposer
              greeting={greeting}
              onChange={setGreeting}
              picture={cutterView}
            />
          ) : (
            <>
              {/* The picture as it will be shared, built of the page
                  itself; the cutter's place is kept while it renders. */}
              <SharePicture
                aria-label={t("share.imageAlt", { name: title })}
                className={shareVisual}
                glaze={glaze}
                name={pictureName}
                ref={pictureRef}
                role="img"
                waiting={!cutterView && !!cutter.mesh}
              >
                {cutterView && (
                  <CanvasView canvas={cutterView} className="size-full" />
                )}
              </SharePicture>
              <div className={shareContent}>
                <ColorSwatches
                  onChange={(color) => setGreeting({ ...greeting, color })}
                  value={chosen}
                />
                {/* What the link does above it, how it gets short below. */}
                <LinkField
                  disabled={!cutter.mesh}
                  link={url}
                  note={t("share.creationText")}
                  onCopy={() => trackShapeEvent("share-link")}
                />
                <div className={shareMore}>
                  <Button
                    disabled={!cutterView}
                    kind={canShareImage ? undefined : "primary"}
                    onClick={saveImage}
                    onPointerDown={() => pictureFile()}
                    type="button"
                  >
                    <CookieIcon
                      className={cookieInButton}
                      icing="#2a44ff"
                      icon={Download}
                      roll={-12}
                      size={48}
                    />
                    {t("share.saveImage")}
                  </Button>
                  {canShareImage && (
                    <Button
                      disabled={!cutterView}
                      kind="primary"
                      onClick={shareImage}
                      onPointerDown={() => pictureFile()}
                      type="button"
                    >
                      <CookieIcon
                        className={cookieInButton}
                        icing="#ff5fa8"
                        icon={Share2}
                        roll={10}
                        size={48}
                      />
                      {t("share.share")}
                    </Button>
                  )}
                </div>
                {textCopied && (
                  <p className="mt-3 text-small text-muted">
                    {t("share.textCopied")}
                  </p>
                )}
                {/* The other way to share, as a third button below the two –
                    with the card page in miniature, a taste of what it
                    becomes: the ring of words turning, the gift on a little
                    card – beside the invitation, an arrow to follow. */}
                <Button
                  className="group/invite h-auto justify-start gap-3.5 rounded-2xl bg-[color-mix(in_oklab,#ffc31f_24%,var(--color-surface))] py-2.5 pr-3.5 pl-2.5 text-left whitespace-normal text-ink hover:enabled:bg-[color-mix(in_oklab,#ffc31f_36%,var(--color-surface))]"
                  onClick={() => setMode("card")}
                  type="button"
                >
                  <span
                    aria-hidden
                    className="glaze relative aspect-square w-18 flex-none -rotate-4 overflow-hidden rounded-xl bg-glaze shadow-[0_0.45rem_0.9rem_-0.35rem_rgb(4_8_60/0.5)] [transition:--glaze_0.5s_var(--ease-soft),rotate_0.4s_var(--ease-spring),scale_0.4s_var(--ease-spring)] group-hover/invite:scale-106 group-hover/invite:rotate-3"
                    style={{ "--glaze": glaze } as CSSProperties}
                  >
                    <RingText
                      className={cn(
                        ringOnGlaze,
                        "animate-[ring-turn_40s_linear_infinite]"
                      )}
                      text={t("card.ring")}
                    />
                    <span className="absolute inset-1/4 grid -rotate-3 place-items-center rounded-md bg-card-sheet">
                      <CookieIcon
                        className="m-0 [--cookie-scale:0.72]"
                        icing="#ffc31f"
                        icon={Gift}
                        idle={false}
                        roll={-10}
                        size={44}
                      />
                    </span>
                  </span>
                  <span className="grid flex-1 gap-px">
                    <strong>{t("share.cardInvite")}</strong>
                    <small className="text-small font-medium text-muted">
                      {t("share.cardInviteHint")}
                    </small>
                  </span>
                  <CookieIcon
                    className="-mx-1 -my-2 transition-[translate] duration-350 ease-spring group-hover/invite:translate-x-1"
                    icing="#ff5fa8"
                    icon={ArrowRight}
                    idle={false}
                    size={40}
                  />
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </Card>
  );
};

export default ShareCreation;
