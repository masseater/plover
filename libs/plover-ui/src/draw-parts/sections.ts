import {
  Accordion as KitAccordion,
  AccordionItem as DorvelinAccordionItem,
  Carousel as DorvelinCarousel,
  Collapsible as KitCollapsible,
  Resizable as DorvelinResizable,
  Stepper as DorvelinStepper,
  Tabs as KitTabs,
  makeTabs as KitmakeTabs,
} from "@r_masseater/dorvelin";

import { kitComponent } from "#/kit-slots/index.ts";

/** @stability experimental */
export const Accordion = kitComponent("accordion", KitAccordion);

/** @stability experimental */
export const AccordionItem = kitComponent("accordion", DorvelinAccordionItem);

/** @stability experimental */
export const Carousel = kitComponent("carousel", DorvelinCarousel);

/** @stability experimental */
export const Collapsible = kitComponent("collapsible", KitCollapsible);

/** @stability experimental */
export const Resizable = kitComponent("resizable", DorvelinResizable);

/** @stability experimental */
export const Stepper: typeof DorvelinStepper = kitComponent("stepper", DorvelinStepper);

/** @stability experimental */
export const Tabs = kitComponent("tabs", KitTabs);

/** @stability experimental */
export const makeTabs: typeof KitmakeTabs = (options) => kitComponent("tabs", KitmakeTabs(options));
