import {
  Accordion as KitAccordion,
  AlertDialog as KitAlertDialog,
  Autocomplete as KitAutocomplete,
  Button as KitButton,
  Calendar as KitCalendar,
  Checkbox as KitCheckbox,
  CheckboxGroup as KitCheckboxGroup,
  Collapsible as KitCollapsible,
  Combobox as KitCombobox,
  ContextMenu as KitContextMenu,
  DateField as KitDateField,
  DatePicker as KitDatePicker,
  Dialog as KitDialog,
  Drawer as KitDrawer,
  FileDrop as KitFileDrop,
  Form as KitForm,
  Input as KitInput,
  Menu as KitMenu,
  Meter as KitMeter,
  NavigationLinks as KitNavigationLinks,
  NavigationMenu as KitNavigationMenu,
  NumberField as KitNumberField,
  OTPField as KitOTPField,
  Popover as KitPopover,
  PreviewCard as KitPreviewCard,
  Progress as KitProgress,
  RadioGroup as KitRadioGroup,
  RangeCalendar as KitRangeCalendar,
  ScrollArea as KitScrollArea,
  Select as KitSelect,
  Slider as KitSlider,
  SortableGroup as KitSortableGroup,
  SortableList as KitSortableList,
  Switch as KitSwitch,
  Tabs as KitTabs,
  TimeField as KitTimeField,
  ToastProvider as KitToastProvider,
  Toggle as KitToggle,
  ToggleGroup as KitToggleGroup,
  Toolbar as KitToolbar,
  Tooltip as KitTooltip,
  VirtualGrid as KitVirtualGrid,
  VirtualList as KitVirtualList,
  makeCombobox as KitmakeCombobox,
  makeRadioGroup as KitmakeRadioGroup,
  makeSelect as KitmakeSelect,
  makeTabs as KitmakeTabs,
  makeToggleGroup as KitmakeToggleGroup,
} from "@r_masseater/dorvelin";
import type { RegisteredTone } from "@r_masseater/plover-model/app-definition";
import {
  Avatar as KitAvatar,
  DirectionProvider as KitDirectionProvider,
  Field as KitField,
  Fieldset as KitFieldset,
  Menubar as KitMenubar,
  Separator as KitSeparator,
  ToasterRelay as KitToasterRelay,
} from "effect/ui/kit";
import type { ButtonElement as KitButtonElement } from "effect/ui/kit";

import { kitComponent, kitElement } from "#/kit-slots/index.ts";

import { flagged } from "./attributed.ts";
import type { ButtonSize, ButtonVariant } from "./text.ts";

/** @stability experimental */
export const Accordion = kitComponent("accordion", KitAccordion);

/** @stability experimental */
export const AlertDialog = kitComponent("alert-dialog", KitAlertDialog);

/** @stability experimental */
export const Autocomplete = kitComponent("autocomplete", KitAutocomplete);

/** @stability experimental */
export const Avatar = kitComponent("avatar", KitAvatar);

type KitButtonProps = NonNullable<Parameters<typeof KitButton>[1]>["props"];

/** @stability experimental */
export const Button = <Msg>(
  html: { readonly button: KitButtonElement<Msg> },
  options: Readonly<{
    props?: KitButtonProps;
    onPress?: NoInfer<Msg> | undefined;
    variant?: ButtonVariant | undefined;
    size?: ButtonSize | undefined;
    tone?: RegisteredTone | undefined;
    wide?: boolean | undefined;
  }> = {},
): KitButtonElement<Msg> =>
  KitButton(html, { props: options.props, onPress: options.onPress }).attrs({
    "data-slot": "button",
    "data-variant": options.variant,
    "data-size": options.size,
    "data-tone": options.tone,
    "data-wide": flagged(options.wide),
  });

/** @stability experimental */
export const Calendar = kitComponent("calendar", KitCalendar);

/** @stability experimental */
export const Checkbox = kitComponent("checkbox", KitCheckbox);

/** @stability experimental */
export const CheckboxGroup = kitComponent("checkbox-group", KitCheckboxGroup);

/** @stability experimental */
export const Collapsible = kitComponent("collapsible", KitCollapsible);

/** @stability experimental */
export const Combobox = kitComponent("combobox", KitCombobox);

/** @stability experimental */
export const ContextMenu = kitComponent("context-menu", KitContextMenu);

/** @stability experimental */
export const DateField = kitComponent("date-field", KitDateField);

