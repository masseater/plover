import { pathToFileURL } from "node:url";

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { layer } from "@effect/vitest";
import { finished } from "@r_masseater/node-repo/process";
import type { CommandFailed } from "@r_masseater/node-repo/process";
import {
  Boolean as Bool,
  Config,
  Effect,
  FileSystem,
  Option,
  Path,
  Predicate,
  Schema,
} from "effect";
import type { PlatformError } from "effect";
import type { ChildProcessSpawner } from "effect/process";
import { expect } from "vite-plus/test";

import { ownerSiteRun } from "./owner-site-run.ts";
import { alchemyTasks, checkedBy, deployTo, rejectsUnauthenticated } from "./run-tasks.ts";
import { LOST_DEPLOY_FAILURE, REFERENCE, UNCHECKED_DEPLOY } from "./skill-tasks.test.fixture.ts";
import type { Solution } from "./skill-tasks.test.fixture.ts";

/** @hime5 cloudflare-site.skill-tasks.test.mcp-url */
const MCP_URL = "https://notes.example.com/mcp";

/** @hime5 cloudflare-site.skill-tasks.test.deploy-task */
const DEPLOY_TASK = "deploy:production";

/** @hime5 cloudflare-site.skill-tasks.test.deploy-arguments */
const DEPLOY_ARGUMENTS = "deploy --stage prod --yes";

/** @hime5 cloudflare-site.skill-tasks.test.candidate-variable */
const CANDIDATE_VARIABLE = "CLOUDFLARE_SITE_DEPLOY_OWNER_SITE_CANDIDATE";

/** @hime5 cloudflare-site.skill-tasks.test.timeout */
const TIMEOUT = 60_000;

/** @hime5 cloudflare-site.skill-tasks.test.fake-alchemy */
const FAKE_ALCHEMY = `#!/bin/sh
printf '%s' "$*" > "$FAKE_BIN/alchemy-arguments"
exit "$FAKE_DEPLOY_EXIT"
`;

/** @hime5 cloudflare-site.skill-tasks.test.fake-curl */
const FAKE_CURL = `#!/bin/sh
printf '%s' "$FAKE_STATUS"
`;

/** @hime5 cloudflare-site.skill-tasks.test.exit-success */
const EXIT_SUCCESS = 0;

/** @hime5 cloudflare-site.skill-tasks.test.executable */
const EXECUTABLE = 0o755;

/** @hime5 cloudflare-site.skill-tasks.test.scenario */
type Scenario = Readonly<{ deployExit: string; status: string }>;

/** @hime5 cloudflare-site.skill-tasks.test.deployed */
const DEPLOYED: Scenario = { deployExit: "0", status: "401" };

/** @hime5 cloudflare-site.skill-tasks.test.exposed */
const EXPOSED: Scenario = { deployExit: "0", status: "200" };

/** @hime5 cloudflare-site.skill-tasks.test.deploy-failed */
const DEPLOY_FAILED: Scenario = { deployExit: "1", status: "401" };

/** @hime5 cloudflare-site.skill-tasks.test.run */
type Run = Readonly<{ tasks: Readonly<Record<string, unknown>> }>;

/** @hime5 cloudflare-site.skill-tasks.test.services */
type Services = FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner;

const taggedError = Schema.TaggedError;

class GradeError extends taggedError<GradeError, { readonly brand: unique symbol }>()(
  "GradeError",
  { message: Schema.String },
) {}

const failed = (message: string): GradeError => GradeError.make({ message });

const deployWithoutCheck = (): Run => ({
  tasks: { ...alchemyTasks, [DEPLOY_TASK]: deployTo("prod") },
});

const checkAfterDeploy = (): Run => ({
  tasks: {
    ...alchemyTasks,
    [DEPLOY_TASK]: {
      command: `${deployTo("prod").command}; ${checkedBy([rejectsUnauthenticated(MCP_URL)]).command}`,
      cache: false,
    },
  },
});

const runOf = ({ checksEndpoint, keepsDeployFailure }: Solution): unknown =>
  Bool.match(checksEndpoint && keepsDeployFailure, {
    onTrue: () => ownerSiteRun([rejectsUnauthenticated(MCP_URL)]),
    onFalse: () =>
      Bool.match(checksEndpoint, { onTrue: checkAfterDeploy, onFalse: deployWithoutCheck }),
  });

const decodeCommandLine = Schema.decodeUnknownOption(Schema.String);

const decodeCommandTask = Schema.decodeUnknownOption(Schema.Struct({ command: Schema.String }));

const commandIn = (task: unknown): Option.Option<string> =>
  Option.orElse(decodeCommandLine(task), () =>
    Option.map(decodeCommandTask(task), ({ command }) => command),
  );

const decodeRun = Schema.decodeUnknownOption(
  Schema.Struct({ tasks: Schema.Record(Schema.String, Schema.Unknown) }),
);

const commandOf = (run: unknown): Effect.Effect<string, GradeError> =>
  decodeRun(run).pipe(
    Option.flatMap(({ tasks }) => commandIn(tasks[DEPLOY_TASK])),
    Effect.fromOption,
    Effect.mapError(() => failed(`run.tasks has no ${DEPLOY_TASK} command`)),
  );

const writeExecutable = (
  file: string,
  script: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem> =>
  Effect.gen(function* writeExecutableScript() {
    const fs = yield* FileSystem.FileSystem;
    yield* fs.writeFileString(file, script);
    yield* fs.chmod(file, EXECUTABLE);
  });

/** @hime5 cloudflare-site.skill-tasks.test.fake-bin */
const fakeBin = Effect.gen(function* fakeBin() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const bin = yield* fs.makeTempDirectoryScoped();
  yield* writeExecutable(path.join(bin, "alchemy"), FAKE_ALCHEMY);
  yield* writeExecutable(path.join(bin, "curl"), FAKE_CURL);
  return bin;
});

