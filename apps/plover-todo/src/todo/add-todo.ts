import { Access, Command } from "@r_masseater/plover";
import { Schema } from "effect";

import { ListTodos } from "./list-todos.ts";
import { TodoMessage } from "./todo-message.ts";

/** @stability experimental */
export class AddTodo extends Command.Service<AddTodo>()({
  access: Access.owner,
  impact: "reversible",
  args: { title: Schema.String },
  success: TodoMessage,
  invalidates: () => [ListTodos],
}) {}
