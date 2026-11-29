import { Context } from "effect";

export class Greeter extends Context.Service<Greeter, { readonly name: string }>()(
  "@masseater.dev/plover/shared/doubles/greeter.double/Greeter",
) {}