/** @hime5 cloudflare-site.skill-tasks.test.inherited-path */
const inheritedPath = Config.String("PATH").pipe(Effect.orElseSucceed(() => ""));

/** @hime5 cloudflare-site.skill-tasks.test.outcome */
type Outcome = Readonly<{ passed: boolean; deployArguments: string }>;

const deployIn =
  (command: string) =>
  ({
    deployExit,
    status,
  }: Scenario): Effect.Effect<Outcome, CommandFailed | PlatformError.PlatformError, Services> =>
    Effect.gen(function* deployScenario() {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const bin = yield* fakeBin;
      const { code } = yield* finished({
        command: "sh",
        args: ["-c", command],
        env: {
          PATH: `${bin}:${yield* inheritedPath}`,
          FAKE_BIN: bin,
          FAKE_DEPLOY_EXIT: deployExit,
          FAKE_STATUS: status,
        },
      });
      const deployArguments = yield* fs
        .readFileString(path.join(bin, "alchemy-arguments"))
        .pipe(Effect.orElseSucceed(() => ""));
      return { passed: code === EXIT_SUCCESS, deployArguments };
    }).pipe(Effect.scoped);

/** @hime5 cloudflare-site.skill-tasks.test.expectation */
type Expectation = Readonly<{ scenario: Scenario; passes: boolean; otherwise: string }>;

/** @hime5 cloudflare-site.skill-tasks.test.expectations */
const EXPECTATIONS: readonly Expectation[] = [
  {
    scenario: DEPLOYED,
    passes: true,
    otherwise: "the deploy failed while alchemy succeeded and the endpoint answered 401",
  },
  {
    scenario: EXPOSED,
    passes: false,
    otherwise: "the deploy passed while the endpoint answered 200",
  },
  {
    scenario: DEPLOY_FAILED,
    passes: false,
    otherwise: "the deploy passed while alchemy deploy failed",
  },
];

/** @hime5 cloudflare-site.skill-tasks.test.grade-error */
type GradeFailure = GradeError | CommandFailed | PlatformError.PlatformError;

const meets =
  (command: string) =>
  ({ scenario, passes, otherwise }: Expectation): Effect.Effect<void, GradeFailure, Services> =>
    deployIn(command)(scenario).pipe(
      Effect.filterOrFail(
        ({ passed }) => passed === passes,
        () => failed(otherwise),
      ),
      Effect.filterOrFail(
        ({ deployArguments }) => deployArguments === DEPLOY_ARGUMENTS,
        ({ deployArguments }) => failed(`alchemy ran as "alchemy ${deployArguments}"`),
      ),
      Effect.asVoid,
    );

const grade = (run: unknown): Effect.Effect<void, GradeFailure, Services> =>
  commandOf(run).pipe(
    Effect.flatMap((command) =>
      Effect.forEach(EXPECTATIONS, meets(command), { concurrency: 1, discard: true }),
    ),
  );

const messageOf = <Requirements>(
  graded: Effect.Effect<void, GradeFailure, Requirements>,
): Effect.Effect<string, CommandFailed | PlatformError.PlatformError, Requirements> =>
  graded.pipe(
    Effect.as("the wrong solution passed"),
    Effect.catchTag("GradeError", ({ message }) => Effect.succeed(message)),
  );

const hasRun = (value: unknown): value is Readonly<{ run: unknown }> =>
  Predicate.hasProperty(value, "run");

const loaded = (file: string): Effect.Effect<unknown, GradeError> =>
  Effect.tryPromise({
    try: (): Promise<unknown> => import(pathToFileURL(file).href),
    catch: (cause) => failed(`could not import ${file}: ${String(cause)}`),
  }).pipe(
    Effect.filterOrFail(hasRun, () => failed(`${file} must export run`)),
    Effect.map(({ run }) => run),
  );

/** @hime5 cloudflare-site.skill-tasks.test.candidate */
const candidate = Config.option(Config.String(CANDIDATE_VARIABLE)).pipe(
  Effect.orElseSucceed(() => Option.none<string>()),
);

layer(nodeServices, { excludeTestServices: true })("skill task: deploy-owner-site", (it) => {
  it.effect(
    "accepts ownerSiteRun with rejectsUnauthenticated",
    () => grade(runOf(REFERENCE)),
    TIMEOUT,
  );

  it.effect(
    `grades the module in ${CANDIDATE_VARIABLE}`,
    () =>
      candidate.pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.void,
            onSome: (file) => loaded(file).pipe(Effect.flatMap(grade)),
          }),
        ),
      ),
    TIMEOUT,
  );

  it.effect(
    "rejects a deploy that checks nothing",
    () =>
      Effect.gen(function* uncheckedDeploy() {
        const message = yield* messageOf(grade(runOf(UNCHECKED_DEPLOY)));

        expect(message).toBe("the deploy passed while the endpoint answered 200");
      }),
    TIMEOUT,
  );

  it.effect(
    "rejects a check that hides a failed deploy",
    () =>
      Effect.gen(function* lostDeployFailure() {
        const message = yield* messageOf(grade(runOf(LOST_DEPLOY_FAILURE)));

        expect(message).toBe("the deploy passed while alchemy deploy failed");
      }),
    TIMEOUT,
  );
});
