import { Array as Arr, Config, Context, Effect, Layer, MutableRef, Option } from "effect";

import { unsampled } from "#/unsampled.ts";

/**
 * @hime5 plover.outbound-notice.notice-body
 * @stability experimental
 */
export interface NoticeBody {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
}

/**
 * @hime5 plover.outbound-notice.transactional-notice
 * @stability experimental
 */
export interface TransactionalNotice extends NoticeBody {
  readonly kind: "transactional";
  readonly headers: Readonly<Record<string, string>>;
}

/**
 * @hime5 plover.outbound-notice.marketing-notice
 * @stability experimental
 */
export interface MarketingNotice extends NoticeBody {
  readonly kind: "marketing";
  readonly headers: Readonly<{
    "List-Unsubscribe": `<https://${string}>`;
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click";
  }>;
}

/**
 * @hime5 plover.outbound-notice.notice
 * @stability experimental
 */
export type Notice = TransactionalNotice | MarketingNotice;

/** @stability experimental */
export const transactionalNotice = (body: NoticeBody): TransactionalNotice => ({
  ...body,
  kind: "transactional",
  headers: {},
});

/** @stability experimental */
export const marketingNotice = (
  body: NoticeBody & Readonly<{ unsubscribe: `https://${string}` }>,
): MarketingNotice => ({
  to: body.to,
  subject: body.subject,
  text: body.text,
  kind: "marketing",
  headers: {
    "List-Unsubscribe": `<${body.unsubscribe}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  },
});

/**
 * @hime5 plover.outbound-notice.send-notice
 * @stability experimental
 */
export type SendNotice = (notice: Notice) => Effect.Effect<void>;

/** @stability experimental */
export class Notifier extends Context.Service<Notifier, SendNotice>()(
  "@r_masseater/plover-model/compliance/outbound-notice/Notifier",
) {}

/** @hime5 plover.outbound-notice.delivery */
const DELIVERY = Config.Literal("live", "PLOVER_DELIVERY").pipe(Config.option);

/** @hime5 plover.outbound-notice.held */
const held = MutableRef.make<readonly Notice[]>([]);

/** @internal */
export const heldNotices = (): readonly Notice[] => MutableRef.get(held);

const heldSink: SendNotice = (notice) =>
  Effect.logInfo("plover.notice.held").pipe(
    Effect.annotateLogs({ kind: notice.kind, subject: notice.subject }),
    unsampled,
    Effect.andThen(Effect.sync(() => MutableRef.update(held, Arr.append(notice)))),
  );

/** @stability experimental */
export const notifierLayer = (deliver: SendNotice): Layer.Layer<Notifier, Config.ConfigError> =>
  Layer.effect(
    Notifier,
    DELIVERY.pipe(
      Effect.map((live) => {
        if (Option.isSome(live)) {
          return deliver;
        }
        return heldSink;
      }),
    ),
  );
