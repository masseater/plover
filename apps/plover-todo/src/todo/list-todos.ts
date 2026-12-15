import { Access, Query } from "@masseater.dev/plover";
import { Schema } from "effect";

/**
 * @hime5 plover-todo.list-todos.todos
 * @stability experimental
 */
export const TODOS = "todos";

/** @hime5 plover-todo.list-todos.most-todos */
const MOST_TODOS = 200;

/** @stability experimental */
export class ListTodos extends Query.Service<ListTodos>()({
  access: Access.owner,
  success: Schema.Array(Schema.String),
  maxItems: MOST_TODOS,
  staleTime: 0,
  reactivityKeys: () => [TODOS],
}) {}
