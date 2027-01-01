import {
  ShaderFitOptions,
  ShaderMount,
  defaultObjectSizing,
  getShaderColorFromString,
  meshGradientFragmentShader,
} from "@paper-design/shaders";
import { Array as Arr, Effect, Stream, String as Str, pipe } from "effect";
import { Mount } from "effect/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { styled } from "#/mark-element/index.ts";
import type { HtmlElement } from "#/mark-element/index.ts";
import { newTab } from "#/text/index.ts";
import type { LinkTarget } from "#/text/index.ts";

/** @hime5 plover.design-system.stage.center */
const CENTER = "0.5";

/** @hime5 plover.design-system.stage.pointer-attribute */
const POINTER_ATTRIBUTE = "data-pointer";

/** @hime5 plover.design-system.stage.layer */
const LAYER = "[data-stage-layer]";

/** @hime5 plover.design-system.stage.backdrop-range */
const BACKDROP_RANGE = { first: 1, last: 8 } as const;

/** @hime5 plover.design-system.stage.shader */
const SHADER = {
  speed: 0.2,
  firstFrame: 0,
  minPixelRatio: 1,
  maxPixelCount: 230_400,
} as const;

/** @hime5 plover.design-system.stage.mesh */
const MESH = {
  u_distortion: 0.85,
  u_swirl: 0.35,
  u_grainMixer: 0,
  u_grainOverlay: 0.06,
  u_fit: ShaderFitOptions[defaultObjectSizing.fit],
  u_rotation: defaultObjectSizing.rotation,
  u_scale: defaultObjectSizing.scale,
  u_offsetX: defaultObjectSizing.offsetX,
  u_offsetY: defaultObjectSizing.offsetY,
  u_originX: defaultObjectSizing.originX,
  u_originY: defaultObjectSizing.originY,
  u_worldWidth: defaultObjectSizing.worldWidth,
  u_worldHeight: defaultObjectSizing.worldHeight,
} as const;

/** @hime5 plover.design-system.stage.place */
interface Place {
  readonly x: number;
  readonly y: number;
}

/** @hime5 plover.design-system.stage.follower */
interface Follower {
  readonly locate: (node: HTMLElement, event: PointerEvent) => Place;
  readonly targets: (node: HTMLElement) => readonly HTMLElement[];
}

const place = (
  targets: readonly HTMLElement[],
  at: Readonly<{ active: boolean; x: string; y: string }>,
): void => {
  for (const target of targets) {
    target.toggleAttribute(POINTER_ATTRIBUTE, at.active);
    target.style.setProperty("--mx", at.x);
    target.style.setProperty("--my", at.y);
  }
};

const listening = (node: HTMLElement, follower: Follower): Stream.Stream<never> =>
  Stream.unwrap(
    Effect.acquireRelease(
      Effect.sync(() => {
        const move = (event: PointerEvent): void => {
          const { x, y } = follower.locate(node, event);
          place(follower.targets(node), { active: true, x: String(x), y: String(y) });
        };
        const leave = (): void => {
          place(follower.targets(node), { active: false, x: CENTER, y: CENTER });
        };
        node.addEventListener("pointermove", move);
        node.addEventListener("pointerleave", leave);
        node.addEventListener("pointercancel", leave);
        return { move, leave };
      }),
      ({ move, leave }) =>
        Effect.sync(() => {
          node.removeEventListener("pointermove", move);
          node.removeEventListener("pointerleave", leave);
          node.removeEventListener("pointercancel", leave);
        }),
    ).pipe(Effect.as(Stream.never)),
  );

/** @hime5 plover.design-system.stage.follow-element */
const FollowElement = Mount.makeStream("FollowElement", {}, (node: HTMLElement) =>
  listening(node, {
    locate: (target, event) => {
      const { left, top, width, height } = target.getBoundingClientRect();
      return { x: (event.clientX - left) / width, y: (event.clientY - top) / height };
    },
    targets: (target) => [target],
  }),
);

/** @hime5 plover.design-system.stage.follow-viewport */
const FollowViewport = Mount.makeStream("FollowViewport", {}, (node: HTMLElement) =>
  listening(node, {
    locate: (_target, event) => ({
      x: event.clientX / globalThis.innerWidth,
      y: event.clientY / globalThis.innerHeight,
    }),
    targets: (target) => [...target.querySelectorAll<HTMLElement>(LAYER)],
  }),
);

const backdropColors = (node: HTMLElement): readonly string[] => {
  const style = globalThis.getComputedStyle(node);
  return pipe(
    Arr.range(BACKDROP_RANGE.first, BACKDROP_RANGE.last),
    Arr.map((index) => Str.trim(style.getPropertyValue(`--ds-backdrop-${String(index)}`))),
    Arr.takeWhile(Str.isNonEmpty),
  );
};

