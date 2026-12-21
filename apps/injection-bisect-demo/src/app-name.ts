import { appNamed } from "@r_masseater/workers-otel/app-name";

/** @hime5 injection-bisect-demo.app-name.app-name */
export const APP_NAME = "injection-bisect";

export const { requireAppPrefix } = appNamed(APP_NAME);
