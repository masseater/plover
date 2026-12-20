import { Access, Command, Confirmation } from "@r_masseater/plover";
import { Schema } from "effect";

import { ListTodos } from "./list-todos.ts";
import { TodoMessage } from "./todo-message.ts";

/** @stability experimental */
export class RemoveTodo extends Command.Service<RemoveTodo>()({
  access: Access.owner,
  impact: "destructive",
  args: { title: Schema.String, confirmation: Confirmation },
  success: TodoMessage,
  invalidates: () => [ListTodos],
}) {}
