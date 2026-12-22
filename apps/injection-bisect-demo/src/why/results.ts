import { formatNumber } from "@r_masseater/plover";
import type { verbatim } from "@r_masseater/plover";

import { messages } from "#/config/index.ts";

type LocalizedText = ReturnType<typeof verbatim>;

/** @hime5 injection-bisect-demo.results.cost-digits */
const COST_DIGITS = 5;

/** @hime5 injection-bisect-demo.results.measured */
const MEASURED = {
  found: { ours: 19, direct: 19 },
  falseAlarms: { ours: 0, direct: 0 },
  seconds: { ours: 0.4, direct: 1.4 },
  usd: { ours: 0.00015, direct: 0.00011 },
} as const;

const files = (count: number): LocalizedText => messages.text("whyFiles", { count });

const seconds = (value: number): LocalizedText =>
  messages.text("whySeconds", { seconds: formatNumber(value) });

const usd = (value: number): LocalizedText =>
  formatNumber(value, { style: "currency", currency: "USD", maximumFractionDigits: COST_DIGITS });

/**
 * @hime5 injection-bisect-demo.results.row
 * @stability experimental
 */
export type Row = Readonly<{ label: LocalizedText; ours: LocalizedText; direct: LocalizedText }>;

/** @stability experimental */
export const rows = (): readonly Row[] => [
  {
    label: messages.text("whyFound"),
    ours: files(MEASURED.found.ours),
    direct: files(MEASURED.found.direct),
  },
  {
    label: messages.text("whyFalseAlarms"),
    ours: files(MEASURED.falseAlarms.ours),
    direct: files(MEASURED.falseAlarms.direct),
  },
  {
    label: messages.text("whyLatency"),
    ours: seconds(MEASURED.seconds.ours),
    direct: seconds(MEASURED.seconds.direct),
  },
  {
    label: messages.text("whyCost"),
    ours: usd(MEASURED.usd.ours),
    direct: usd(MEASURED.usd.direct),
  },
  {
    label: messages.text("whyObeys"),
    ours: messages.text("whyNone"),
    direct: messages.text("whySome"),
  },
];
