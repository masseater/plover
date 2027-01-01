import { ownerAccess, commandService, confirmationSchema } from "@r_masseater/plover";

import { ListTodos } from "./list-todos.ts";
import { TodoMessage } from "./todo-message.ts";

/** @stability experimental */
export class ClearTodos extends commandService<ClearTodos>()({
  access: ownerAccess(),
  impact: "destructive",
  args: { confirmation: confirmationSchema() },
  success: TodoMessage,
  invalidates: () => [ListTodos],
  optimistic: () => [ListTodos.patch({}, () => [])],
  notice: { success: "none" },
}) {}
