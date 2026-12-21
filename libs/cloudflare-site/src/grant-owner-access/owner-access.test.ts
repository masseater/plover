import {
  Application as AccessApplication,
  Policy as AccessPolicy,
} from "@alchemy.run/cloudflare/Access";
import { Stack } from "alchemy";
import { Stage } from "alchemy/Stage";
import { inMemoryState } from "alchemy/State";
import type { CreatedResourceState } from "alchemy/State";
import { Array as Arr, Effect, Layer, Option, Record as Rec, Schema, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { OWNER_POLICY_STACK } from "#/reference-owner-stack/index.ts";

import { ownerAccess } from "./owner-access.ts";

/** @hime5 cloudflare-site.owner-access.test.owner-policy */
const OWNER_POLICY = "OwnerPolicy";

/** @hime5 cloudflare-site.owner-access.test.slide-index */
const SLIDE_INDEX = "DeckSearchIndex";

/** @hime5 cloudflare-site.owner-access.test.held */
const held: CreatedResourceState = {
  resourceType: AccessPolicy.Type,
  namespace: Option.getOrUndefined(Option.none()),
  fqn: OWNER_POLICY,
  logicalId: OWNER_POLICY,
  instanceId: OWNER_POLICY,
  providerVersion: 0,
  status: "created",
  downstream: [],
  bindings: [],
  props: {},
  attr: {},
};

/** @hime5 cloudflare-site.owner-access.test.held-index */
const heldIndex: CreatedResourceState = {
  ...held,
  resourceType: "Cloudflare.Vectorize.Index",
  fqn: SLIDE_INDEX,
  logicalId: SLIDE_INDEX,
  instanceId: SLIDE_INDEX,
};

const decodeCookie = Schema.decodeUnknownOption(
  Schema.Struct({
    sameSiteCookieAttribute: Schema.String,
    httpOnlyCookieAttribute: Schema.Boolean,
  }),
);

/** @hime5 cloudflare-site.owner-access.test.session-cookies */
const sessionCookies = Stack(
  "site",
  {
    providers: Layer.empty,
    state: inMemoryState({
      holder: { prod: { [SLIDE_INDEX]: heldIndex } },
      [OWNER_POLICY_STACK.stack]: { prod: { [OWNER_POLICY]: held } },
    }),
  },
  Effect.gen(function* stack() {
    yield* ownerAccess({
      id: "SiteAccess",
      name: "site-access",
      host: "site.example.com",
      loopbackClients: false,
    });
    const { resources } = yield* Stack;
    return pipe(
      Rec.values(resources),
      Arr.filter(({ Type }) => Type === AccessApplication.Type),
      Arr.map(({ Props }) => decodeCookie(Props)),
      Arr.getSomes,
    );
  }),
).pipe(
  Effect.provideService(Stage, "test"),
  Effect.scoped,
  Effect.map(({ output }) => output),
);

test("the session cookie stays out of cross-site writes and page scripts", () =>
  expect(Effect.runPromise(sessionCookies)).resolves.toStrictEqual([
    { sameSiteCookieAttribute: "lax", httpOnlyCookieAttribute: true },
  ]));
