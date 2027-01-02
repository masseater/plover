import {
  Autocomplete as KitAutocomplete,
  Combobox as KitCombobox,
  Listbox as DorvelinListbox,
  SearchSelect as DorvelinSearchSelect,
  Select as KitSelect,
  makeCombobox as KitmakeCombobox,
  makeSelect as KitmakeSelect,
} from "@r_masseater/dorvelin";

import { kitComponent } from "#/kit-slots/index.ts";

/** @stability experimental */
export const Autocomplete = kitComponent("autocomplete", KitAutocomplete);

/** @stability experimental */
export const Combobox: typeof KitCombobox = kitComponent("combobox", KitCombobox);

/** @stability experimental */
export const Listbox: typeof DorvelinListbox = kitComponent("listbox", DorvelinListbox);

/** @stability experimental */
export const SearchSelect: typeof DorvelinSearchSelect = kitComponent(
  "search-select",
  DorvelinSearchSelect,
);

/** @stability experimental */
export const Select: typeof KitSelect = kitComponent("select", KitSelect);

/** @stability experimental */
export const makeCombobox: typeof KitmakeCombobox = (options) =>
  kitComponent("combobox", KitmakeCombobox(options));

/** @stability experimental */
export const makeSelect: typeof KitmakeSelect = (options) =>
  kitComponent("select", KitmakeSelect(options));
