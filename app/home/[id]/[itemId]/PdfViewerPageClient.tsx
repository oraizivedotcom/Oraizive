"use client";

import {
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  AnnotationHighlightLayer,
  AnnotationsStoreProvider,
  calculateHighlightRects,
  CanvasLayer,
  HighlightLayer,
  Page,
  Pages,
  Root,
  Search as LectorSearch,
  TextLayer,
  Thumbnail,
  useAnnotations,
  usePdf,
  usePdfJump,
  usePdfSelection,
  useSearch,
  type Annotation,
  type PDFSelectionResult,
} from "@anaralabs/lector";
import { GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import "pdfjs-dist/web/pdf_viewer.css";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  FileText,
  GripVertical,
  Highlighter,
  MessageSquare,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useMutation } from "convex/react";
import { useQuery } from "@/cache/useQuery";
import { api } from "@/convex/_generated/api";
import { recordLastVisitedLocation } from "@/lib/last-visited";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useHoverTooltip } from "@/hooks/useHoverTooltip";
import ItemSettingsMenu from "@/components/home-components/ItemSettingsMenu";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { useDebouncedCallback } from "use-debounce";
import { useToast } from "@/hooks/use-toast";
import z from "zod";
import { generateSlug } from "@/lib/generateSlug";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.mjs",
  import.meta.url,
).toString();
const pdfTitleSchema = z
  .string()
  .min(1, "Title cannot be empty")
  .max(60, "Title must be 60 characters or less");

type LectorSearchResult = {
  pageNumber: number;
  text: string;
  score: number;
  matchIndex: number;
  isExactMatch: boolean;
  searchText?: string;
};

const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const PDF_PAGE_GAP = 20;
type PanelMode = "search" | "thumbnails" | "annotations" | null;

