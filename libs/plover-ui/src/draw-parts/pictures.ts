import {
  ColorPicker as DorvelinColorPicker,
  FileDrop as KitFileDrop,
  ImageCropper as DorvelinImageCropper,
  Timeline as DorvelinEventTimeline,
} from "@r_masseater/dorvelin";
import { Avatar as KitAvatar, Separator as KitSeparator } from "effect/ui/kit";

import { kitComponent, kitElement } from "#/kit-slots/index.ts";

/** @stability experimental */
export const Avatar = kitComponent("avatar", KitAvatar);

/** @stability experimental */
export const ColorPicker = kitComponent("color-picker", DorvelinColorPicker);

/** @stability experimental */
export const EventTimeline = kitComponent("event-timeline", DorvelinEventTimeline);

/** @stability experimental */
export const FileDrop = kitComponent("file-drop", KitFileDrop);

/** @stability experimental */
export const ImageCropper = kitComponent("image-cropper", DorvelinImageCropper);

/** @stability experimental */
export const Separator = kitElement("separator", KitSeparator);
