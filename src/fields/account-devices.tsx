"use client";

import { FieldDescription, FieldLabel, useField } from "@payloadcms/ui";
import type {
  DefaultCellComponentProps,
  JSONFieldClientComponent,
} from "payload";
import type { CSSProperties } from "react";
import { type AccountDevice, accountDevices } from "../account/devices";
import { browserName } from "../stats/visit-matrix";

/**
 * The devices as the statistics show them – the browser without its version
 * (kept in the data, not told apart): the same profile once, last seen as
 * its newest.
 */
const shown = (devices: AccountDevice[]) => {
  const merged = new Map<string, AccountDevice>();
  for (const device of devices) {
    const browser = browserName(device.browser) ?? device.browser;
    const key = `${device.device}|${device.os}|${browser}`;
    const known = merged.get(key);
    if (!known || device.seen > known.seen)
      merged.set(key, { ...device, browser });
  }
  return [...merged.values()].sort((a, b) => b.seen.localeCompare(a.seen));
};

/**
 * An account's devices (collections/accounts.ts, account/devices.ts):
 * class, system, browser and the day last seen – read-only, the site writes
 * them. In the list as the classes at a glance.
 */

/** The day as kept (UTC) – shown as that day, wherever the admin is. */
const day = (seen: string) =>
  new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${seen}T00:00:00Z`));

const cell: CSSProperties = {
  borderBottom: "1px solid var(--theme-elevation-100)",
  padding: "6px 10px 6px 0",
  textAlign: "left",
};

const head: CSSProperties = {
  ...cell,
  color: "var(--theme-elevation-500)",
  fontSize: 12,
  fontWeight: 500,
};

const Table = ({ devices }: { devices: AccountDevice[] }) => (
  <table style={{ borderCollapse: "collapse", margin: "6px 0", width: "100%" }}>
    <thead>
      <tr>
        <th style={head}>Device</th>
        <th style={head}>System</th>
        <th style={head}>Browser</th>
        <th style={head}>Last seen</th>
      </tr>
    </thead>
    <tbody>
      {shown(devices).map((device) => (
        <tr key={`${device.device}|${device.os}|${device.browser}`}>
          <td style={cell}>{device.device}</td>
          <td style={cell}>{device.os}</td>
          <td style={cell}>{device.browser}</td>
          <td style={{ ...cell, fontVariantNumeric: "tabular-nums" }}>
            {day(device.seen)}
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);

export const AccountDevicesField: JSONFieldClientComponent = ({
  field,
  path,
}) => {
  const { value } = useField<unknown>({ path });
  const devices = accountDevices(value);
  return (
    <div className="field-type" style={{ marginBottom: 24 }}>
      <FieldLabel label={field.label} path={path} />
      {devices.length > 0 ? (
        <Table devices={devices} />
      ) : (
        <p style={{ color: "var(--theme-elevation-500)", margin: "4px 0" }}>
          None yet – noted from its next visit on.
        </p>
      )}
      <FieldDescription description={field.admin?.description} path={path} />
    </div>
  );
};

/** In the list: how many, and their classes – “2 · desktop, mobile”. */
export const AccountDevicesCell = ({ cellData }: DefaultCellComponentProps) => {
  const devices = accountDevices(cellData);
  if (devices.length === 0) return <span>—</span>;
  const classes = [...new Set(devices.map((device) => device.device))];
  return (
    <span
      title={shown(devices)
        .map((device) => `${device.device} · ${device.os} · ${device.browser}`)
        .join("\n")}
    >
      {shown(devices).length} · {classes.join(", ")}
    </span>
  );
};
