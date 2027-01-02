/** @internal */
export const chosen = (shown: boolean): { readonly "aria-selected"?: "true" } => {
  if (shown) {
    return { "aria-selected": "true" };
  }
  return {};
};
