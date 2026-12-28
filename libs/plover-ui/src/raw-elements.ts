/**
 * @hime5 plover.raw-elements.replaced-tags
 * @internal
 */
export const REPLACED_TAGS = [
  ["a", "Link or ButtonLink"],
  ["button", "Button"],
  ["input", "Input or NumberField"],
  ["select", "NativeSelect or Select"],
  ["option", "SelectOption"],
  ["textarea", "TextArea"],
  ["form", "CommandForm, FilterForm or SearchForm"],
  ["label", "Field"],
  ["fieldset", "Fieldset"],
  ["legend", "Fieldset"],
  ["dialog", "Dialog or AlertDialog"],
  ["details", "Disclosure, Collapsible or Accordion"],
  ["summary", "DisclosureSummary, Collapsible or Accordion"],
  ["table", "Table"],
  ["thead", "TableHeader"],
  ["tbody", "TableBody"],
  ["tfoot", "TableBody"],
  ["tr", "TableRow"],
  ["th", "TableHead or TableRowHead"],
  ["td", "TableCell"],
  ["caption", "TableCaption"],
  ["progress", "Progress"],
  ["meter", "Meter"],
  ["img", "Image"],
  ["h1", "Heading"],
  ["h2", "Heading"],
  ["h3", "Heading"],
  ["h4", "Heading"],
  ["h5", "Heading"],
  ["h6", "Heading"],
  ["main", "Main"],
] as const;

/** @internal */
export type ReplacedTag = (typeof REPLACED_TAGS)[number] extends readonly [infer Tag, string]
  ? Tag
  : never;
