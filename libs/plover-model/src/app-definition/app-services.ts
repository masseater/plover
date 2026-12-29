import type { confirmerLayer } from "@r_masseater/dorvelin";
import type { Layer } from "effect";
import type { Router } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Toaster } from "effect/ui/kit";

import type { ReactiveServices } from "#/atom/index.ts";

import type { Remote } from "./register.ts";
import type { ToastCalls } from "./toast-calls.ts";

/**
 * @hime5 plover.app.app-services
 * @stability experimental
 */
export type AppServices = Html.Host | Router.Services | Remote | ReactiveServices;

/**
 * @hime5 plover.app-services.frame-services
 * @stability experimental
 */
export type FrameServices = Layer.Success<typeof confirmerLayer> | Toaster | ToastCalls;

/**
 * @hime5 plover.app-services.page-services
 * @stability experimental
 */
export type PageServices = AppServices | FrameServices;
