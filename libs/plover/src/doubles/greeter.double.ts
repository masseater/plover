import { Context } from "effect";

export class Greeter extends Context.Service<Greeter, { readonly name: string }>()(
  "@r_masseater/plover/doubles/greeter.double/Greeter",
) {}
