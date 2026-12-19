import { v } from "convex/values";
import { ITEM_PRIORITIES, ITEM_STATUSES } from "../lib/item-properties";

export const itemStatusValidator = v.union(
  ...ITEM_STATUSES.map((status) => v.literal(status)),
);

export const itemPriorityValidator = v.union(
  ...ITEM_PRIORITIES.map((priority) => v.literal(priority)),
);
