import { Command } from "@effect/ui";
import { Schema } from "effect";

import { ListTodos } from "./list-todos.ts";
import { TodoMessage } from "./todo-message.ts";

/** @stability experimental */
export class AddTodo extends Command.Service<AddTodo>()("todo/AddTodo", {
  args: { title: Schema.String },
  success: TodoMessage,
  invalidates: () => [ListTodos],
}) {}
