import {
  LoadMore as DorvelinLoadMore,
  Pagination as DorvelinPagination,
  ScrollArea as KitScrollArea,
  SortableGroup as KitSortableGroup,
  SortableList as KitSortableList,
  Tree as DorvelinTree,
  VirtualGrid as KitVirtualGrid,
  VirtualList as KitVirtualList,
  Waterfall as DorvelinWaterfall,
} from "@r_masseater/dorvelin";

import { kitComponent } from "#/kit-slots/index.ts";

/** @stability experimental */
export const LoadMore = kitComponent("load-more", DorvelinLoadMore);

/** @stability experimental */
export const Pagination: typeof DorvelinPagination = kitComponent("pagination", DorvelinPagination);

/** @stability experimental */
export const ScrollArea: typeof KitScrollArea = kitComponent("scroll-area", KitScrollArea);

/** @stability experimental */
export const SortableGroup = kitComponent("sortable-group", KitSortableGroup);

/** @stability experimental */
export const SortableList = kitComponent("sortable-list", KitSortableList);

/** @stability experimental */
export const Tree: typeof DorvelinTree = kitComponent("tree", DorvelinTree);

/** @stability experimental */
export const VirtualGrid = kitComponent("virtual-grid", KitVirtualGrid);

/** @stability experimental */
export const VirtualList = kitComponent("virtual-list", KitVirtualList);

/** @stability experimental */
export const Waterfall: typeof DorvelinWaterfall = kitComponent("waterfall", DorvelinWaterfall);
