import {
  Form as KitForm,
  Input as KitInput,
  OTPField as KitOTPField,
  PasswordInput as DorvelinPasswordInput,
  TextInput as DorvelinTextInput,
  TokenInput as DorvelinTokenInput,
} from "@r_masseater/dorvelin";
import { Field as KitField, Fieldset as KitFieldset } from "effect/ui/kit";

import { kitComponent, kitElement } from "#/kit-slots/index.ts";

/** @internal */
export const FieldFrame = kitComponent("field", KitField);

/** @stability experimental */
export const Fieldset = kitComponent("fieldset", KitFieldset);

/** @internal */
export const Form = kitComponent("form", KitForm);

/** @internal */
export const InputPart = kitElement("input", KitInput);

/** @stability experimental */
export const OTPField = kitComponent("otp-field", KitOTPField);

/** @stability experimental */
export const PasswordInput = kitComponent("password-input", DorvelinPasswordInput);

/** @stability experimental */
export const TextInput = kitComponent("text-input", DorvelinTextInput);

/** @stability experimental */
export const TokenInput = kitComponent("token-input", DorvelinTokenInput);
