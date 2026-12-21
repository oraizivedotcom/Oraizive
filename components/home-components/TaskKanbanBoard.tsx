"use client";

import {
  DragDropContext,
  Draggable,
  Droppable,
  type DragStart,
  type DragUpdate,
  type DropResult,
} from "@hello-pangea/dnd";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { type ItemPriority, type ItemStatus } from "@/lib/item-properties";
import { cn } from "@/lib/utils";

type TaskItems = FunctionReturnType<typeof api.home.getTaskItems>["items"];
type TaskItem = TaskItems[number];
type BoardView = "status" | "priority";
const TASK_BOARD_ORDER_STORAGE_KEY = "oraizive_task_board_column_order";
const TASK_BOARD_VIEW_STORAGE_KEY = "oraizive_task_board_view";

function orderColumnItems<T extends { _id: string; kind: string }>(
  items: T[],
  order: string[],
) {
  const itemsById = new Map(
    items.map((item) => [`${item.kind}:${item._id}`, item]),
  );
  const orderedItems = order
    .map((id) => itemsById.get(id))
    .filter((item): item is T => item !== undefined);
  const orderedIds = new Set(
    orderedItems.map((item) => `${item.kind}:${item._id}`),
  );

  return [
    ...orderedItems,
    ...items.filter((item) => !orderedIds.has(`${item.kind}:${item._id}`)),
  ];
}

const BOARD_STATUSES = [
  { value: "planned", label: "Planned", color: "bg-muted-foreground" },
  { value: "in_progress", label: "In progress", color: "bg-primary" },
  { value: "completed", label: "Completed", color: "bg-primary/70" },
  { value: "canceled", label: "Canceled", color: "bg-muted-foreground/50" },
] as const satisfies readonly {
  value: ItemStatus;
  label: string;
  color: string;
}[];

const BOARD_PRIORITIES = [
  { value: "urgent", label: "Urgent", color: "bg-destructive" },
  { value: "high", label: "High", color: "bg-primary" },
  { value: "medium", label: "Medium", color: "bg-primary/70" },
  { value: "low", label: "Low", color: "bg-muted-foreground" },
] as const satisfies readonly {
  value: ItemPriority;
  label: string;
  color: string;
}[];

