export const ITEM_STATUSES = [
  "backlog",
  "planned",
  "in_progress",
  "completed",
  "canceled",
] as const;

export const ITEM_PRIORITIES = [
  "no_priority",
  "urgent",
  "high",
  "medium",
  "low",
] as const;

export type ItemStatus = (typeof ITEM_STATUSES)[number];
export type ItemPriority = (typeof ITEM_PRIORITIES)[number];
