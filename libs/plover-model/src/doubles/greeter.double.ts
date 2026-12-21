import { Context } from "effect";

export class Greeter extends Context.Service<Greeter, { readonly name: string }>()(
  "@r_masseater/plover-model/doubles/greeter.double/Greeter",
) {}
