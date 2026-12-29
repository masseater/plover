import {
  Checkbox as KitCheckbox,
  CheckboxGroup as KitCheckboxGroup,
  RadioGroup as KitRadioGroup,
  SegmentedControl as DorvelinSegmentedControl,
  Switch as KitSwitch,
  Toggle as KitToggle,
  ToggleGroup as KitToggleGroup,
  makeRadioGroup as KitmakeRadioGroup,
  makeToggleGroup as KitmakeToggleGroup,
} from "@r_masseater/dorvelin";

import { kitComponent, kitElement } from "#/kit-slots/index.ts";

/** @stability experimental */
export const Checkbox = kitComponent("checkbox", KitCheckbox);

/** @stability experimental */
export const CheckboxGroup = kitComponent("checkbox-group", KitCheckboxGroup);

/** @stability experimental */
export const RadioGroup = kitComponent("radio-group", KitRadioGroup);

/** @stability experimental */
export const SegmentedControl = kitComponent("segmented-control", DorvelinSegmentedControl);

/** @stability experimental */
export const Switch = kitComponent("switch", KitSwitch);

/** @stability experimental */
export const Toggle = kitElement("toggle", KitToggle);

/** @stability experimental */
export const ToggleGroup = kitComponent("toggle-group", KitToggleGroup);

/** @stability experimental */
export const makeRadioGroup: typeof KitmakeRadioGroup = (options) =>
  kitComponent("radio-group", KitmakeRadioGroup(options));

/** @stability experimental */
export const makeToggleGroup: typeof KitmakeToggleGroup = (options) =>
  kitComponent("toggle-group", KitmakeToggleGroup(options));
