import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NotePageClient from "./NotePageClient";
import type { Id } from "@/convex/_generated/dataModel";
import { useQuery } from "@/cache/useQuery";
import { useMutation } from "convex/react";
import { useToast } from "@/hooks/use-toast";
import { recordLastVisitedLocation } from "@/lib/last-visited";

vi.mock("@/cache/useQuery", () => ({
  useQuery: vi.fn(),
}));

vi.mock("convex/react", () => ({
  useMutation: vi.fn(),
}));

vi.mock("@/hooks/useNoteWidth", () => ({
  useNoteWidth: () => ({ noteWidth: "false" }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: vi.fn(),
}));

vi.mock("@/lib/last-visited", () => ({
  recordLastVisitedLocation: vi.fn(),
}));

vi.mock("@/lib/notePrefetchCache", () => ({
  cachePrefetchedNote: vi.fn(),
  getPrefetchedNote: vi.fn(() => undefined),
}));

vi.mock("@/components/ui/NoteLoadingSkeletonUI", () => ({
  default: () => <div data-testid="note-loading-skeleton">Loading...</div>,
}));

vi.mock("@/components/advanced-editor", () => ({
  default: ({
    initialContent,
    onUpdate,
  }: {
    initialContent?: unknown;
    onUpdate?: (editor: { getJSON: () => unknown }) => void;
  }) => (
    <div data-testid="advanced-editor">
      <span data-testid="editor-initial-content">
        {initialContent ? JSON.stringify(initialContent) : "empty"}
      </span>
      <button
        type="button"
        onClick={() =>
          onUpdate?.({
            getJSON: () => ({
              type: "doc",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Updated" }] }],
            }),
          })
        }
      >
        Trigger Editor Update
      </button>
    </div>
  ),
}));

vi.mock("@/components/home-components/ItemProperties", () => ({
  ItemPropertiesHoverControls: ({
    status,
    priority,
    onChange,
  }: {
    status?: string;
    priority?: string;
    onChange: (changes: Record<string, unknown>) => void;
  }) => (
    <div data-testid="item-properties">
      <span>{status ?? "no-status"}</span>
      <span>{priority ?? "no-priority"}</span>
      <button
        type="button"
        onClick={() => onChange({ status: "done" })}
      >
        Change Status
      </button>
    </div>
  ),
}));

const mockUseQuery = vi.mocked(useQuery);
const mockUseMutation = vi.mocked(useMutation);
const mockUseToast = vi.mocked(useToast);
const mockRecordLastVisitedLocation = vi.mocked(recordLastVisitedLocation);

const noteId = "note_123" as Id<"documents">;
const baseNote = {
  _id: noteId,
  _creationTime: 1000,
  title: "Test Note",
  body: JSON.stringify({ type: "doc", content: [] }),
  workingSpaceId: "ws_1" as Id<"folders">,
  notesTableId: "tbl_1" as Id<"tables">,
  status: "in_progress",
  priority: "high",
  updatedAt: 2000,
};

describe("NotePageClient", () => {
  const mockUpdateNote = vi.fn();
  const mockToast = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    mockUpdateNote.mockReset();
    mockToast.mockReset();
    mockRecordLastVisitedLocation.mockReset();

    const mutationFn = Object.assign(mockUpdateNote, {
      withOptimisticUpdate: vi.fn(() => mockUpdateNote),
    });
    mockUseMutation.mockReturnValue(mutationFn as unknown as ReturnType<typeof useMutation>);
    mockUseToast.mockReturnValue({ toast: mockToast } as unknown as ReturnType<typeof useToast>);
    window.history.replaceState({}, "", "/home/ws_1/test-note--note_123");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders loading skeleton when note is undefined and no initialNote is provided", () => {
    mockUseQuery.mockReturnValue(undefined);

    render(<NotePageClient noteId={noteId} />);

    expect(screen.getByTestId("note-loading-skeleton")).toBeInTheDocument();
  });

  it("renders note title, properties, and editor when note is loaded", () => {
    mockUseQuery.mockReturnValue(baseNote as ReturnType<typeof useQuery>);

    render(<NotePageClient noteId={noteId} />);

    const titleInput = screen.getByLabelText("note title") as HTMLTextAreaElement;
    expect(titleInput.value).toBe("Test Note");
    expect(screen.getByTestId("item-properties")).toBeInTheDocument();
    expect(screen.getByTestId("advanced-editor")).toBeInTheDocument();
    expect(document.title).toBe("Test Note - oraizive");
    expect(mockRecordLastVisitedLocation).toHaveBeenCalledWith("ws_1", "tbl_1");
  });

  it("debounces title updates and calls updateNote", () => {
    mockUseQuery.mockReturnValue(baseNote as ReturnType<typeof useQuery>);
    const replaceStateSpy = vi.spyOn(window.history, "replaceState");

    render(<NotePageClient noteId={noteId} />);

    const titleInput = screen.getByLabelText("note title");
    fireEvent.change(titleInput, { target: { value: "Renamed Note" } });

    expect(mockUpdateNote).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(mockUpdateNote).toHaveBeenCalledWith({
      _id: noteId,
      title: "Renamed Note",
    });
    expect(replaceStateSpy).toHaveBeenCalled();
  });

  it("shows destructive toast when title is empty or exceeds 60 characters", () => {
    mockUseQuery.mockReturnValue(baseNote as ReturnType<typeof useQuery>);

    render(<NotePageClient noteId={noteId} />);

    const titleInput = screen.getByLabelText("note title");

    fireEvent.change(titleInput, { target: { value: "   " } });
    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Naming failed",
        description: "Title must not be empty.",
        variant: "destructive",
      }),
    );
    expect(mockUpdateNote).not.toHaveBeenCalled();

    fireEvent.change(titleInput, { target: { value: "a".repeat(61) } });
    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Naming failed",
        description: "Title must be 60 characters or less",
        variant: "destructive",
      }),
    );
    expect(mockUpdateNote).not.toHaveBeenCalled();
  });

  it("debounces editor content updates and calls updateNote", () => {
    mockUseQuery.mockReturnValue(baseNote as ReturnType<typeof useQuery>);

    render(<NotePageClient noteId={noteId} />);

    fireEvent.click(screen.getByText("Trigger Editor Update"));

    expect(mockUpdateNote).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(550);
    });

    expect(mockUpdateNote).toHaveBeenCalledWith({
      _id: noteId,
      body: JSON.stringify({
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Updated" }] }],
      }),
    });
  });

  it("updates note properties when ItemPropertiesHoverControls triggers onChange", () => {
    mockUseQuery.mockReturnValue(baseNote as ReturnType<typeof useQuery>);

    render(<NotePageClient noteId={noteId} />);

    fireEvent.click(screen.getByText("Change Status"));

    expect(mockUpdateNote).toHaveBeenCalledWith({
      _id: noteId,
      status: "done",
    });
  });
});
