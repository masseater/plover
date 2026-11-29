import { Query } from "@effect/ui";
import { Schema } from "effect";

/** @stability experimental */
export const TODOS = "todos";

/** @stability experimental */
export class ListTodos extends Query.Service<ListTodos>()("todo/ListTodos", {
  success: Schema.Array(Schema.String),
  staleTime: 0,
  reactivityKeys: () => [TODOS],
}) {}
