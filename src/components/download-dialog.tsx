import { Download, Info } from "lucide-react";
import { type FormEvent, type RefObject, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "./button";
import CookieIcon from "./cookie-icon";
import Dialog from "./dialog";
import DonateBadge from "./donate-badge";
import Field from "./field";
import { PrintHintList } from "./print-hints";
import { cookieInButton, fieldInput } from "./styles";

export type Format = "3mf" | "stl";

type Props = {
  ref: RefObject<HTMLDialogElement | null>;
  /** Open – the field takes the creation's name, the sun grows in. */
  open: boolean;
  /** Can be built – false while there is no cutter. */
  ready: boolean;
  /**
   * The creation's name – the field starts from it: the editor's title, or
   * the card's name on its page.
   */
  name: string;
  /** Picked: the file is built under the name in the field and saved. */
  onDownload: (format: Format, name: string) => Promise<void>;
  onClose: () => void;
};

/** A format as a big button: its name, what it is good for. */
const option =
  "h-auto justify-start gap-3 rounded-2xl py-3 pr-4 pl-3 text-left whitespace-normal";

/**
 * The download: the creation's name first – asked for while it has none,
 * else there to change (Enter takes the 3MF) – then 3MF, the one to take,
 * with Bambu Studio's print settings, or STL, the raw model. Below, the
 * maker's mark is said before printing; at the corner the sun to buy me a
 * cookie, while they are happy with their cutter.
 */
const DownloadDialog = ({
  ref,
  open,
  ready,
  name,
  onDownload,
  onClose,
}: Props) => {
  const { t } = useTranslation();
  const nameId = useId();
  const [draft, setDraft] = useState("");
  // Untitled when it opened: the label asks. Both are set as it opens and
  // kept while it closes, so nothing jumps.
  const [named, setNamed] = useState(false);
  const [shown, setShown] = useState(open);
  if (open !== shown) {
    setShown(open);
    if (open) {
      setDraft(name);
      setNamed(name.trim() !== "");
    }
  }
  // The 3MF takes a moment to build – its cookie spins meanwhile.
  const [busy, setBusy] = useState<Format | null>(null);

  const pick = async (format: Format) => {
    if (busy) return;
    setBusy(format);
    try {
      await onDownload(format, draft);
    } finally {
      setBusy(null);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    pick("3mf");
  };

  return (
    <Dialog
      className="w-[min(34rem,100%-2rem)] overflow-visible"
      label={t("export.downloadTitle")}
      onClose={onClose}
      outside={
        // Wide: the sun's own row below the scrolling text, as tall as the
        // sun reaches into the dialog – the tips, opened, scroll above it
        // instead of under it. Its line sits level with the sun's middle.
        <div className="flex min-h-24 shrink-0 items-end pr-6 pb-3 pl-26 max-sm:hidden">
          {open && <DonateBadge className="-bottom-6 -left-7" delay={450} />}
          <p className="text-small text-muted">{t("export.donate")}</p>
        </div>
      }
      ref={ref}
    >
      <form className="grid gap-5" onSubmit={submit}>
        <h2 className="pr-12 text-title leading-[1.2] font-bold tracking-title embolden-20">
          {t("export.downloadTitle")}
        </h2>
        <Field
          htmlFor={nameId}
          label={named ? t("export.name") : t("export.nameAsk")}
        >
          {/* As long as the title field allows. */}
          <input
            autoComplete="off"
            className={`${fieldInput} h-11`}
            enterKeyHint="go"
            id={nameId}
            maxLength={60}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t("export.nameExample")}
            spellCheck={false}
            type="text"
            value={draft}
          />
        </Field>
        <div className="grid gap-3">
          <Button
            className={option}
            disabled={!ready || busy !== null}
            kind="primary"
            type="submit"
          >
            <CookieIcon
              className="-my-2 -ml-1"
              icon={Download}
              roll={12}
              size={58}
              spin={busy === "3mf"}
            />
            <span className="grid flex-1 gap-0.5">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {t("export.formatThreeMf")}
                <span className="rounded-full bg-on-accent px-2 py-px text-tiny text-accent">
                  {t("export.recommended")}
                </span>
              </span>
              <small className="text-small font-medium opacity-80">
                {t("export.formatThreeMfHint")}
              </small>
            </span>
          </Button>
          <Button
            className={option}
            disabled={!ready || busy !== null}
            onClick={() => pick("stl")}
            type="button"
          >
            <CookieIcon
              className="-my-2 -ml-1"
              icing="#2a44ff"
              icon={Download}
              roll={-14}
              size={58}
              spin={busy === "stl"}
            />
            <span className="grid flex-1 gap-0.5">
              {t("export.formatStl")}
              <small className="text-small font-medium text-muted">
                {t("export.formatStlHint")}
              </small>
            </span>
          </Button>
        </div>
        {/* The printing tips, as below the buttons – folded here, opened in
            place: a popover over the dialog would cover it. */}
        <details className="group/hints -mt-1">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg text-small text-muted transition-colors select-none hover:text-ink [&::-webkit-details-marker]:hidden">
            <CookieIcon
              className={cookieInButton}
              icing="#2a44ff"
              icon={Info}
              roll={-12}
              size={44}
            />
            {t("hints.title")}
          </summary>
          <div className="mt-2 text-small text-muted">
            <PrintHintList />
          </div>
        </details>
        {/* Said before printing, not found after: the maker's mark. */}
        <p className="-mt-1 text-small text-muted">
          {t("export.signatureNote")}
        </p>
        {/* Narrow, the dialog may scroll (the tips open) – the sun goes along
            beside its line instead of covering the text at the corner. */}
        <div className="relative flex min-h-24 items-center pl-26 sm:hidden">
          {open && (
            <DonateBadge
              className="top-0 bottom-auto left-0 max-sm:left-0"
              delay={450}
            />
          )}
          <p className="text-small text-muted">{t("export.donate")}</p>
        </div>
      </form>
    </Dialog>
  );
};

export default DownloadDialog;
