import { Credentials, formatHeaders } from "@distilled.cloud/cloudflare/Credentials";
import {
  Array as Arr,
  Effect,
  Match,
  Option,
  Predicate,
  Record as Rec,
  Result,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { Base64 } from "effect/encoding";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import { scriptSettings } from "./script-settings.ts";

/** @hime5 cloudflare-logs.issues.versions.map-extension */
const MAP_EXTENSION = ".map";

/** @hime5 cloudflare-logs.issues.versions.not-found */
const NOT_FOUND = 404;

/** @hime5 cloudflare-logs.issues.versions.forbidden */
const FORBIDDEN = 403;

/** @hime5 cloudflare-logs.issues.versions.bucket-binding */
const BUCKET_BINDING = "PLOVER_SOURCEMAPS_BUCKET";

/** @hime5 cloudflare-logs.issues.versions.base-binding */
const BASE_BINDING = "PLOVER_BASE";

/** @hime5 cloudflare-logs.issues.versions.client-place */
export interface ClientPlace {
  readonly bucketName: string;
  readonly base: string;
}

/** @hime5 cloudflare-logs.issues.versions.unresolved */
export type Unresolved = "no-map" | "expired" | "no-position" | "forbidden";

/** @hime5 cloudflare-logs.issues.versions.version-source */
export type VersionSource =
  | {
      readonly status: "found";
      readonly modules: readonly string[];
      readonly maps: Readonly<Record<string, string>>;
      readonly client: Option.Option<ClientPlace>;
    }
  | {
      readonly status: Extract<Unresolved, "expired" | "forbidden">;
      readonly client: Option.Option<ClientPlace>;
    };

/** @hime5 cloudflare-logs.issues.versions.binding */
const Binding = Schema.Struct({
  name: Schema.String,
  text: Schema.optional(Schema.String),
});

/** @hime5 cloudflare-logs.issues.versions.module */
const Module = Schema.Struct({
  name: Schema.String,
  content_base64: Schema.optional(Schema.String),
});

/** @hime5 cloudflare-logs.issues.versions.modules */
const Modules = Schema.Array(Module).pipe(Schema.optional);

/** @hime5 cloudflare-logs.issues.versions.bindings-list */
const BindingsList = Schema.Array(Binding).pipe(Schema.optional);

/** @hime5 cloudflare-logs.issues.versions.version-body */
const VersionBody = Schema.Struct({
  result: Schema.Struct({ modules: Modules, bindings: BindingsList }),
});

type Bindings = readonly (typeof Binding.Type)[];

const textOf = (bindings: Bindings, name: string): Option.Option<string> =>
  pipe(
    bindings,
    Arr.findFirst((binding: typeof Binding.Type) => binding.name === name),
    Option.flatMap((binding) => Option.fromUndefinedOr(binding.text)),
  );

const clientOf = (bindings: Bindings): Option.Option<ClientPlace> =>
  Option.all({
    bucketName: textOf(bindings, BUCKET_BINDING),
    base: textOf(bindings, BASE_BINDING),
  });

const bindingOf = (binding: { readonly name: string }): typeof Binding.Type => ({
  name: binding.name,
  ...pipe(
    Rec.get<string, unknown>({ ...binding }, "text"),
    Option.filter(Predicate.isString),
    Option.match({ onNone: () => ({}), onSome: (text) => ({ text }) }),
  ),
});

const deployedClient = Effect.fn(function* deployedClient(accountId: string, scriptName: string) {
  const settings = yield* scriptSettings(accountId, scriptName);
  return pipe(
    settings,
    Option.flatMap((found) => Option.fromNullishOr(found.bindings)),
    Option.map(Arr.map(bindingOf)),
    Option.flatMap(clientOf),
  );
});

const mapsOf = (modules: readonly (typeof Module.Type)[]): Readonly<Record<string, string>> =>
  pipe(
    modules,
    Arr.filter(({ name }) => Str.endsWith(MAP_EXTENSION)(name)),
    Arr.flatMap(({ name, content_base64: content }) =>
      pipe(
        Option.fromUndefinedOr(content),
        Option.flatMap((encoded) => Result.getSuccess(Base64.decodeString(encoded))),
        Option.map((text): readonly [string, string] => [name, text]),
        Arr.fromOption,
      ),
    ),
    Rec.fromEntries,
  );

const foundSource = (body: typeof VersionBody.Type): VersionSource => {
  const modules = Option.getOrElse(Option.fromUndefinedOr(body.result.modules), () => []);
  return {
    status: "found",
    modules: pipe(
      modules,
      Arr.map(({ name }: typeof Module.Type) => name),
    ),
    maps: mapsOf(modules),
    client: clientOf(Option.getOrElse(Option.fromUndefinedOr(body.result.bindings), () => [])),
  };
};

/** @hime5 cloudflare-logs.issues.versions.version-key */
export interface VersionKey {
  readonly scriptName: string;
  readonly versionId: string;
}

/** @internal */
export const readVersion = Effect.fn(function* readVersion(accountId: string, key: VersionKey) {
  const credentials = yield* yield* Credentials;
  const url = `${credentials.apiBaseUrl}/accounts/${accountId}/workers/workers/${key.scriptName}/versions/${key.versionId}`;
  const headers = formatHeaders(credentials);
  const request = HttpClientRequest.get(url).pipe(
    HttpClientRequest.setHeaders(headers),
    HttpClientRequest.setUrlParam("include", "modules,sourcemaps"),
  );
  const response = yield* HttpClient.execute(request);
  if (response.status === NOT_FOUND || response.status === FORBIDDEN) {
    const client = yield* deployedClient(accountId, key.scriptName);
    return Match.value(response.status).pipe(
      Match.when(NOT_FOUND, (): VersionSource => ({ status: "expired", client })),
      Match.orElse((): VersionSource => ({ status: "forbidden", client })),
    );
  }
  const body = yield* HttpClientResponse.filterStatusOk(response).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(VersionBody)),
  );
  return foundSource(body);
});
