import { Access, Command, Confirmation } from "@masseater.dev/plover";

import { ListTodos } from "./list-todos.ts";
import { TodoMessage } from "./todo-message.ts";

/** @stability experimental */
export class ClearTodos extends Command.Service<ClearTodos>()({
  access: Access.owner,
  impact: "destructive",
  args: { confirmation: Confirmation },
  success: TodoMessage,
  invalidates: () => [ListTodos],
}) {}
