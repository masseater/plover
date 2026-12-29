import type { PageServices, ShellModel, Tagged } from "@r_masseater/plover-model/app-definition";
import { directionOf } from "@r_masseater/plover-model/i18n";
import type { Localization } from "@r_masseater/plover-model/i18n";
import { traceIdOf } from "@r_masseater/plover-model/server-failures";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { AppFrame } from "#/app-frame/index.ts";
import { FailedPage } from "#/page-states/index.ts";

import type { Content } from "./root.ts";
import { shownLocale } from "./shell-head.ts";

/** @internal */
export interface ViewParts<Route extends Tagged> {
  readonly content: Content<Route>;
  readonly i18n: Localization;
}

/** @internal */
export const shellView =
  <Route extends Tagged>({ content, i18n }: ViewParts<Route>) =>
  <Msg>(
    html: Html.H<Msg>,
    { route, online }: ShellModel<Route>,
    onFailure: () => Msg,
  ): View.Content<Msg, PageServices> =>
    AppFrame(html, {
      direction: directionOf(shownLocale(i18n)),
      online,
      content: content(html, route, {
        onFailure,
        fallback: ({ cause }) => FailedPage(html, { traceId: traceIdOf(cause) }),
      }),
    });
