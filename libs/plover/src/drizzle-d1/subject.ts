import type { AnyRelations, EmptyRelations } from "drizzle-orm";
import { Effect, Schema } from "effect";

import { Principals, authorized } from "#/access.ts";
import type { SignedIn } from "#/access.ts";

import type { D1Drizzle } from "./drizzle-d1.ts";

/**
 * @hime5 plover.drizzle-d1.authorized
 * @stability experimental
 */
export const AuthorizedSubject = Schema.String.pipe(Schema.brand("plover/Authorized"));

/** @stability experimental */
export type Authorized = typeof AuthorizedSubject.Type;

/** @hime5 plover.drizzle-d1.owner-subject */
const OWNER_SUBJECT = "owner";

const subjectOf = (principal: SignedIn): Authorized => {
  if (Principals.guards.Owner(principal)) {
    return AuthorizedSubject.make(OWNER_SUBJECT);
  }
  return AuthorizedSubject.make(principal.email);
};

/**
 * @hime5 plover.drizzle-d1.current-subject
 * @stability experimental
 */
export const currentSubject: Effect.Effect<Authorized> = authorized.pipe(Effect.map(subjectOf));

/** @stability experimental */
export type Within<Relations extends AnyRelations = EmptyRelations> = D1Drizzle<Relations> &
  Readonly<{ subject: Authorized }>;
