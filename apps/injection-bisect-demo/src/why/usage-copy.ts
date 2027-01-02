/** @hime5 injection-bisect-demo.why.copy.install */
export const INSTALL = `npm install @r_masseater/injection-bisect effect
export OPENROUTER_API_KEY=sk-or-...
export CLOUDFLARE_ACCOUNT_ID=...
export CLOUDFLARE_API_TOKEN=...`;

/** @hime5 injection-bisect-demo.why.copy.code */
export const CODE = `import { detect, openRouter } from "@r_masseater/injection-bisect";
import { Effect } from "effect";

const detection = await Effect.runPromise(
  detect(text, { model: "typesafe/jev-1.13" }).pipe(Effect.provide(openRouter)),
);

const clean =
  detection.status === "injected"
    ? detection.regions.reduceRight(
        (rest, { start, end }) => rest.slice(0, start) + rest.slice(end),
        text,
      )
    : text;`;
