import { appNamed } from "@r_masseater/workers-otel/app-name";

import { TITLE } from "#/config/index.ts";

/** @hime5 injection-bisect-demo.app-name.app-name */
export const APP_NAME: typeof TITLE = TITLE;

export const { requireAppPrefix } = appNamed(APP_NAME);
