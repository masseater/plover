import { Query } from "@masseater.dev/plover";
import { Schema } from "effect";

/**
 * @hime5 plover-todo.list-todos.todos
 * @stability experimental
 */
export const TODOS = "todos";

/** @stability experimental */
export class ListTodos extends Query.Service<ListTodos>()({
  success: Schema.Array(Schema.String),
  staleTime: 0,
  reactivityKeys: () => [TODOS],
}) {}
