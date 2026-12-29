import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { layer } from "@effect/vitest";
import { run } from "@r_masseater/node-repo/process";
import { Config, Effect, FileSystem, Path } from "effect";
import { expect } from "vite-plus/test";

import { rejectsUnauthenticated, servesPage } from "./run-tasks.ts";

/** @hime5 cloudflare-site.run-tasks.test.url */
const URL_WITH_QUERY = "https://notes.example.com/search?q=a&sort=new";

/** @hime5 cloudflare-site.run-tasks.test.marker */
const MARKER = "the owner's $notes";

/** @hime5 cloudflare-site.run-tasks.test.executable */
const EXECUTABLE = 0o755;

/** @hime5 cloudflare-site.run-tasks.test.fake-curl */
const FAKE_CURL = `#!/bin/sh
for last; do :; done
test "$last" = "$FAKE_URL" && printf '%s' "$FAKE_ANSWER"
`;

const answeredBy = Effect.fn(function* answeredBy(command: string, answer: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const bin = yield* fs.makeTempDirectoryScoped();
  const curl = path.join(bin, "curl");
  yield* fs.writeFileString(curl, FAKE_CURL);
  yield* fs.chmod(curl, EXECUTABLE);
  const inherited = yield* Config.String("PATH");
  return yield* run("sh", ["-c", command], {
    env: { PATH: `${bin}:${inherited}`, FAKE_URL: URL_WITH_QUERY, FAKE_ANSWER: answer },
  }).pipe(
    Effect.as(true),
    Effect.catchTag("CommandFailed", () => Effect.succeed(false)),
  );
}, Effect.scoped);

layer(nodeServices, { excludeTestServices: true })("the deploy checks", (it) => {
  it.effect("ask for a URL with a query and look for a marker with a quote as written", () =>
    Effect.gen(function* quoted() {
      const page = servesPage({ url: URL_WITH_QUERY, marker: MARKER });
      const served = yield* answeredBy(page, `<h1>${MARKER}</h1>`);
      const refused = yield* answeredBy(rejectsUnauthenticated(URL_WITH_QUERY), "401");

      expect([served, refused]).toStrictEqual([true, true]);
    }),
  );
});
