"use client";

import { useDocumentInfo, useFormFields } from "@payloadcms/ui";
import Link from "next/link";
import type { DefaultCellComponentProps } from "payload";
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

/** Below the label field: how it shows in Analytics. */
export const AccountLabelChip = () => {
  const { id } = useDocumentInfo();
  const label = useFormFields(([fields]) => fields.label?.value);
  if (!id) return null;
  return (
    <div style={{ marginTop: 8 }}>
      <Named id={id} label={label} />
    </div>
  );
};