/** @hime5 plover.design-system.stage.shader-style-attribute */
const SHADER_STYLE_ATTRIBUTE = "data-paper-shader";

/** @hime5 plover.design-system.stage.shader-style */
const SHADER_STYLE = `@layer paper-shaders {
  :where([${SHADER_STYLE_ATTRIBUTE}]) {
    isolation: isolate;
    position: relative;

    & > canvas {
      contain: strict;
      display: block;
      position: absolute;
      inset: 0;
      z-index: -1;
      width: 100%;
      height: 100%;
      border-radius: inherit;
      corner-shape: inherit;
    }
  }
}`;

/** @stability experimental */
export const ensureShaderStyle = (document: Document): void => {
  if (document.querySelector(`style[${SHADER_STYLE_ATTRIBUTE}]`) === null) {
    const style = document.createElement("style");
    style.textContent = SHADER_STYLE;
    style.setAttribute(SHADER_STYLE_ATTRIBUTE, "");
    document.head.insertBefore(style, document.head.firstChild);
  }
};

const shaderOf = (node: HTMLElement, colors: readonly string[]): ShaderMount => {
  ensureShaderStyle(node.ownerDocument);
  return new ShaderMount(
    node,
    meshGradientFragmentShader,
    {
      ...MESH,
      u_colors: pipe(
        colors,
        Arr.map((color) => getShaderColorFromString(color)),
      ),
      u_colorsCount: colors.length,
    },
    {},
    SHADER.speed,
    SHADER.firstFrame,
    SHADER.minPixelRatio,
    SHADER.maxPixelCount,
  );
};

/** @hime5 plover.design-system.stage.mesh-gradient */
const MeshGradient = Mount.makeStream("MeshGradient", {}, (node: HTMLElement) =>
  Stream.unwrap(
    Effect.acquireRelease(
      Effect.sync(() =>
        pipe(
          backdropColors(node),
          Arr.match({
            onEmpty: () => [],
            onNonEmpty: (colors) => [shaderOf(node, colors)],
          }),
        ),
      ),
      (shaders) =>
        Effect.sync(() => {
          for (const shader of shaders) {
            shader.dispose();
          }
        }),
    ).pipe(Effect.as(Stream.never)),
  ),
);

/** @hime5 plover.design-system.stage.follow-element-mount */
const FOLLOW_ELEMENT = FollowElement();

/** @hime5 plover.design-system.stage.follow-viewport-mount */
const FOLLOW_VIEWPORT = FollowViewport();

/** @hime5 plover.design-system.stage.mesh-gradient-mount */
const MESH_GRADIENT = MeshGradient();

const Backdrop = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "div"> =>
  styled(html.div, "backdrop", { "aria-hidden": "true" }).children(
    styled(html.div, "backdrop-still").children(
      styled(html.div, "backdrop-canvas").onMount(MESH_GRADIENT),
    ),
    styled(html.div, "spotlight"),
  );

/**
 * @hime5 plover.design-system.morph-kind
 * @stability experimental
 */
export type MorphKind = "shape" | "text";

/** @stability experimental */
export const Stage = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ children: View.Children<Msg, never> }>,
): HtmlElement<Msg, "div"> =>
  styled(html.div, "stage")
    .onMount(FOLLOW_VIEWPORT)
    .children(
      styled(html.div, "stage-layer", { "data-stage-layer": "" }).children(Backdrop(html)),
      options.children,
    );

/** @stability experimental */
export const WavyLink = <Msg>(
  html: Html.H<Msg>,
  options: LinkTarget & Readonly<{ text: string }>,
): HtmlElement<Msg, "a"> =>
  styled(html.a, "wavy-link", {
    href: options.href,
    "aria-label": options.text,
    translate: "no",
    ...newTab(options.external),
  })
    .style({ "--n": String(options.text.length) })
    .onMount(FOLLOW_ELEMENT)
    .children(
      pipe(
        Arr.fromIterable(options.text),
        Arr.map((letter, index) =>
          styled(html.span.key(`${letter}-${String(index)}`), "wavy-letter", {
            "aria-hidden": "true",
          })
            .style({ "--i": String(index) })
            .children(letter),
        ),
      ),
    );

/** @stability experimental */
export const Morph = <Out>(
  element: Readonly<{ style: (styles: Readonly<Record<string, string>>) => Out }>,
  name: string,
  kind: MorphKind = "shape",
): Out => element.style({ viewTransitionName: name, viewTransitionClass: `morph-${kind}` });