export default function TaskKanbanBoard({
  items,
  loading,
  renderItem,
}: {
  items?: TaskItems;
  loading: boolean;
  renderItem: (item: TaskItem) => ReactNode;
}) {
  const [boardView, setBoardView] = useState<BoardView>("status");
  const { toast } = useToast();
  const justDraggedRef = useRef(false);
  const clearJustDraggedTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const [dropTarget, setDropTarget] = useState<{
    droppableId: string;
    index: number;
  } | null>(null);
  const [draggedHeight, setDraggedHeight] = useState<number | null>(null);
  const [columnOrders, setColumnOrders] = useState<Record<string, string[]>>(
    {},
  );
  const hasStatusItems = (items ?? []).some((item) =>
    BOARD_STATUSES.some((status) => status.value === item.status),
  );
  const hasPriorityItems = (items ?? []).some((item) =>
    BOARD_PRIORITIES.some((priority) => priority.value === item.priority),
  );
  const activeBoardView: BoardView =
    hasStatusItems && !hasPriorityItems
      ? "status"
      : hasPriorityItems && !hasStatusItems
        ? "priority"
        : boardView;

  useEffect(() => {
    try {
      const savedView = localStorage.getItem(TASK_BOARD_VIEW_STORAGE_KEY);
      if (savedView === "status" || savedView === "priority") {
        setBoardView(savedView);
      }
    } catch (error) {
      console.error("Failed to load task board view:", error);
    }
  }, []);

  useEffect(() => {
    try {
      const savedOrders = localStorage.getItem(TASK_BOARD_ORDER_STORAGE_KEY);
      if (!savedOrders) return;

      const parsed: unknown = JSON.parse(savedOrders);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return;
      }

      const validOrders: Record<string, string[]> = {};
      for (const [columnId, order] of Object.entries(parsed)) {
        if (
          Array.isArray(order) &&
          order.every((itemId): itemId is string => typeof itemId === "string")
        ) {
          validOrders[columnId] = order;
        }
      }
      setColumnOrders(validOrders);
    } catch {
      setColumnOrders({});
    }
  }, []);

  const selectBoardView = (view: BoardView) => {
    setBoardView(view);
    try {
      localStorage.setItem(TASK_BOARD_VIEW_STORAGE_KEY, view);
    } catch (error) {
      console.error("Failed to save task board view:", error);
    }
  };

  const updateNote = useMutation(api.documents.updateNote).withOptimisticUpdate(
    (local, args) => {
      const taskItems = local.getQuery(api.home.getTaskItems, {});
      if (!taskItems) return;
      local.setQuery(
        api.home.getTaskItems,
        {},
        {
          ...taskItems,
          items: taskItems.items.map((item) =>
            item._id === args._id
              ? {
                  ...item,
                  status: args.status ?? item.status,
                  priority: args.priority ?? item.priority,
                }
              : item,
          ),
        },
      );
    },
  );
  const updatePdf = useMutation(api.pdfs.updatePdf).withOptimisticUpdate(
    (local, args) => {
      const taskItems = local.getQuery(api.home.getTaskItems, {});
      if (!taskItems) return;
      local.setQuery(
        api.home.getTaskItems,
        {},
        {
          ...taskItems,
          items: taskItems.items.map((item) =>
            item._id === args._id
              ? {
                  ...item,
                  status: args.status ?? item.status,
                  priority: args.priority ?? item.priority,
                }
              : item,
          ),
        },
      );
    },
  );
  const updateWhiteboard = useMutation(
    api.whiteboards.updateWhiteboard,
  ).withOptimisticUpdate((local, args) => {
    const taskItems = local.getQuery(api.home.getTaskItems, {});
    if (!taskItems) return;
    local.setQuery(
      api.home.getTaskItems,
      {},
      {
        ...taskItems,
        items: taskItems.items.map((item) =>
          item._id === args._id
            ? {
                ...item,
                status: args.status ?? item.status,
                priority: args.priority ?? item.priority,
              }
            : item,
        ),
      },
    );
  });

  const persistMove = async (
    item: TaskItem,
    change: { status?: ItemStatus; priority?: ItemPriority },
  ) => {
    try {
      if (item.kind === "document") {
        await updateNote({ _id: item._id, ...change });
      } else if (item.kind === "pdf") {
        await updatePdf({ _id: item._id, ...change });
      } else {
        await updateWhiteboard({ _id: item._id, ...change });
      }
    } catch (error) {
      console.error("Failed to update task board item:", error);
      toast({
        variant: "destructive",
        title: "Couldn't move this item",
        description: "Please try again.",
      });
    }
  };

  const handleDragEnd = (result: DropResult) => {
    setDropTarget(null);
    setDraggedHeight(null);
    justDraggedRef.current = true;
    if (clearJustDraggedTimeoutRef.current) {
      clearTimeout(clearJustDraggedTimeoutRef.current);
    }
    clearJustDraggedTimeoutRef.current = setTimeout(() => {
      justDraggedRef.current = false;
      clearJustDraggedTimeoutRef.current = null;
    }, 300);

    if (!result.destination || !items) return;

    if (result.source.droppableId === result.destination.droppableId) {
      if (result.source.index === result.destination.index) return;

      const columnId = result.source.droppableId;
      const targetValue = columnId.split(":")[1];
      const currentItems = orderColumnItems(
        items.filter((item) =>
          activeBoardView === "status"
            ? item.status === targetValue
            : item.priority === targetValue,
        ),
        columnOrders[columnId] ?? [],
      );
      const nextItems = [...currentItems];
      const [movedItem] = nextItems.splice(result.source.index, 1);
      if (!movedItem) return;
      nextItems.splice(result.destination.index, 0, movedItem);

      const nextOrders = {
        ...columnOrders,
        [columnId]: nextItems.map((item) => `${item.kind}:${item._id}`),
      };
      setColumnOrders(nextOrders);
      try {
        localStorage.setItem(
          TASK_BOARD_ORDER_STORAGE_KEY,
          JSON.stringify(nextOrders),
        );
      } catch {
        // Keep the new order for this session if storage is unavailable.
      }
      return;
    }

    const item = items.find(
      (candidate) =>
        `${candidate.kind}:${candidate._id}` === result.draggableId,
    );
    if (!item) return;

    const targetValue = result.destination.droppableId.split(":")[1];
    if (activeBoardView === "status") {
      const target = BOARD_STATUSES.find(
        (status) => status.value === targetValue,
      );
      if (target && item.status !== target.value) {
        void persistMove(item, { status: target.value });
      }
      return;
    }

    const target = BOARD_PRIORITIES.find(
      (priority) => priority.value === targetValue,
    );
    if (target && item.priority !== target.value) {
      void persistMove(item, { priority: target.value });
    }
  };

  const handleDragStart = (start: DragStart) => {
    const card = cardRefs.current.get(start.draggableId);
    setDraggedHeight(card?.getBoundingClientRect().height ?? null);
  };

  const handleDragUpdate = (update: DragUpdate) => {
    setDropTarget(
      update.destination
        ? {
            droppableId: update.destination.droppableId,
            index: update.destination.index,
          }
        : null,
    );
  };

  if (!loading && !hasStatusItems && !hasPriorityItems) return null;

  return (
    <section className="mb-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-foreground">
            {loading || (hasStatusItems && hasPriorityItems)
              ? "You're Task board"
              : activeBoardView === "priority"
                ? "You're Priority board"
                : "You're Status board"}
          </h2>
        </div>
        {!loading && hasStatusItems && hasPriorityItems && (
          <div
            className="inline-flex items-center gap-1 rounded-xl p-0.5 border border-border bg-muted"
            role="group"
            aria-label="Group task board by"
          >
            <Button
              type="button"
              size="sm"
              variant={activeBoardView === "status" ? "default" : "ghost"}
              aria-pressed={activeBoardView === "status"}
              onClick={() => selectBoardView("status")}
            >
              Status
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeBoardView === "priority" ? "default" : "ghost"}
              aria-pressed={activeBoardView === "priority"}
              onClick={() => selectBoardView("priority")}
            >
              Priority
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {BOARD_STATUSES.map((status) => (
            <div
              key={status.value}
              className="min-h-40 space-y-2 rounded-lg bg-muted/10"
            >
              <Skeleton className="mb-4 h-5 w-24" />
              <Skeleton className="h-20 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <DragDropContext
          onDragStart={handleDragStart}
          onDragUpdate={handleDragUpdate}
          onDragEnd={handleDragEnd}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {(activeBoardView === "status"
              ? BOARD_STATUSES
              : BOARD_PRIORITIES
            ).map(
              (column) => {
                const columnItems = (items ?? []).filter((item) =>
                  activeBoardView === "status"
                    ? item.status === column.value
                    : item.priority === column.value,
                );
                const droppableId = `${activeBoardView}:${column.value}`;
                const orderedItems = orderColumnItems(
                  columnItems,
                  columnOrders[droppableId] ?? [],
                );
                const dropTargetIndex =
                  dropTarget?.droppableId === droppableId
                    ? Math.min(dropTarget.index, orderedItems.length)
                    : null;
                const showDropPlaceholder = dropTargetIndex !== null;

                return (
                  <div key={column.value} className="min-w-0">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <span
                          aria-hidden
                          className={cn("h-2 w-2 rounded-full", column.color)}
                        />
                        {column.label}
                        <span className="text-xs text-muted-foreground">
                          {columnItems.length}
                        </span>
                      </h3>
                    </div>
                    <Droppable droppableId={droppableId}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.droppableProps}
                          className={cn(
                            "min-h-40 space-y-2 rounded-lg transition-colors",
                            snapshot.isDraggingOver
                              ? "bg-accent/40"
                              : "bg-muted/10",
                          )}
                        >
                          {orderedItems.map((item, index) => (
                            <Fragment key={`${item.kind}:${item._id}`}>
                              {dropTargetIndex === index && (
                                <div
                                  aria-hidden
                                  className="app-radius-md w-full shrink-0 border border-dashed border-muted-foreground/50 bg-muted"
                                  style={{ height: draggedHeight ?? 96 }}
                                />
                              )}
                              <Draggable
                                draggableId={`${item.kind}:${item._id}`}
                                index={index}
                              >
                                {(draggable, dragSnapshot) => (
                                  <div
                                    ref={(element) => {
                                      draggable.innerRef(element);
                                      if (element) {
                                        cardRefs.current.set(
                                          `${item.kind}:${item._id}`,
                                          element,
                                        );
                                      } else {
                                        cardRefs.current.delete(
                                          `${item.kind}:${item._id}`,
                                        );
                                      }
                                    }}
                                    {...draggable.draggableProps}
                                    {...draggable.dragHandleProps}
                                    aria-label={`Drag ${item.title || "item"}`}
                                    onClickCapture={(event) => {
                                      if (justDraggedRef.current) {
                                        event.preventDefault();
                                        event.stopPropagation();
                                      }
                                    }}
                                    className={cn(
                                      "rounded-lg transition-shadow cursor-grab active:cursor-grabbing",
                                      dragSnapshot.isDragging &&
                                        "z-10 shadow-lg ring-1 ring-primary/40",
                                    )}
                                  >
                                    {renderItem(item)}
                                  </div>
                                )}
                              </Draggable>
                            </Fragment>
                          ))}
                          {dropTargetIndex === orderedItems.length && (
                            <div
                              aria-hidden
                              className="app-radius-md w-full shrink-0 border border-dashed border-muted-foreground/50 bg-muted"
                              style={{ height: draggedHeight ?? 96 }}
                            />
                          )}
                          {provided.placeholder}
                          {columnItems.length === 0 && !showDropPlaceholder && (
                            <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                              Drop items here
                            </p>
                          )}
                        </div>
                      )}
                    </Droppable>
                  </div>
                );
              },
            )}
          </div>
        </DragDropContext>
      )}
    </section>
  );
}
