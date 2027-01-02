import {
  Meter as KitMeter,
  NumberField as KitNumberField,
  Progress as KitProgress,
  Rating as DorvelinRating,
  Slider as KitSlider,
} from "@r_masseater/dorvelin";

import { kitComponent } from "#/kit-slots/index.ts";

/** @stability experimental */
export const Meter = kitComponent("meter", KitMeter);

/** @stability experimental */
export const NumberField = kitComponent("number-field", KitNumberField);

/** @stability experimental */
export const Progress = kitComponent("progress", KitProgress);

/** @stability experimental */
export const Rating = kitComponent("rating", DorvelinRating);

/** @stability experimental */
export const Slider: typeof KitSlider = kitComponent("slider", KitSlider);
