import { ownerAccess, commandService } from "@r_masseater/plover";
import { Schema } from "effect";

import { ListTodos } from "./list-todos.ts";
import { TodoMessage } from "./todo-message.ts";

/** @stability experimental */
export class AddTodo extends commandService<AddTodo>()({
  access: ownerAccess(),
  impact: "reversible",
  args: { title: Schema.String },
  success: TodoMessage,
  invalidates: () => [ListTodos],
}) {}
