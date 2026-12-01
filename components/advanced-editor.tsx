"use client";
import {
  EditorCommand,
  EditorCommandEmpty,
  EditorCommandItem,
  EditorCommandList,
  EditorContent,
  type EditorInstance,
  EditorRoot,
  ImageResizer,
  handleCommandNavigation,
  handleImageDrop,
  handleImagePaste,
} from "novel";
import { Color } from "@tiptap/extension-color";
import TextStyle from "@tiptap/extension-text-style";
import { useState, useEffect, useRef, useCallback } from "react";
import { NodeSelection } from "@tiptap/pm/state";
import { defaultExtensions } from "./extensions";
import { slashCommand, suggestionItems } from "./slash-command";
import GenerativeMenuSwitch from "./generative/generative-menu-switch";
import { Separator } from "./ui/separator";
import { LinkSelector } from "./selectors/link-selector";
import { NodeSelector } from "./selectors/node-selector";
import { TextButtons } from "./selectors/text-buttons";
import { uploadFn } from "./image-upload";
import { ColorSelector } from "./selectors/color-selector";
import { TableControls } from "./table-controls";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";
import { useTheme } from "next-themes";
import {
  getHierarchicalIndexes,
  TableOfContents,
} from "@tiptap/extension-table-of-contents";
import { CompactFloatingToC } from "./ToC";
import { useMediaQuery } from "react-responsive";
import { Dialog, DialogContent } from "./ui/dialog";
import { Plus, X } from "lucide-react";
import { LinkHoverCard } from "./link-hover-card";
import { MentionPopup } from "./mention/MentionPopup";
import type { Id } from "@/convex/_generated/dataModel";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
const TailwindAdvancedEditor = ({
  initialContent,
  onUpdate,
  editorBubblePlacement,
  renderedInPane,
  workingSpaceId,
  disableWikiLinks = false,
}: {
  initialContent: any;
  onUpdate: (editor: EditorInstance) => void;
  editorBubblePlacement: boolean;
  renderedInPane?: boolean;
  workingSpaceId?: Id<"folders">;
  /** Public documents cannot resolve workspace-only wiki links. */
  disableWikiLinks?: boolean;
}) => {
  const [openNode, setOpenNode] = useState(false);
  const [openColor, setOpenColor] = useState(false);
  const [openLink, setOpenLink] = useState(false);
  const [openAI, setOpenAI] = useState(false);
  const [editorInstance, setEditorInstance] = useState<EditorInstance | null>(
    null,
  );
  const [items, setItems] = useState<any[]>([]);
  const [dragHandleColor, setDragHandleColor] = useState<string>();
  const [imagePreviewSrc, setImagePreviewSrc] = useState<string | null>(null);
  const hoveredBlockRef = useRef<{
    pos: number;
    size: number;
    listItem?: { pos: number; size: number; type: string };
  } | null>(null);
  const [dragHandlePos, setDragHandlePos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const editorControlsRef = useRef<HTMLDivElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [plusMenuPos, setPlusMenuPos] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [plusMenuInsertAt, setPlusMenuInsertAt] = useState<number | null>(null);
  const [plusSearchQuery, setPlusSearchQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { resolvedTheme } = useTheme();
  const isMobile = useMediaQuery({ maxWidth: 1040 });

  useEffect(() => {
    if (resolvedTheme !== "dark") {
      setDragHandleColor("#B4B4B4");
    } else {
      setDragHandleColor("#646464");
    }
  }, [resolvedTheme]);

  useEffect(() => {
    if (!editorInstance) return;

    const handleScroll = (event: Event) => {
      const target = event.target;
      const slashMenu = document.getElementById("slash-command");
      if (
        target instanceof Node &&
        (plusMenuRef.current?.contains(target) || slashMenu?.contains(target))
      ) {
        return;
      }

      setPlusMenuOpen(false);
      hoveredBlockRef.current = null;
      setDragHandlePos(null);
      if (!slashMenu) return;

      editorInstance.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    };

    window.addEventListener("scroll", handleScroll, true);
    return () => window.removeEventListener("scroll", handleScroll, true);
  }, [editorInstance]);

  useEffect(() => {
    if (!plusMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        plusMenuRef.current &&
        !plusMenuRef.current.contains(e.target as Node)
      ) {
        setPlusMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlusMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [plusMenuOpen]);

  const handleOpenNode = (open: boolean) => {
    if (open) {
      setOpenColor(false);
      setOpenLink(false);
    }
    setOpenNode(open);
  };

  const handleOpenColor = (open: boolean) => {
    if (open) {
      setOpenNode(false);
      setOpenLink(false);
    }
    setOpenColor(open);
  };

  const handleOpenLink = (open: boolean) => {
    if (open) {
      setOpenNode(false);
      setOpenColor(false);
    }
    setOpenLink(open);
  };

  const openPlusMenu = (buttonEl: HTMLElement) => {
    const hoveredBlock = hoveredBlockRef.current;
    if (!hoveredBlock) return;

    const rect = buttonEl.getBoundingClientRect();
    const fixedContainer = buttonEl.closest<HTMLElement>(".fixed");
    const fixedContainerRect = fixedContainer?.getBoundingClientRect();
    const insertAt = hoveredBlock.listItem
      ? hoveredBlock.listItem.pos + hoveredBlock.listItem.size
      : hoveredBlock.pos + hoveredBlock.size;

    setPlusMenuInsertAt(insertAt);
    setPlusMenuPos({
      x: rect.left - (fixedContainerRect?.left ?? 0),
      y: rect.bottom + 4 - (fixedContainerRect?.top ?? 0),
    });
    setPlusSearchQuery("");
    setSelectedIndex(0);
    setPlusMenuOpen(true);
  };

  const executePlusMenuItem = (editor: EditorInstance, item: any) => {
    if (plusMenuInsertAt === null) return;
    setPlusMenuOpen(false);

    const listItem = hoveredBlockRef.current?.listItem;
    const content = listItem
      ? { type: listItem.type, content: [{ type: "paragraph" }] }
      : { type: "paragraph" };
    const cursorPos = plusMenuInsertAt + (listItem ? 2 : 1);

    editor
      .chain()
      .focus()
      .insertContentAt(plusMenuInsertAt, content)
      .setTextSelection(cursorPos)
      .run();

    const from = cursorPos;
    const to = cursorPos;
    item.command({ editor, range: { from, to } });
  };

  const extensions = [
    TextStyle,
    Color,
    Highlight.configure({ multicolor: true }),
    TableOfContents.configure({
      getIndex: getHierarchicalIndexes,
      onUpdate(content) {
        setItems(content);
      },
    }),
    Placeholder.configure({
      placeholder:
        "Press '/' for commands,'@' for wiki-links, or start writing...",
      showOnlyWhenEditable: true,
      includeChildren: true,
    }),
    ...defaultExtensions,
    slashCommand,
  ];
  const deleteTargetNode = (editor: EditorInstance) => {
    const hoveredBlock = hoveredBlockRef.current;
    if (!hoveredBlock) return;

    const { state, view } = editor;
    view.focus();
    view.dispatch(
      state.tr
        .setSelection(NodeSelection.create(state.doc, hoveredBlock.pos))
        .deleteSelection()
        .scrollIntoView(),
    );
  };

  const handleEditorMouseMove = useCallback(
    (view: EditorInstance["view"], event: MouseEvent) => {
      const coords = view.posAtCoords({
        left: event.clientX,
        top: event.clientY,
      });
      if (!coords) return false;

      let resolvedPos = coords.pos;
      const eventTarget = event.target;
      const toggleContent =
        eventTarget instanceof Element
          ? eventTarget.closest<HTMLElement>("[data-node-view-content]")
          : null;

      if (toggleContent) {
        const matchingBlock = Array.from(
          toggleContent.querySelectorAll<HTMLElement>(
            "p, h1, h2, h3, h4, h5, h6, pre, blockquote",
          ),
        )
          .filter((element) => {
            const rect = element.getBoundingClientRect();
            return event.clientY >= rect.top && event.clientY <= rect.bottom;
          })
          .sort(
            (a, b) =>
              a.getBoundingClientRect().height -
              b.getBoundingClientRect().height,
          )[0];

        if (matchingBlock) {
          const blockPos = view.posAtDOM(matchingBlock, 0);
          if (blockPos >= 0) resolvedPos = blockPos;
        }
      }

      const $pos = view.state.doc.resolve(resolvedPos);
      let target: { pos: number; size: number } | null = null;
      let listItem: { pos: number; size: number; type: string } | undefined;

      const adjacentNodes = [
        { node: $pos.nodeAfter, pos: $pos.pos },
        {
          node: $pos.nodeBefore,
          pos: $pos.pos - ($pos.nodeBefore?.nodeSize ?? 0),
        },
      ];
      const mediaNode = adjacentNodes.find(
        ({ node }) => node && ["image", "youtube"].includes(node.type.name),
      );
      if (mediaNode?.node) {
        target = { pos: mediaNode.pos, size: mediaNode.node.nodeSize };
      }

      if (!target) {
        for (let depth = $pos.depth; depth > 0; depth -= 1) {
          const node = $pos.node(depth);
          if (node.type.name === "table") {
            target = { pos: $pos.before(depth), size: node.nodeSize };
            break;
          }
        }
      }

      for (let depth = $pos.depth; depth > 0; depth -= 1) {
        const node = $pos.node(depth);
        const pos = $pos.before(depth);

        if (
          !listItem &&
          (node.type.name === "listItem" || node.type.name === "taskItem")
        ) {
          listItem = { pos, size: node.nodeSize, type: node.type.name };
        }

        if (
          !target &&
          node.isBlock &&
          !["bulletList", "orderedList", "taskList"].includes(node.type.name)
        ) {
          target = { pos, size: node.nodeSize };
        }
      }

      if (!target) return false;
      const nextTarget = { ...target, listItem };
      const currentTarget = hoveredBlockRef.current;
      if (
        currentTarget?.pos !== nextTarget.pos ||
        currentTarget.listItem?.pos !== nextTarget.listItem?.pos
      ) {
        hoveredBlockRef.current = nextTarget;
        const nodeElement = view.nodeDOM(target.pos) as HTMLElement | null;
        const rect = nodeElement?.getBoundingClientRect();
        const editorRect = editorControlsRef.current?.getBoundingClientRect();
        setDragHandlePos({
          x: Math.max(
            4,
            (rect?.left ?? event.clientX) - (editorRect?.left ?? 0) - 68,
          ),
          y: (rect?.top ?? event.clientY - 10) - (editorRect?.top ?? 0),
        });
      }
      return false;
    },
    [],
  );

  const startNestedDrag = (event: React.DragEvent<HTMLDivElement>) => {
    const hoveredBlock = hoveredBlockRef.current;
    if (!hoveredBlock || !editorInstance || !event.dataTransfer) return;

    const { state, view } = editorInstance;
    const selection = NodeSelection.create(state.doc, hoveredBlock.pos);
    const slice = selection.content();
    const clipboard = view.serializeForClipboard(slice);
    event.dataTransfer.clearData();
    event.dataTransfer.setData("text/html", clipboard.dom.innerHTML);
    event.dataTransfer.setData("text/plain", clipboard.text);
    event.dataTransfer.effectAllowed = "copyMove";

    view.dispatch(state.tr.setSelection(selection));
    (view as typeof view & { dragging: unknown }).dragging = {
      slice: clipboard.slice,
      move: !event.ctrlKey,
    };
  };

  return (
    <>
      <EditorRoot>
        <div ref={editorControlsRef} className="relative">
          {editorInstance && (
            <>
              {!disableWikiLinks && (
                <>
                  <LinkHoverCard editor={editorInstance} disabled={openLink} />
                  <MentionPopup
                    editor={editorInstance}
                    workingSpaceId={workingSpaceId}
                  />
                </>
              )}
              <TableControls editor={editorInstance} />
              {dragHandlePos && (
                <div
                  className="absolute z-50 hidden items-center justify-center lg:flex"
                  style={{ left: dragHandlePos.x, top: dragHandlePos.y }}
                >
                  <Tooltip delayDuration={150} disableHoverableContent>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label="Delete block"
                        className="group p-px flex h-5 w-5 mt-0.5 items-center justify-center text-muted-foreground app-radius-lg opacity-50 transition-colors hover:bg-border"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          deleteTargetNode(editorInstance);
                        }}
                      >
                        <X
                          strokeWidth={2.7}
                          className="h-4 w-4 group-hover:text-destructive"
                        />
                      </button>
                    </TooltipTrigger>

                    <TooltipContent
                      side="left"
                      align="center"
                      className="text-xs font-bold py-0.5 px-1.5"
                    >
                      <p>Delete block</p>
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip delayDuration={150} disableHoverableContent>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label="Insert block below"
                        className="flex p-px h-5 w-5 mt-0.5 items-center justify-center text-muted-foreground app-radius-lg opacity-50 transition-colors hover:bg-border"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          openPlusMenu(event.currentTarget);
                        }}
                      >
                        <Plus strokeWidth={3} className="h-5 w-5 " />
                      </button>
                    </TooltipTrigger>

                    <TooltipContent
                      side="left"
                      align="center"
                      className=" text-xs font-bold py-0.5 px-1.5"
                    >
                      <p> Click to insert block below </p>
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip delayDuration={150} disableHoverableContent>
                    <TooltipTrigger asChild>
                      <div
                        draggable
                        onDragStart={startNestedDrag}
                        className="flex h-5 w-5 cursor-grab items-center justify-center active:cursor-grabbing"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth="3"
                          className="h-5 w-5 opacity-90"
                          stroke={dragHandleColor}
                        >
                          <path
                            d="
                          M9 6
                          a1.25 1.25 0 1 0 0.01 0
                          M15 6
                          a1.25 1.25 0 1 0 0.01 0
                          M9 12
                          a1.25 1.25 0 1 0 0.01 0
                          M15 12
                          a1.25 1.25 0 1 0 0.01 0
                          M9 18
                          a1.25 1.25 0 1 0 0.01 0
                          M15 18
                          a1.25 1.25 0 1 0 0.01 0
                        "
                          />
                        </svg>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent
                      side="left"
                      align="center"
                      className=" text-xs font-bold py-0.5 px-1.5"
                    >
                      <p>Drag</p>
                    </TooltipContent>
                  </Tooltip>
                </div>
              )}
            </>
          )}
          <EditorContent
            initialContent={initialContent}
            extensions={extensions}
            autofocus={true}
            className="advanced-editor-shell relative w-full bg-transparent text-foreground placeholder "
            editorProps={{
              handleDOMEvents: {
                keydown: (_view, event) => handleCommandNavigation(event),
                mousemove: (view, event) =>
                  handleEditorMouseMove(view, event as MouseEvent),
              },
              handleClickOn: (view, _pos, node, nodePos, _event, direct) => {
                if (!direct || node.type.name !== "image") {
                  return false;
                }
                const isImageSelected =
                  view.state.selection.from === nodePos &&
                  view.state.selection.to === nodePos + node.nodeSize;

                if (!isImageSelected || !node.attrs.src) {
                  return false;
                }
                setImagePreviewSrc(node.attrs.src);
                return true;
              },
              handleClick: (_view, _pos, event) => {
                if (!disableWikiLinks) return false;

                const target = event.target;
                if (!(target instanceof Element)) return false;

                const wikiLink = target.closest<HTMLElement>("[data-item-id]");
                if (!wikiLink) return false;

                event.preventDefault();
                return true;
              },
              handlePaste: (view, event) =>
                handleImagePaste(view, event, uploadFn),
              handleDrop: (view, event, _slice, moved) =>
                handleImageDrop(view, event, moved, uploadFn),
              attributes: {
                class:
                  "text-foreground py-6 prose-stone prose-lg dark:prose-invert prose-headings:font-title font-default focus:outline-none w-full",
              },
            }}
            onUpdate={({ editor }) => {
              onUpdate(editor);
            }}
            onCreate={({ editor }) => {
              setEditorInstance(editor);
            }}
            slotAfter={<ImageResizer />}
          >
            <EditorCommand className="z-50 h-auto max-h-[330px] overflow-y-auto app-radius-lg border border-border bg-card px-1 py-1 transition-all scroll-smooth [&::-webkit-scrollbar]:w-[0.4rem] [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent">
              <EditorCommandEmpty className="px-2 text-muted-foreground">
                No results
              </EditorCommandEmpty>
              <EditorCommandList>
                {suggestionItems.map((item: any) => (
                  <EditorCommandItem
                    value={item.title}
                    onCommand={(val) => item.command(val)}
                    className="flex w-full items-center space-x-2.5 app-radius-lg my-1 px-1 py-1 text-left text-sm text-foreground hover:bg-border aria-selected:bg-border"
                    key={item.title}
                  >
                    <div className="flex h-8 w-8 items-center justify-center border border-border app-radius-lg text-muted-foreground">
                      {item.icon}
                    </div>
                    <div>
                      <p className="font-medium text-xs text-foreground">
                        {item.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                  </EditorCommandItem>
                ))}
              </EditorCommandList>
            </EditorCommand>
            <GenerativeMenuSwitch
              editorBubblePlacement={editorBubblePlacement}
              open={openAI}
              onOpenChange={setOpenAI}
            >
              <NodeSelector open={openNode} onOpenChange={handleOpenNode} />
              <Separator orientation="vertical" />
              <LinkSelector open={openLink} onOpenChange={handleOpenLink} />
              <Separator orientation="vertical" />
              <TextButtons />
              <Separator orientation="vertical" />
              <ColorSelector open={openColor} onOpenChange={handleOpenColor} />
            </GenerativeMenuSwitch>
          </EditorContent>
        </div>
      </EditorRoot>
      {!isMobile && (
        <CompactFloatingToC items={items} editor={editorInstance} />
      )}

      {plusMenuOpen && editorInstance && (
        <div
          ref={plusMenuRef}
          style={{
            position: "fixed",
            left: plusMenuPos.x,
            top: plusMenuPos.y,
            zIndex: 60000,
          }}
          className="relative w-64 max-h-[330px] overflow-y-auto app-radius-lg border border-border bg-muted px-1 py-1 shadow-lg scroll-smooth scrollbar-gutter-stable [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent"
        >
          <input
            autoFocus
            type="text"
            placeholder="Search..."
            value={plusSearchQuery}
            onChange={(e) => {
              setPlusSearchQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              const filtered = suggestionItems.filter(
                (item: any) =>
                  item.title
                    .toLowerCase()
                    .includes(plusSearchQuery.toLowerCase()) ||
                  (item.searchTerms ?? []).some((t: string) =>
                    t.includes(plusSearchQuery.toLowerCase()),
                  ),
              );
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(i - 1, 0));
              }
              if (e.key === "Enter") {
                e.preventDefault();
                if (filtered[selectedIndex])
                  executePlusMenuItem(editorInstance, filtered[selectedIndex]);
              }
            }}
            className=" sticky -top-1.5 left-0 w-full px-2 py-1 m-0 text-xs bg-muted border-b border-border app-radius-md text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-0"
          />
          {(() => {
            const filtered = suggestionItems.filter(
              (item: any) =>
                item.title
                  .toLowerCase()
                  .includes(plusSearchQuery.toLowerCase()) ||
                (item.searchTerms ?? []).some((t: string) =>
                  t.includes(plusSearchQuery.toLowerCase()),
                ),
            );
            if (filtered.length === 0) {
              return (
                <p className="px-2 py-2 text-xs text-muted-foreground">
                  No results
                </p>
              );
            }
            return filtered.map((item: any, idx: number) => (
              <button
                key={item.title}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  executePlusMenuItem(editorInstance, item);
                }}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`flex w-full items-center space-x-2.5 app-radius-lg my-0.5 px-1 py-1 text-left text-sm text-foreground transition-colors ${
                  idx === selectedIndex ? "bg-border" : "hover:bg-border"
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-border app-radius-lg text-muted-foreground">
                  {item.icon}
                </div>
                <div>
                  <p className="font-medium text-xs text-foreground">
                    {item.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </button>
            ));
          })()}
        </div>
      )}
      <Dialog
        open={Boolean(imagePreviewSrc)}
        onOpenChange={(open) => {
          if (!open) {
            setImagePreviewSrc(null);
          }
        }}
      >
        <DialogContent className="max-w-5xl border border-border bg-background/96 p-1 shadow-2xl backdrop-blur">
          {imagePreviewSrc && (
            <img
              src={imagePreviewSrc}
              alt="Expanded editor image"
              className="overflow-hidden app-radius-lg border border-border/70 max-h-[80vh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default TailwindAdvancedEditor;
