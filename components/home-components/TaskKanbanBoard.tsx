"use client";

import {
  DragDropContext,
  Draggable,
  Droppable,
  type DropResult,
} from "@hello-pangea/dnd";
import { GripVertical } from "lucide-react";
import { useState, type ReactNode } from "react";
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
  const updateNote = useMutation(api.documents.updateNote);
  const updatePdf = useMutation(api.pdfs.updatePdf);
  const updateWhiteboard = useMutation(api.whiteboards.updateWhiteboard);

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
    if (!result.destination || !items) return;

    const item = items.find(
      (candidate) =>
        `${candidate.kind}:${candidate._id}` === result.draggableId,
    );
    if (!item) return;

    const targetValue = result.destination.droppableId.split(":")[1];
    if (boardView === "status") {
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

  return (
    <section className="mb-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-foreground">Task board</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Drag an item to update its {boardView}.
          </p>
        </div>
        <div
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-1"
          role="group"
          aria-label="Group task board by"
        >
          <Button
            type="button"
            size="sm"
            variant={boardView === "status" ? "secondary" : "ghost"}
            aria-pressed={boardView === "status"}
            onClick={() => setBoardView("status")}
          >
            Status
          </Button>
          <Button
            type="button"
            size="sm"
            variant={boardView === "priority" ? "secondary" : "ghost"}
            aria-pressed={boardView === "priority"}
            onClick={() => setBoardView("priority")}
          >
            Priority
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {BOARD_STATUSES.map((status) => (
            <div
              key={status.value}
              className="min-h-40 rounded-lg border border-border bg-muted/10 p-3"
            >
              <Skeleton className="mb-4 h-5 w-24" />
              <Skeleton className="h-20 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {(boardView === "status" ? BOARD_STATUSES : BOARD_PRIORITIES).map(
              (column) => {
                const columnItems = (items ?? []).filter((item) =>
                  boardView === "status"
                    ? item.status === column.value
                    : item.priority === column.value,
                );

                return (
                  <div key={column.value} className="min-w-0">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <span
                          aria-hidden
                          className={cn("h-2 w-2 rounded-full", column.color)}
                        />
                        {column.label}
                      </h3>
                      <span className="text-xs text-muted-foreground">
                        {columnItems.length}
                      </span>
                    </div>
                    <Droppable droppableId={`${boardView}:${column.value}`}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.droppableProps}
                          className={cn(
                            "min-h-40 space-y-2 rounded-lg border border-border p-2 transition-colors",
                            snapshot.isDraggingOver
                              ? "bg-accent/40"
                              : "bg-muted/10",
                          )}
                        >
                          {columnItems.map((item, index) => (
                            <Draggable
                              key={`${item.kind}:${item._id}`}
                              draggableId={`${item.kind}:${item._id}`}
                              index={index}
                            >
                              {(draggable, dragSnapshot) => (
                                <div
                                  ref={draggable.innerRef}
                                  {...draggable.draggableProps}
                                  className={cn(
                                    "flex items-start gap-1 rounded-lg transition-shadow",
                                    dragSnapshot.isDragging &&
                                      "z-10 shadow-lg ring-1 ring-primary/40",
                                  )}
                                >
                                  <span
                                    {...draggable.dragHandleProps}
                                    aria-label={`Drag ${item.title || "item"}`}
                                    className="mt-3 shrink-0 cursor-grab rounded p-1 text-muted-foreground hover:bg-accent active:cursor-grabbing"
                                  >
                                    <GripVertical className="h-4 w-4" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    {renderItem(item)}
                                  </div>
                                </div>
                              )}
                            </Draggable>
                          ))}
                          {provided.placeholder}
                          {columnItems.length === 0 && (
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
          {items?.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Items appear here once they have both a priority and a status.
            </p>
          )}
        </DragDropContext>
      )}
    </section>
  );
}
