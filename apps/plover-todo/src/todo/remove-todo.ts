import { ownerAccess, commandService, confirmationSchema } from "@r_masseater/plover";
import { Schema } from "effect";

import { ListTodos } from "./list-todos.ts";
import { TodoMessage } from "./todo-message.ts";

/** @stability experimental */
export class RemoveTodo extends commandService<RemoveTodo>()({
  access: ownerAccess(),
  impact: "destructive",
  args: { title: Schema.String, confirmation: confirmationSchema() },
  success: TodoMessage,
  invalidates: () => [ListTodos],
}) {}
