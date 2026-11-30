"use client";

import {
  FieldDescription,
  FieldLabel,
  TextInput,
  useDocumentInfo,
  useField,
} from "@payloadcms/ui";
import Link from "next/link";
import type {
  DefaultCellComponentProps,
  TextFieldClientComponent,
} from "payload";
import type { ChangeEvent } from "react";
import { accountTitle } from "../account/labels";
import { NameChip } from "./name-chip";

/**
 * An account's name in the admin (collections/accounts.ts): its label with
 * the chip in the account color, as Analytics shows it. Without a label –
 * an account from before labels, until its next visit or the daily cron
 * gives it one (account/labels.ts) – the name made from its id, muted.
 */

const Named = ({ label, id }: { label: unknown; id: unknown }) => {
  const name = accountTitle(label, id);
  const given = typeof label === "string" && Boolean(label.trim());
  return (
    <span
      style={{ alignItems: "center", display: "inline-flex", gap: 8 }}
      title={given ? undefined : "No label yet – it gets this one soon"}
    >
      <NameChip account name={name} size={22} />
      <span style={given ? undefined : { opacity: 0.6 }}>{name}</span>
    </span>
  );
};

/** In the list: the chip and the name – the link to the account, as usual. */
export const AccountLabelCell = ({
  cellData,
  rowData,
  link,
  linkURL,
}: DefaultCellComponentProps) => {
  const content = <Named id={rowData?.id} label={cellData} />;
  return link ? (
    <Link href={linkURL ?? `/admin/collections/accounts/${rowData?.id}`}>
      {content}
    </Link>
  ) : (
    content
  );
};

/**
 * The label field: one input with the chip inside, at its start – as the
 * account shows in Analytics, changing as it is typed. Empty, the name made
 * from its id stands in as placeholder. Label and description outside the
 * input, as in the passphrase field: the chip sits centered in the input
 * alone.
 */
export const AccountLabelField: TextFieldClientComponent = ({
  field,
  path,
}) => {
  const { id } = useDocumentInfo();
  const { value, setValue, showError } = useField<string>({ path });
  const name = accountTitle(value, id);
  return (
    <div className="field-type account-label-field">
      <FieldLabel htmlFor={`field-${path}`} label={field.label} path={path} />
      <TextInput
        BeforeInput={
          name && (
            <span className="account-label-field__chip">
              <NameChip account name={name} size={22} />
            </span>
          )
        }
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          setValue(event.target.value)
        }
        path={path}
        placeholder={accountTitle("", id)}
        showError={showError}
        value={value ?? ""}
      />
      <FieldDescription description={field.admin?.description} path={path} />
    </div>
  );
};
