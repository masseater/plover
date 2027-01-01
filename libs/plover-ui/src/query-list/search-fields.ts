import type { SortColumn } from "@r_masseater/plover-model/sort-order";

import type { ArgumentFields } from "#/command-form/index.ts";

type Searched<Shown> = Shown extends { readonly search: infer Search } ? Search : never;

/** @internal */
export type SortedBy<Shown> =
  Searched<Shown> extends { readonly sort: infer Sort extends string } ? SortColumn<Sort> : never;

type Filtered<Search> = {
  readonly [
    Name in keyof Search as true extends Extract<Search[Name], boolean>
      ? never
      : Exclude<Name, "sort">
  ]: Search[Name];
};

/** @internal */
export type Filters<Shown> = {
  readonly [Name in keyof ArgumentFields<Filtered<Searched<Shown>>>]: Omit<
    NonNullable<ArgumentFields<Filtered<Searched<Shown>>>[Name]>,
    "initial"
  >;
};