function isFiniteRectValue(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function sanitizeHighlightRects<
  T extends { width: number; height: number; top: number; left: number },
>(rects: T[]): T[] {
  return rects.filter(
    (rect) =>
      isFiniteRectValue(rect.width) &&
      isFiniteRectValue(rect.height) &&
      isFiniteRectValue(rect.top) &&
      isFiniteRectValue(rect.left) &&
      rect.width > 0 &&
      rect.height > 0,
  );
}

function SearchPanel({
  query,
  setQuery,
  onClose,
  panelMode,
}: {
  query: string;
  setQuery: (value: string) => void;
  onClose: () => void;
  panelMode: PanelMode;
}) {
  const { searchResults, search } = useSearch();
  const { jumpToHighlightRects } = usePdfJump();
  const getPdfPageProxy = usePdf((state) => state.getPdfPageProxy);
  const setHighlight = usePdf((state) => state.setHighlight);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const inputref = useRef<HTMLInputElement>(null);

  const allResults = useMemo(
    () => [...searchResults.exactMatches, ...searchResults.fuzzyMatches],
    [searchResults.exactMatches, searchResults.fuzzyMatches],
  );

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const trimmed = query.trim();

      if (!trimmed) {
        setActiveKey(null);
        setHighlight([]);
        search("");
        return;
      }

      const nextResults = search(trimmed, {
        limit: 30,
        textSize: 90,
      });

      const rectGroups = await Promise.all(
        [...nextResults.exactMatches, ...nextResults.fuzzyMatches].map(
          async (result) => {
            const proxy = getPdfPageProxy(result.pageNumber);
            const rects = sanitizeHighlightRects(
              await calculateHighlightRects(proxy, result),
            );
            return rects.map((rect) => ({
              ...rect,
              style: () => ({
                background:
                  activeKey ===
                  `${result.pageNumber}-${result.matchIndex}-${result.searchText}`
                    ? "rgba(245, 158, 11, 0.68)"
                    : "rgba(250, 204, 21, 0.42)",
                boxShadow:
                  activeKey ===
                  `${result.pageNumber}-${result.matchIndex}-${result.searchText}`
                    ? "0 0 0 2px rgba(245, 158, 11, 0.95) inset"
                    : "0 0 0 1px rgba(250, 204, 21, 0.6) inset",
                borderRadius: "3px",
              }),
            }));
          },
        ),
      );

      if (cancelled) return;

      const flatRects = rectGroups.flat();
      setHighlight(flatRects);

      const firstResult =
        nextResults.exactMatches[0] ?? nextResults.fuzzyMatches[0];

      if (firstResult) {
        const firstKey = `${firstResult.pageNumber}-${firstResult.matchIndex}-${firstResult.searchText}`;
        const nextActiveKey = activeKey ?? firstKey;
        setActiveKey(nextActiveKey);

        if (!activeKey) {
          const firstRects = sanitizeHighlightRects(
            await calculateHighlightRects(
              getPdfPageProxy(firstResult.pageNumber),
              firstResult,
            ),
          );
          if (!cancelled) {
            jumpToHighlightRects(firstRects, "pixels", "center", -40);
          }
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [
    activeKey,
    getPdfPageProxy,
    jumpToHighlightRects,
    query,
    search,
    setHighlight,
  ]);
  useEffect(() => {
    if (panelMode === "search") {
      inputref.current?.focus();
      inputref.current?.select();
    }
  }, [panelMode]);

  const handleResultClick = async (result: LectorSearchResult) => {
    const rects = sanitizeHighlightRects(
      await calculateHighlightRects(getPdfPageProxy(result.pageNumber), result),
    );
    const nextKey = `${result.pageNumber}-${result.matchIndex}-${result.searchText}`;
    setActiveKey(nextKey);
    jumpToHighlightRects(rects, "pixels", "center", -40);
  };

  return (
    <aside className="flex h-full w-[290px] shrink-0 flex-col border-r border-border bg-card/95 backdrop-blur-sm">
      <div className="border-b border-border p-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputref}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search PDF..."
            className="h-8 border-border bg-background pl-10"
          />
        </div>
      </div>

      <div className="scrollbar-gutter-stable flex-1 overflow-y-auto p-2 transition-all scroll-smooth [&::-webkit-scrollbar]:w-[0.4rem] [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent">
        {!query.trim() ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <FileSearch className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Search inside this PDF and jump straight to highlighted matches.
            </p>
          </div>
        ) : allResults.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <Search className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              No matches found for "{query}".
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {allResults.map((result) => {
              const itemKey = `${result.pageNumber}-${result.matchIndex}-${result.searchText}`;

              return (
                <button
                  key={itemKey}
                  type="button"
                  onClick={() => void handleResultClick(result)}
                  className={cn(
                    "w-full app-radius-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-muted",
                    activeKey === itemKey && "border-muted-foreground bg-muted",
                  )}
                >
                  <p className="line-clamp-3 text-sm font-medium text-foreground">
                    {result.text}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Page {result.pageNumber}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}

function AnnotationsPanel({
  annotations,
  onDelete,
  onSelect,
}: {
  annotations: Doc<"pdfAnnotations">[];
  onDelete: (annotationId: Id<"pdfAnnotations">) => void;
  onSelect: (annotation: Doc<"pdfAnnotations">) => void;
}) {
  return (
    <aside className="flex h-full w-[310px] shrink-0 flex-col border-r border-border bg-card/95 backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-border p-3">
        <div>
          <p className="text-sm font-medium text-foreground">
            Highlights & comments
          </p>
          <p className="text-xs text-muted-foreground">
            {annotations.length} saved
          </p>
        </div>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-2">
        {annotations.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            Select text in the PDF to add a highlight or comment.
          </p>
        ) : (
          annotations.map((annotation) => (
            <div
              key={annotation._id}
              className="app-radius-lg border border-border bg-background p-3"
            >
              <button
                type="button"
                onClick={() => onSelect(annotation)}
                className="w-full text-left"
              >
                <p className="line-clamp-3 text-sm text-foreground">
                  "{annotation.text}"
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Page {annotation.pageNumber}
                  {annotation.comment ? " · Comment" : " · Highlight"}
                </p>
                {annotation.comment && (
                  <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                    {annotation.comment}
                  </p>
                )}
              </button>
              <div className="mt-2 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2 text-muted-foreground hover:text-destructive"
                  onClick={() => onDelete(annotation._id)}
                  aria-label="Delete annotation"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}

function SelectionActions({
  onHighlight,
  onComment,
}: {
  onHighlight: (selection: PDFSelectionResult) => void;
  onComment: (selection: PDFSelectionResult) => void;
}) {
  const { selection, getSelection } = usePdfSelection();
  const viewportRef = usePdf((state) => state.viewportRef);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const disabled = selection?.status !== "ready";

  useEffect(() => {
    let frame = 0;

    const updatePosition = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const selectedText = window.getSelection();
        const viewport = viewportRef.current;
        const anchor = selectedText?.anchorNode;
        const focus = selectedText?.focusNode;

        if (
          !selectedText ||
          selectedText.isCollapsed ||
          !anchor ||
          !focus ||
          !viewport?.contains(anchor) ||
          !viewport.contains(focus)
        ) {
          setPosition(null);
          return;
        }

        const range = selectedText.getRangeAt(0);
        const rects = Array.from(range.getClientRects());
        const rect = rects[rects.length - 1] ?? range.getBoundingClientRect();
        if (!rect.width && !rect.height) {
          setPosition(null);
          return;
        }

        const viewportRect = viewport.getBoundingClientRect();
        const margin = 8;
        const toolbarHeight =
          toolbarRef.current?.getBoundingClientRect().height ?? 48;
        setPosition({
          left: Math.max(
            viewportRect.left + margin,
            Math.min(
              rect.left + rect.width / 2,
              viewportRect.right - margin,
            ),
          ),
          top:
            rect.bottom + toolbarHeight + margin <=
            viewportRect.bottom - margin
              ? rect.bottom + 8
              : Math.max(
                  viewportRect.top + margin,
                  rect.top - toolbarHeight - margin,
                ),
        });
      });
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (
        !(event.target instanceof Node) ||
        !toolbarRef.current?.contains(event.target)
      ) {
        setPosition(null);
      }
    };

    document.addEventListener("selectionchange", updatePosition);
    document.addEventListener("pointerup", updatePosition);
    document.addEventListener("mouseup", updatePosition);
    document.addEventListener("keyup", updatePosition);
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    const resizeObserver = new ResizeObserver(updatePosition);
    if (viewportRef.current) resizeObserver.observe(viewportRef.current);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", updatePosition);
      document.removeEventListener("pointerup", updatePosition);
      document.removeEventListener("mouseup", updatePosition);
      document.removeEventListener("keyup", updatePosition);
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
      resizeObserver.disconnect();
    };
  }, [viewportRef]);

  useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    const viewport = viewportRef.current;
    if (!position || !toolbar || !viewport) return;

    const viewportRect = viewport.getBoundingClientRect();
    const toolbarRect = toolbar.getBoundingClientRect();
    const margin = 8;
    const minLeft = viewportRect.left + margin + toolbarRect.width / 2;
    const maxLeft = viewportRect.right - margin - toolbarRect.width / 2;
    const minTop = viewportRect.top + margin;
    const maxTop = viewportRect.bottom - margin - toolbarRect.height;
    const left =
      minLeft > maxLeft
        ? (viewportRect.left + viewportRect.right) / 2
        : Math.max(minLeft, Math.min(position.left, maxLeft));
    const top =
      minTop > maxTop
        ? (viewportRect.top + viewportRect.bottom - toolbarRect.height) / 2
        : Math.max(minTop, Math.min(position.top, maxTop));

    setPosition((current) =>
      current && (current.left !== left || current.top !== top)
        ? { left, top }
        : current,
    );
  }, [position, viewportRef]);

  const getCurrentSelection = () => {
    const result = getSelection();
    if (result && result.highlights.length > 0) return result;
    return null;
  };

  return (
    position &&
    typeof document !== "undefined" &&
    createPortal(
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="PDF text selection actions"
        className="fixed z-[11000001] flex items-center gap-0 app-radius-full border-2 border-border bg-card p-0.5"
        style={{
          left: position.left,
          top: position.top,
          transform: "translateX(-50%)",
        }}
      >
        <Button
          type="button"
          size="default"
          variant="outline"
          className="h-11 !border-r-0 !app-radius-l-xl app-radius-r-none px-5"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            const result = getCurrentSelection();
            if (result) onHighlight(result);
          }}
        >
          <Highlighter className="mr-1.5 h-4 w-4" />
          Highlight
        </Button>
        <Button
          type="button"
          size="default"
          variant="outline"
          className="h-11 !border-l-0 !app-radius-l-none !app-radius-r-xl px-5"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            const result = getCurrentSelection();
            if (result) onComment(result);
          }}
        >
          <MessageSquare className="mr-1.5 h-4 w-4" />
          Comment
        </Button>
      </div>,
      document.body,
    )
  );
}

function ThumbnailsPanel({ onClose }: { onClose: () => void }) {
  const currentPage = usePdf((state) => state.currentPage);
  const totalPages = usePdf((state) => state.pdfDocumentProxy.numPages);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const activeThumbnail = panelRef.current?.querySelector(
      `[data-thumbnail-page="${currentPage}"]`,
    );

    if (activeThumbnail instanceof HTMLElement) {
      activeThumbnail.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "smooth",
      });
    }
  }, [currentPage]);

  return (
    <aside className="flex h-full w-[150px] shrink-0 flex-col bg-card/95 backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-border p-2">
        <p className="text-sm font-medium text-foreground">Pages</p>
      </div>
      <div
        ref={panelRef}
        className="scrollbar-gutter-stable flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 [&::-webkit-scrollbar]:w-[0.4rem] [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent"
      >
        <div className="flex flex-col items-center gap-2">
          {Array.from({ length: totalPages }, (_, index) => {
            const pageNumber = index + 1;
            const isActive = pageNumber === currentPage;

            return (
              <div
                key={pageNumber}
                data-thumbnail-page={pageNumber}
                className="flex w-full items-start gap-2"
              >
                <span className="w-4 pt-1 text-right text-sm font-semibold text-muted-foreground">
                  {pageNumber}
                </span>
                <div>
                  <Thumbnail
                    pageNumber={pageNumber}
                    className={cn(
                      "w-[88px] app-radius-lg bg-transparent border border-border outline outline-1 outline-border hover:border-muted-foreground/50 hover:outline-muted-foreground/50",
                      isActive &&
                        "border-muted-foreground outline-muted-foreground",
                    )}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

function ZoomDropdown() {
  const zoom = usePdf((state) => state.zoom);
  const updateZoom = usePdf((state) => state.updateZoom);
  const zoomFitWidth = usePdf((state) => state.zoomFitWidth);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-8 gap-2 border-border !border-l-0 app-radius-r-lg"
        >
          <span>{Math.round(zoom * 100)}%</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground " />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        <div className="flex items-center justify-between px-2 py-1.5">
          <span className="text-sm font-medium text-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7 !app-radius-full"
              onClick={() =>
                updateZoom((prev) => Number((prev - 0.1).toFixed(2)))
              }
            >
              <span className="text-base">-</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7 !app-radius-full"
              onClick={() =>
                updateZoom((prev) => Number((prev + 0.1).toFixed(2)))
              }
            >
              <span className="text-base">+</span>
            </Button>
          </div>
        </div>
        <DropdownMenuItem onClick={() => zoomFitWidth()}>
          Page fit
        </DropdownMenuItem>
        {ZOOM_PRESETS.map((preset) => (
          <DropdownMenuItem key={preset} onClick={() => updateZoom(preset)}>
            {Math.round(preset * 100)}%
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PageNavigator({ attachEnd = false }: { attachEnd?: boolean }) {
  const pages = usePdf((state) => state.pdfDocumentProxy?.numPages);
  const currentPage = usePdf((state) => state.currentPage);
  const [pageNumber, setPageNumber] = useState<string | number>(currentPage);
  const { jumpToPage } = usePdfJump();

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      jumpToPage(currentPage - 1, { behavior: "auto" });
    }
  };

  const handleNextPage = () => {
    if (currentPage < pages) {
      jumpToPage(currentPage + 1, { behavior: "auto" });
    }
  };

  useEffect(() => {
    setPageNumber(currentPage);
  }, [currentPage]);

  return (
    <div className=" flex items-center gap-0 text-sm text-muted-foreground ">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-8 w-8 border-border app-radius-l-lg"
        onClick={handlePreviousPage}
        disabled={currentPage <= 1}
        aria-label="previous-page"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <div className="flex justify-center items-center bg-background border-t border-b border-border h-8 app-radius-none">
        <Input
          type="number"
          value={pageNumber}
          onChange={(e) => setPageNumber(e.target.value)}
          onBlur={(e) => {
            const value = Number(e.target.value);
            if (value >= 1 && value <= pages && currentPage !== value) {
              jumpToPage(value, { behavior: "auto" });
            } else {
              setPageNumber(currentPage);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
            }
          }}
          inputMode="numeric"
          aria-label="current-page-input"
          className="h-7 w-7 p-0 mx-1 mb-0 bg-transparent border-0 text-center text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
        />
        <span className=" mr-3"> of {pages || 1}</span>
      </div>

      <Button
        type="button"
        variant="outline"
        size="icon"
        className={cn(
          "h-8 w-8 border-border",
          attachEnd ? "app-radius-none" : "app-radius-r-lg",
        )}
        onClick={handleNextPage}
        disabled={currentPage >= pages}
        aria-label="next-page"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}

function PdfViewerContent({
  fileUrl,
  title,
  pdfId,
  pdftitle,
  renderedInPane,
}: {
  fileUrl: string;
  title: string;
  pdfId: Id<"pdfs">;
  pdftitle: string;
  renderedInPane?: boolean;
}) {
  const { open, isMobile } = useSidebar();
  const [query, setQuery] = useState("");
  const [panelMode, setPanelMode] = useState<PanelMode>(null);
  const searchTooltip = useHoverTooltip(100);
  const thumbnailsTooltip = useHoverTooltip(100);
  const annotationsTooltip = useHoverTooltip(100);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState(pdftitle || "");
  const nameInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const updatePdf = useMutation(api.pdfs.updatePdf);
  const annotations = useQuery(api.pdfs.getPdfAnnotations, { pdfId });
  const createPdfAnnotation = useMutation(api.pdfs.createPdfAnnotation);
  const deletePdfAnnotation = useMutation(api.pdfs.deletePdfAnnotation);
  const setAnnotations = useAnnotations((state) => state.setAnnotations);
  const { clearSelection } = usePdfSelection();
  const { jumpToHighlightRects } = usePdfJump();
  const [commentSelection, setCommentSelection] =
    useState<PDFSelectionResult | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [isCommentDialogOpen, setIsCommentDialogOpen] = useState(false);

  useEffect(() => {
    if (!annotations) return;
    setAnnotations(
      annotations.map(
        (annotation): Annotation => ({
          id: String(annotation._id),
          pageNumber: annotation.pageNumber,
          highlights: annotation.highlights,
          color: annotation.color,
          borderColor: annotation.borderColor,
          metadata: { text: annotation.text },
          ...(annotation.comment ? { comment: annotation.comment } : {}),
          createdAt: new Date(annotation.createdAt),
          updatedAt: new Date(annotation.updatedAt),
        }),
      ),
    );
  }, [annotations, setAnnotations]);

  const toolbarRef = useRef<HTMLDivElement>(null);
  const dragInfoRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startLeft: number;
    startTop: number;
  } | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [isDraggingToolbar, setIsDraggingToolbar] = useState(false);

  const getMinLeftBound = useCallback(() => {
    const margin = 4;
    const sidebarEl = document.querySelector<HTMLElement>(
      '[data-sidebar="sidebar"]',
    );
    if (!sidebarEl) return margin;
    const style = window.getComputedStyle(sidebarEl);
    if (style.display === "none" || style.visibility === "hidden") {
      return margin;
    }
    const rect = sidebarEl.getBoundingClientRect();
    if (rect.width <= 0) return margin;
    return Math.max(rect.right + 8, margin);
  }, []);

  const handleToolbarDragPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const toolbarEl = toolbarRef.current;
      if (!toolbarEl || e.button !== 0) return;
      const rect = toolbarEl.getBoundingClientRect();
      dragInfoRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startLeft: rect.left,
        startTop: rect.top,
      };
      setIsDraggingToolbar(true);
    },
    [],
  );

  const handleToolbarDragDoubleClick = useCallback(() => {
    setToolbarPosition(null);
  }, []);

  useEffect(() => {
    if (!isDraggingToolbar) return;

    const handlePointerMove = (e: PointerEvent) => {
      const dragInfo = dragInfoRef.current;
      const toolbarEl = toolbarRef.current;
      if (!dragInfo || !toolbarEl || e.pointerId !== dragInfo.pointerId) return;

      const deltaX = e.clientX - dragInfo.startClientX;
      const deltaY = e.clientY - dragInfo.startClientY;
      const rect = toolbarEl.getBoundingClientRect();
      const margin = 4;
      const minLeft = getMinLeftBound();
      const maxLeft = Math.max(
        window.innerWidth - rect.width - margin,
        minLeft,
      );
      const maxTop = Math.max(
        window.innerHeight - rect.height - margin,
        margin,
      );
      const nextLeft = Math.min(
        Math.max(dragInfo.startLeft + deltaX, minLeft),
        maxLeft,
      );
      const nextTop = Math.min(
        Math.max(dragInfo.startTop + deltaY, margin),
        maxTop,
      );
      setToolbarPosition({ x: nextLeft, y: nextTop });
    };

    const handlePointerEnd = () => {
      setIsDraggingToolbar(false);
      dragInfoRef.current = null;
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, [isDraggingToolbar, getMinLeftBound]);

  useEffect(() => {
    if (!toolbarPosition) return;
    const handleResize = () => {
      const toolbarEl = toolbarRef.current;
      if (!toolbarEl) return;
      const rect = toolbarEl.getBoundingClientRect();
      const margin = 4;
      const minLeft = getMinLeftBound();
      const maxLeft = Math.max(
        window.innerWidth - rect.width - margin,
        minLeft,
      );
      const maxTop = Math.max(
        window.innerHeight - rect.height - margin,
        margin,
      );
      setToolbarPosition((current) =>
        current
          ? {
              x: Math.min(Math.max(current.x, minLeft), maxLeft),
              y: Math.min(Math.max(current.y, margin), maxTop),
            }
          : current,
      );
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [toolbarPosition, getMinLeftBound]);

  useEffect(() => {
    const reclampToolbarLeft = () => {
      const toolbarEl = toolbarRef.current;
      if (!toolbarEl) return;
      const rect = toolbarEl.getBoundingClientRect();
      const margin = 4;
      const minLeft = getMinLeftBound();
      if (rect.left >= minLeft) return;
      const maxLeft = Math.max(
        window.innerWidth - rect.width - margin,
        minLeft,
      );
      setToolbarPosition((current) =>
        current ? { ...current, x: Math.min(minLeft, maxLeft) } : current,
      );
    };

    reclampToolbarLeft();

    let rafId = 0;
    let frames = 0;
    const maxFrames = 45;
    const tick = () => {
      reclampToolbarLeft();
      frames += 1;
      if (frames < maxFrames) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    const sidebarEl = document.querySelector<HTMLElement>(
      '[data-sidebar="sidebar"]',
    );
    const resizeObserver = sidebarEl
      ? new ResizeObserver(reclampToolbarLeft)
      : null;
    resizeObserver?.observe(sidebarEl as HTMLElement);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, [open, getMinLeftBound]);

  useEffect(() => {
    if (isMobile || renderedInPane) {
      setToolbarPosition(null);
      setIsDraggingToolbar(false);
      dragInfoRef.current = null;
    }
  }, [isMobile, renderedInPane]);

  const canDragToolbar = !isMobile && !renderedInPane;

  const handleNameDoubleClick = useCallback(() => {
    setEditedName(pdftitle || "");
    setIsEditingName(true);
  }, [pdftitle]);

  useEffect(() => {
    if (isEditingName) {
      const nameRefInput = nameInputRef?.current;
      if (!nameRefInput) return;
      nameRefInput.focus();
      nameRefInput.select();
      nameRefInput.scrollLeft = 0;
    }
  }, [isEditingName]);

  const handleNameKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        setIsEditingName(false);
      } else if (e.key === "Escape") {
        setIsEditingName(false);
        setEditedName(pdftitle || "");
      }
    },
    [pdftitle],
  );

  const debouncedUpdatePdfTitle = useDebouncedCallback((newTitle: string) => {
    const currentTitle = pdftitle || "";
    const result = pdfTitleSchema.safeParse(newTitle);

    if (!result.success) {
      const issue = result.error.issues[0];
      if (issue.code === "too_small") {
        toast({
          title: "Naming failed",
          description: "Title cannot be empty.",
          variant: "destructive",
        });
      } else if (issue.code === "too_big") {
        setEditedName(pdftitle);
        toast({
          title: "Naming failed",
          description: "Title must be 60 characters or less.",
          variant: "destructive",
        });
      }
      return;
    }

    if (newTitle !== currentTitle) {
      try {
        void updatePdf({ _id: pdfId, title: newTitle });
        if (renderedInPane) {
          const currentUrl = new URL(window.location.href);
          currentUrl.searchParams.set("paneTitle", generateSlug(newTitle));
          window.history.replaceState({}, "", currentUrl.href);
        }
      } catch (error) {
        console.error("Error updating PDF title:", error);
        toast({
          title: "Naming failed",
          description: "Could not update the PDF title.",
          variant: "destructive",
        });
      }
    }
  }, 100);

  const saveSelection = async (
    selection: PDFSelectionResult,
    comment?: string,
  ) => {
    const highlights = sanitizeHighlightRects(selection.highlights).map(
      ({ pageNumber, top, left, height, width }) => ({
        pageNumber,
        top,
        left,
        height,
        width,
      }),
    );
    if (highlights.length === 0) {
      toast({
        title: "Couldn't save annotation",
        description: "Select text in the PDF before annotating.",
        variant: "destructive",
      });
      return;
    }

    try {
      await createPdfAnnotation({
        pdfId,
        pageNumber: Math.min(...highlights.map((rect) => rect.pageNumber)),
        text: selection.text,
        highlights,
        color: "rgba(250, 204, 21, 0.35)",
        borderColor: "rgba(202, 138, 4, 0.9)",
        ...(comment ? { comment } : {}),
      });
      clearSelection();
      setCommentSelection(null);
      setCommentDraft("");
      setIsCommentDialogOpen(false);
    } catch (error) {
      console.error("Error saving PDF annotation:", error);
      toast({
        title: "Couldn't save annotation",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleDeleteAnnotation = async (annotationId: Id<"pdfAnnotations">) => {
    try {
      await deletePdfAnnotation({ annotationId });
      toast({ title: "Annotation deleted" });
    } catch (error) {
      console.error("Error deleting PDF annotation:", error);
      toast({
        title: "Couldn't delete annotation",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <LectorSearch
      loading={
        <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
          Preparing PDF search...
        </div>
      }
    >
      <div className=" relative min-w-full min-h-full bg-transparent ">
        <div
          className={cn(
            "absolute z-20",
            canDragToolbar && toolbarPosition
              ? "pointer-events-none"
              : `pointer-events-none inset-x-0 ${isMobile ? "top-0" : "top-1"}`,
          )}
          style={
            canDragToolbar && toolbarPosition
              ? {
                  position: "fixed",
                  left: toolbarPosition.x,
                  top: toolbarPosition.y,
                }
              : undefined
          }
        >
          <div
            ref={toolbarRef}
            className={cn(
              "pointer-events-auto flex w-fit flex-wrap md:flex-nowrap items-center justify-start gap-1 overflow-hidden app-radius-lg border border-border bg-card px-0.5 py-0.5",
              !(canDragToolbar && toolbarPosition) && "mx-auto",
              isDraggingToolbar && "select-none",
            )}
          >
            {isMobile && !renderedInPane && (
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 border border-border px-2 app-radius-l-lg"
                aria-label="show-search-panel"
              >
                <SidebarTrigger className=" h-[22] w-[22]" />
              </Button>
            )}
            {!renderedInPane && (
              <div
                className={`group flex-1 px-1.5 h-8 py-0 border border-border bg-background hover:border-muted-foreground/50 ${!open || isMobile ? "app-radius-none" : "app-radius-md"} `}
              >
                <h1
                  onDoubleClick={handleNameDoubleClick}
                  title="Double-click to rename"
                  className="flex-1 text-lg cursor-text flex justify-start items-center min-w-[15rem] max-w-[15rem]  overflow-hidden "
                >
                  {isEditingName ? (
                    <Input
                      ref={nameInputRef as any}
                      value={editedName}
                      onChange={(e: any) => {
                        setEditedName(e.target.value);
                        debouncedUpdatePdfTitle(e.target.value.trim());
                      }}
                      onKeyDown={handleNameKeyDown}
                      onBlur={() => {
                        setIsEditingName(false);
                      }}
                      placeholder="Untitled PDF"
                      className=" !w-full placeholder:text-muted-foreground/50 border-0 bg-transparent px-0 py-0 my-0 md:text-lg font-bol h-[1.8rem] cursor-text leading-12 focus-visible:ring-0 focus-visible:outline-none focus-visible:ring-offset-0 "
                    />
                  ) : (
                    <span className=" w-full overflow-hidden text-nowrap">
                      {pdftitle || "Untitled PDF"}
                    </span>
                  )}
                </h1>
              </div>
            )}

            <div className=" w-full flex items-center justify-between gap-0">
              <span>
                <div className="flex items-center gap-0">
                  <Tooltip open={searchTooltip.open}>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className={cn(
                          "h-8 w-8 border border-border",
                          isMobile && !renderedInPane
                            ? "app-radius-none border-l-0"
                            : "app-radius-l-lg",
                        )}
                        onClick={() =>
                          setPanelMode((current) =>
                            current === "search" ? null : "search",
                          )
                        }
                        aria-label="show-search-panel"
                        aria-pressed={panelMode === "search"}
                        {...searchTooltip.triggerProps}
                      >
                        {panelMode === "search" ? (
                          <X size={16} />
                        ) : (
                          <FileSearch size={16} />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="bottom"
                      className=" text-xs px-1.5 py-1"
                    >
                      {panelMode === "search" ? "Close Search" : "Open Search"}
                    </TooltipContent>
                  </Tooltip>
                  <Tooltip open={thumbnailsTooltip.open}>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 border-y border-r !border-l-0 border-border app-radius-none"
                        onClick={() =>
                          setPanelMode((current) =>
                            current === "thumbnails" ? null : "thumbnails",
                          )
                        }
                        aria-label="show-thumbnails-panel"
                        aria-pressed={panelMode === "thumbnails"}
                        {...thumbnailsTooltip.triggerProps}
                      >
                        {panelMode === "thumbnails" ? (
                          <X size={16} />
                        ) : (
                          <span className="text-[11px] font-semibold">Pg</span>
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="bottom"
                      className=" text-xs px-1.5 py-1"
                    >
                      {panelMode === "thumbnails"
                        ? "Close Thumbnails"
                        : "Open Thumbnails"}
                    </TooltipContent>
                  </Tooltip>
                  <Tooltip open={annotationsTooltip.open}>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 border-y border-r !border-l-0 border-border app-radius-none"
                        onClick={() =>
                          setPanelMode((current) =>
                            current === "annotations" ? null : "annotations",
                          )
                        }
                        aria-label={
                          panelMode === "annotations"
                            ? "Close annotations panel"
                            : "Open annotations panel"
                        }
                        aria-pressed={panelMode === "annotations"}
                        {...annotationsTooltip.triggerProps}
                      >
                        {panelMode === "annotations" ? (
                          <X size={16} />
                        ) : (
                          <MessageSquare size={16} />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="bottom"
                      className="text-xs px-1.5 py-1"
                    >
                      {panelMode === "annotations"
                        ? "Close Annotations"
                        : "Open Annotations"}
                    </TooltipContent>
                  </Tooltip>
                  <ZoomDropdown />
                </div>
              </span>
              <span className="flex items-center gap-0">
                <PageNavigator attachEnd={!renderedInPane || canDragToolbar} />
                {!renderedInPane && (
                  <ItemSettingsMenu
                    itemId={pdfId}
                    itemKind="pdf"
                    itemTitle={pdftitle}
                    iconVariant="horizontal_icon"
                    dropdownMenuContentAlign="end"
                    tooltipContentAlign="end"
                    btnVariant="outline"
                    btnClassName={cn(
                      "h-8 w-8 m-0 px-1 border-border !border-l-0",
                      canDragToolbar ? "app-radius-none" : "app-radius-r-lg",
                    )}
                  />
                )}
                {canDragToolbar && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 border-y border-r !border-l-0 border-border app-radius-r-lg touch-none cursor-grab active:cursor-grabbing"
                    onPointerDown={handleToolbarDragPointerDown}
                    onDoubleClick={handleToolbarDragDoubleClick}
                    aria-label="drag-toolbar"
                  >
                    <GripVertical size={16} />
                  </Button>
                )}
              </span>
            </div>
          </div>
        </div>

        {panelMode === "search" ? (
          <div className="absolute left-0 top-0 z-50 h-full w-[290px] max-w-[calc(100%-1.5rem)] overflow-hidden border border-border border-l-0 border-t-0">
            <SearchPanel
              query={query}
              setQuery={setQuery}
              panelMode={panelMode}
              onClose={() => setPanelMode(null)}
            />
          </div>
        ) : null}

        {panelMode === "thumbnails" ? (
          <div className="absolute left-0 top-0 z-50 h-full overflow-hidden border border-border border-l-0 border-t-0">
            <ThumbnailsPanel onClose={() => setPanelMode(null)} />
          </div>
        ) : null}

        {panelMode === "annotations" ? (
          <div className="absolute left-0 top-0 z-50 h-full max-w-[calc(100%-1.5rem)] overflow-hidden border border-border border-l-0 border-t-0">
            <AnnotationsPanel
              annotations={annotations ?? []}
              onDelete={(annotationId) =>
                void handleDeleteAnnotation(annotationId)
              }
              onSelect={(annotation) => {
                jumpToHighlightRects(
                  annotation.highlights,
                  "pixels",
                  "center",
                  -40,
                );
                setPanelMode(null);
              }}
            />
          </div>
        ) : null}

        <div className=" absolute inset-y-0 right-0 z-10 flex h-screen w-full items-center justify-center border-b border-border bg-background">
          <Pages className="scrollbar-gutter-stable [&::-webkit-scrollbar-track]:bg-transparent h-full min-h-0 w-full transition-all scroll-smooth [&::-webkit-scrollbar]:h-[0.4rem] [&::-webkit-scrollbar]:w-[0.4rem] [&::-webkit-scrollbar-thumb]:bg-border">
            <Page>
              <CanvasLayer />
              <TextLayer />
              <HighlightLayer />
              <AnnotationHighlightLayer
                className="absolute inset-0 z-[4] pointer-events-none"
                highlightClassName="pointer-events-auto"
                underlineClassName="pointer-events-auto"
                commentIconClassName="pointer-events-auto"
                commentIconPosition="highlight"
                commmentIcon={<MessageSquare className="h-3 w-3" />}
                renderTooltipContent={({ annotation }) => (
                  <div className="max-w-64 app-radius-lg border border-border bg-card p-3 text-card-foreground shadow-lg">
                    <p className="line-clamp-3 text-sm font-medium">
                      {typeof annotation.metadata?.text === "string"
                        ? annotation.metadata.text
                        : "Highlighted text"}
                    </p>
                    {annotation.comment && (
                      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                        {annotation.comment}
                      </p>
                    )}
                  </div>
                )}
                renderHoverTooltipContent={({ annotation }) => (
                  <div className="max-w-64 app-radius-lg border border-border bg-card p-3 text-card-foreground shadow-lg">
                    {annotation.comment ||
                      (typeof annotation.metadata?.text === "string"
                        ? annotation.metadata.text
                        : "Highlighted text")}
                  </div>
                )}
              />
            </Page>
          </Pages>
        </div>
      </div>
      <SelectionActions
        onHighlight={(selection) => void saveSelection(selection)}
        onComment={(selection) => {
          setCommentSelection(selection);
          setCommentDraft("");
          setIsCommentDialogOpen(true);
        }}
      />
      <Dialog
        open={isCommentDialogOpen}
        onOpenChange={(open) => {
          setIsCommentDialogOpen(open);
          if (!open) {
            setCommentSelection(null);
            setCommentDraft("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a comment</DialogTitle>
            <DialogDescription>
              Your comment will be attached to the selected text.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={commentDraft}
            onChange={(event) => setCommentDraft(event.target.value)}
            placeholder="Write a comment..."
            maxLength={2000}
            autoFocus
          />
          <DialogFooter className="justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsCommentDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!commentDraft.trim() || !commentSelection}
              onClick={() => {
                if (commentSelection) {
                  void saveSelection(commentSelection, commentDraft.trim());
                }
              }}
            >
              Save comment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </LectorSearch>
  );
}

function PdfViewerShell({
  fileUrl,
  title,
  pdfId,
  pdftitle,
  renderedInPane,
}: {
  fileUrl: string;
  title: string;
  pdfId: Id<"pdfs">;
  pdftitle: string;
  renderedInPane?: boolean;
}) {
  const { open, isMobile } = useSidebar();

  return (
    <AnnotationsStoreProvider key={pdfId}>
      <Root
        source={fileUrl}
        zoom={renderedInPane ? 1.03 : 1.51}
        className={cn(
          "pdf-viewer-shell relative h-full w-full overflow-hidden app-radius-none border-0 bg-background flex flex-col justify-stretch",
          open && !isMobile && !renderedInPane && "app-radius-tl-lg",
        )}
        loader={
          <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
            Loading PDF...
          </div>
        }
        zoomOptions={{
          minZoom: 0.5,
          maxZoom: 10,
        }}
      >
        <PdfViewerContent
          fileUrl={fileUrl}
          title={title}
          pdfId={pdfId}
          pdftitle={pdftitle}
          renderedInPane={renderedInPane}
        />
      </Root>
    </AnnotationsStoreProvider>
  );
}

export default function PdfViewerPageClient({
  pdfId,
  renderedInPane = false,
}: {
  pdfId: Id<"pdfs">;
  renderedInPane?: boolean;
}) {
  const pdf = useQuery(api.pdfs.getPdfById, { _id: pdfId });

  useEffect(() => {
    if (pdf?.workingSpaceId && pdf.notesTableId) {
      recordLastVisitedLocation(pdf.workingSpaceId, pdf.notesTableId);
    }
  }, [pdf?.workingSpaceId, pdf?.notesTableId]);
  const [isViewerReady, setIsViewerReady] = useState(false);
  const [hasMeasuredViewport, setHasMeasuredViewport] = useState(false);
  const viewerHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pdf?.title) return;

    const originalTitle = document.title;
    const metaDescription = document.querySelector('meta[name="description"]');
    const originalContent = metaDescription?.getAttribute("content");
    const pdfTitle = pdf.title || "Untitled PDF";

    document.title = `${pdfTitle} - oraizive PDF`;
    const descriptionContent = `${pdfTitle} PDF.`;

    if (metaDescription) {
      metaDescription.setAttribute("content", descriptionContent);
    } else {
      const newMeta = document.createElement("meta");
      newMeta.name = "description";
      newMeta.content = descriptionContent;
      document.head.appendChild(newMeta);
    }

    return () => {
      document.title = originalTitle;
      if (metaDescription && originalContent) {
        metaDescription.setAttribute("content", originalContent);
      } else if (!metaDescription) {
        document.querySelector('meta[name="description"]')?.remove();
      }
    };
  }, [pdf?.title]);

  useEffect(() => {
    setIsViewerReady(false);
    const frame = window.requestAnimationFrame(() => {
      setIsViewerReady(true);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [pdfId]);

  useEffect(() => {
    setHasMeasuredViewport(false);
    let frameId = 0;
    let attempts = 0;

    const measureUntilReady = () => {
      const host = viewerHostRef.current;

      if (!host) {
        frameId = window.requestAnimationFrame(measureUntilReady);
        return;
      }

      const rect = host.getBoundingClientRect();
      const hasUsableWidth = rect.width > 0;
      const hasUsableHeight = rect.height > 0;

      if (hasUsableWidth && hasUsableHeight) {
        setHasMeasuredViewport(true);
        return;
      }

      attempts += 1;

      if (attempts >= 20 && hasUsableWidth) {
        setHasMeasuredViewport(true);
        return;
      }

      frameId = window.requestAnimationFrame(measureUntilReady);
    };

    frameId = window.requestAnimationFrame(measureUntilReady);

    return () => window.cancelAnimationFrame(frameId);
  }, [pdfId]);

  if (pdf === undefined) {
    return (
      <div className="flex h-full max-w-full min-h-0 flex-col px-0 py-0 mx-0">
        <div className="flex-1 app-radius-none border-none bg-transparent animate-pulse" />
      </div>
    );
  }

  if (!pdf.fileUrl) {
    return (
      <div className="flex h-full max-w-none min-h-0 flex-col ">
        <Card className="border-border bg-card">
          <CardContent className="py-10 text-center">
            <div className="flex flex-col items-center gap-3">
              <FileText className="h-8 w-8 text-primary" />
              <h1 className="text-xl font-semibold text-foreground">
                PDF unavailable
              </h1>
              <p className="text-sm text-muted-foreground">
                We couldn&apos;t generate a view link for this PDF.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div
      ref={viewerHostRef}
      className="flex h-full min-h-0 w-full flex-1 overflow-hidden"
    >
      {isViewerReady && hasMeasuredViewport ? (
        <PdfViewerShell
          fileUrl={pdf.fileUrl}
          title={pdf.title || "Untitled PDF"}
          pdfId={pdf._id}
          pdftitle={pdf.title || "Untitled PDF"}
          renderedInPane={renderedInPane}
        />
      ) : (
        <div className="flex-1 bg-card animate-pulse" />
      )}
    </div>
  );
}
