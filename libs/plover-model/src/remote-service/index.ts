export { commandService } from "./command.ts";
export { Confirmation, confirmationSchema, confirmed } from "./confirmation.ts";
export type { Confirmed } from "./confirmation.ts";
export { VersionConflict, expectVersion, versionConflictSchema } from "./conflict.ts";
export { infiniteQueryService, queryService, streamQueryService } from "./query.ts";
export type { ItemsBound } from "./query.ts";
export {
  IDEMPOTENCY_HEADER,
  REFRESH_HEADER,
  Refresh,
  Refreshed,
  isOptimistic,
  targetsOf,
} from "./refresh.ts";
export type { Target } from "./refresh.ts";
export {
  GET_URL_LIMIT,
  SERVICE_METHOD,
  SERVICE_SHAPE,
  answerOf,
  cursorOf,
  itemKeyOf,
  jsonOf,
  jsonText,
  methodOf,
  queryBodyOf,
  readQueryBody,
  rememberCursor,
  shapeOf,
  streamRpc,
  supportedShape,
  tooLongForGet,
} from "./remote.ts";
export type {
  Implementation,
  Method,
  RemoteService,
  Shape,
  StreamRpc,
  UnsupportedService,
} from "./remote.ts";
