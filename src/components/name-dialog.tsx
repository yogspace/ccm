import { Check } from "lucide-react";
import { type FormEvent, type RefObject, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "./button";
import CookieIcon from "./cookie-icon";
import Dialog from "./dialog";
import Field from "./field";
import { cookieInButton, fieldInput } from "./styles";

type Props = {
  ref: RefObject<HTMLDialogElement | null>;
  /** Open – the field takes `name` as it opens. */
  open: boolean;
  title: string;
  name: string;
  /** The button's word – “Save”, “Rename”. */
  action: string;
  /**
   * Given the name in the field – may take a moment (online), the cookie
   * spins meanwhile. True closes the dialog; false keeps it open.
   */
  onSubmit: (name: string) => Promise<boolean> | boolean;
  onClose: () => void;
  /** Below the field: what went wrong, say. */
  note?: string;
};

/**
 * A cookie's name, asked for: saved without one (export-buttons.tsx), or
 * renamed in the jar (cookie-bar.tsx). Enter takes it, empty is fine too.
 */
const NameDialog = ({
  ref,
  open,
  title,
  name,
  action,
  onSubmit,
  onClose,
  note,
}: Props) => {
  const { t } = useTranslation();
  const id = useId();
  const [draft, setDraft] = useState(name);
  // Set as it opens, kept while it closes – nothing jumps.
  const [shown, setShown] = useState(open);
  if (open !== shown) {
    setShown(open);
    if (open) setDraft(name);
  }
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (await onSubmit(draft)) ref.current?.close();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      className="w-[min(28rem,100%-2rem)]"
      label={title}
      onClose={onClose}
      ref={ref}
    >
      <form className="grid gap-5" onSubmit={submit}>
        <h2 className="pr-12 text-title leading-[1.2] font-bold tracking-title embolden-20">
          {title}
        </h2>
        <Field htmlFor={id} label={t("export.name")}>
          {/* As long as the title field allows. */}
          <input
            autoComplete="off"
            className={`${fieldInput} h-11`}
            data-autofocus
            enterKeyHint="done"
            id={id}
            maxLength={60}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t("export.nameExample")}
            spellCheck={false}
            type="text"
            value={draft}
          />
        </Field>
        {note && <p className="-mt-2 text-small text-muted">{note}</p>}
        <div className="flex justify-end">
          <Button disabled={busy} kind="primary" type="submit">
            <CookieIcon
              className={cookieInButton}
              icing="#00b86b"
              icon={Check}
              roll={-8}
              size={48}
              spin={busy}
            />
            {action}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

export default NameDialog;
