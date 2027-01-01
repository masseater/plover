import { commandService, lineSchema, ownerAccess } from "@r_masseater/plover";

import { messages } from "#/messages.ts";

import { ListTodos } from "./list-todos.ts";
import { TodoMessage } from "./todo-message.ts";

/** @stability experimental */
export class AddTodo extends commandService<AddTodo>()({
  access: ownerAccess(),
  impact: "reversible",
  args: { title: lineSchema({ max: 120 }) },
  success: TodoMessage,
  invalidates: () => [ListTodos],
  optimistic: ({ title }) => [ListTodos.patch({}, (todos) => [...todos, title])],
  notice: { success: () => messages.text("added") },
}) {}
