import {
  Calendar as KitCalendar,
  DateField as KitDateField,
  DatePicker as KitDatePicker,
  DateRangePicker as DorvelinDateRangePicker,
  DateTimeField as DorvelinDateTimeField,
  RangeCalendar as KitRangeCalendar,
  TimeField as KitTimeField,
} from "@r_masseater/dorvelin";

import { kitComponent } from "#/kit-slots/index.ts";

/** @stability experimental */
export const Calendar = kitComponent("calendar", KitCalendar);

/** @stability experimental */
export const DateField = kitComponent("date-field", KitDateField);

/** @stability experimental */
export const DatePicker = kitComponent("date-picker", KitDatePicker);

/** @stability experimental */
export const DateRangePicker = kitComponent("date-range-picker", DorvelinDateRangePicker);

/** @stability experimental */
export const DateTimeField = kitComponent("date-time-field", DorvelinDateTimeField);

/** @stability experimental */
export const RangeCalendar = kitComponent("range-calendar", KitRangeCalendar);

/** @stability experimental */
export const TimeField = kitComponent("time-field", KitTimeField);