/** @stability experimental */
export const DatePicker = kitComponent("date-picker", KitDatePicker);

/** @stability experimental */
export const Dialog = kitComponent("dialog", KitDialog);

/** @stability experimental */
export const DirectionProvider = kitComponent("direction-provider", KitDirectionProvider);

/** @stability experimental */
export const Drawer = kitComponent("drawer", KitDrawer);

/** @internal */
export const FieldFrame = kitComponent("field", KitField);

/** @stability experimental */
export const Fieldset = kitComponent("fieldset", KitFieldset);

/** @stability experimental */
export const FileDrop = kitComponent("file-drop", KitFileDrop);

/** @internal */
export const Form = kitComponent("form", KitForm);

/** @internal */
export const InputPart = kitElement("input", KitInput);

/** @stability experimental */
export const Menu = kitComponent("menu", KitMenu);

/** @stability experimental */
export const Menubar = kitComponent("menubar", KitMenubar);

/** @stability experimental */
export const Meter = kitComponent("meter", KitMeter);

/** @stability experimental */
export const NavigationLinks = kitComponent("navigation-links", KitNavigationLinks);

/** @stability experimental */
export const NavigationMenu = kitComponent("navigation-menu", KitNavigationMenu);

/** @stability experimental */
export const NumberField = kitComponent("number-field", KitNumberField);

/** @stability experimental */
export const OTPField = kitComponent("otp-field", KitOTPField);

/** @stability experimental */
export const Popover = kitComponent("popover", KitPopover);

/** @stability experimental */
export const PreviewCard = kitComponent("preview-card", KitPreviewCard);

/** @stability experimental */
export const Progress = kitComponent("progress", KitProgress);

/** @stability experimental */
export const RadioGroup = kitComponent("radio-group", KitRadioGroup);

/** @stability experimental */
export const RangeCalendar = kitComponent("range-calendar", KitRangeCalendar);

/** @stability experimental */
export const ScrollArea = kitComponent("scroll-area", KitScrollArea);

/** @stability experimental */
export const Select = kitComponent("select", KitSelect);

/** @stability experimental */
export const Separator = kitElement("separator", KitSeparator);

/** @stability experimental */
export const Slider = kitComponent("slider", KitSlider);

/** @stability experimental */
export const SortableGroup = kitComponent("sortable-group", KitSortableGroup);

/** @stability experimental */
export const SortableList = kitComponent("sortable-list", KitSortableList);

/** @stability experimental */
export const Switch = kitComponent("switch", KitSwitch);

/** @stability experimental */
export const Tabs = kitComponent("tabs", KitTabs);

/** @stability experimental */
export const TimeField = kitComponent("time-field", KitTimeField);

/** @stability experimental */
export const ToastProvider = kitComponent("toast-provider", KitToastProvider);

/** @stability experimental */
export const ToasterRelay = kitComponent("toaster-relay", KitToasterRelay);

/** @stability experimental */
export const Toggle = kitElement("toggle", KitToggle);

/** @stability experimental */
export const ToggleGroup = kitComponent("toggle-group", KitToggleGroup);

/** @stability experimental */
export const Toolbar = kitComponent("toolbar", KitToolbar);

/** @stability experimental */
export const Tooltip = kitComponent("tooltip", KitTooltip);

/** @stability experimental */
export const VirtualGrid = kitComponent("virtual-grid", KitVirtualGrid);

/** @stability experimental */
export const VirtualList = kitComponent("virtual-list", KitVirtualList);

/** @stability experimental */
export const makeCombobox: typeof KitmakeCombobox = (options) =>
  kitComponent("combobox", KitmakeCombobox(options));

/** @stability experimental */
export const makeRadioGroup: typeof KitmakeRadioGroup = (options) =>
  kitComponent("radio-group", KitmakeRadioGroup(options));

/** @stability experimental */
export const makeSelect: typeof KitmakeSelect = (options) =>
  kitComponent("select", KitmakeSelect(options));

/** @stability experimental */
export const makeTabs: typeof KitmakeTabs = (options) => kitComponent("tabs", KitmakeTabs(options));

/** @stability experimental */
export const makeToggleGroup: typeof KitmakeToggleGroup = (options) =>
  kitComponent("toggle-group", KitmakeToggleGroup(options));

/** @stability experimental */
export { makeAutocompleteFilter, makeComboboxFilter } from "effect/ui/kit";
