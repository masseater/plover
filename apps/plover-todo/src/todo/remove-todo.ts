import { commandService, confirmationSchema, lineSchema, ownerAccess } from "@r_masseater/plover";
import { Array as Arr, pipe } from "effect";

import { messages } from "#/messages.ts";

import { ListTodos } from "./list-todos.ts";
import { TodoMessage } from "./todo-message.ts";

/** @stability experimental */
export class RemoveTodo extends commandService<RemoveTodo>()({
  access: ownerAccess(),
  impact: "destructive",
  args: { title: lineSchema({ max: 120 }), confirmation: confirmationSchema() },
  success: TodoMessage,
  invalidates: () => [ListTodos],
  optimistic: ({ title }) => [
    ListTodos.patch({}, (todos) =>
      pipe(
        todos,
        Arr.filter((todo) => todo !== title),
      ),
    ),
  ],
  notice: { success: () => messages.text("removed") },
}) {}
