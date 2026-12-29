import { plain } from "@r_masseater/plover";
import { Act, MainRegion } from "@r_masseater/plover/ui";
import { Schema } from "effect";

import { climb, drop } from "./stage.act.ts";

/** @stability experimental */
export const StagePage = plain("StagePage", Schema.Struct({}), (html) =>
  MainRegion(html).children(Act(html.section, drop), Act(html.section, climb)),
);
