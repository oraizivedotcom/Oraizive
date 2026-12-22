import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import WhiteboardPageClient from "./WhiteboardPageClient";
import type { Id } from "@/convex/_generated/dataModel";

const mockUseQuery = vi.fn();
const mockUpdateWhiteboard = vi.fn();
const mockRecordLastVisitedLocation = vi.fn();
const mockGetPrefetchedWhiteboard = vi.fn();
const mockSerializeAsJSON = vi.fn(() =>
  JSON.stringify({ elements: [{ id: "el-1" }], appState: {} }),
);

vi.mock("next/dynamic", () => ({
  default: () => {
    return function MockExcalidraw(props: {
      theme?: string;
      initialData?: unknown;
      onChange?: (elements: unknown[], appState: unknown, files: unknown) => void;
    }) {
      return (
        <div
          data-testid="excalidraw-mock"
          data-theme={props.theme}
          data-initial={JSON.stringify(props.initialData ?? null)}
        >
          <button
            type="button"
            data-testid="trigger-change"
            onClick={() =>
              props.onChange?.(
                [{ id: "el-1", isDeleted: false }],
                {},
                {},
              )
            }
          >
            Trigger Change
          </button>
        </div>
      );
    };
  },
}));

vi.mock("convex/react", () => ({
  useMutation: () => mockUpdateWhiteboard,
}));

vi.mock("@/cache/useQuery", () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
}));

vi.mock("@/lib/last-visited", () => ({
  recordLastVisitedLocation: (...args: unknown[]) =>
    mockRecordLastVisitedLocation(...args),
}));

vi.mock("@/lib/whiteboardPrefetchCache", () => ({
  getPrefetchedWhiteboard: (...args: unknown[]) =>
    mockGetPrefetchedWhiteboard(...args),
}));

vi.mock("@excalidraw/excalidraw", () => ({
  serializeAsJSON: (...args: Parameters<typeof mockSerializeAsJSON>) =>
    mockSerializeAsJSON(...args),
}));

describe("WhiteboardPageClient", () => {
  const whiteboardId = "wb-1" as Id<"whiteboards">;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseQuery.mockReturnValue(undefined);
    mockGetPrefetchedWhiteboard.mockReturnValue(undefined);
    mockUpdateWhiteboard.mockResolvedValue(undefined);
  });

  it("renders blank canvas surface when whiteboard is undefined (loading)", () => {
    const { container } = render(
      <WhiteboardPageClient whiteboardId={whiteboardId} />,
    );
    expect(container.querySelector(".whiteboard-canvas")).toBeInTheDocument();
    expect(screen.queryByTestId("excalidraw-mock")).not.toBeInTheDocument();
  });

  it("renders Excalidraw with parsed initialData, updates title, and records last visited location", () => {
    const liveBoard = {
      _id: whiteboardId,
      title: "Architecture",
      folderId: "folder-1" as Id<"folders">,
      tableId: "table-1" as Id<"tables">,
      snapshot: JSON.stringify({
        elements: [{ id: "el-1" }],
        appState: { viewBackgroundColor: "#fff", collaborators: [] },
      }),
    };
    mockUseQuery.mockReturnValue(liveBoard);

    render(<WhiteboardPageClient whiteboardId={whiteboardId} />);

    const canvas = screen.getByTestId("excalidraw-mock");
    expect(canvas).toBeInTheDocument();
    expect(canvas).toHaveAttribute("data-theme", "light");
    expect(canvas.getAttribute("data-initial")).toBe(
      JSON.stringify({
        elements: [{ id: "el-1" }],
        appState: { viewBackgroundColor: "#fff" },
      }),
    );
    expect(document.title).toBe("Architecture - oraizive Whiteboard");
    expect(mockRecordLastVisitedLocation).toHaveBeenCalledWith(
      "folder-1",
      "table-1",
    );
  });

  it("handles invalid snapshot JSON gracefully", () => {
    mockUseQuery.mockReturnValue({
      _id: whiteboardId,
      title: "Broken Snapshot",
      snapshot: "{invalid-json",
    });

    render(<WhiteboardPageClient whiteboardId={whiteboardId} />);

    const canvas = screen.getByTestId("excalidraw-mock");
    expect(canvas).toBeInTheDocument();
    expect(canvas.getAttribute("data-initial")).toBe("null");
  });

  it("saves scene on Excalidraw change", async () => {
    mockUseQuery.mockReturnValue({
      _id: whiteboardId,
      title: "Board",
      snapshot: "",
    });

    const { unmount } = render(
      <WhiteboardPageClient whiteboardId={whiteboardId} />,
    );

    fireEvent.click(screen.getByTestId("trigger-change"));
    unmount();

    await waitFor(() => {
      expect(mockUpdateWhiteboard).toHaveBeenCalledWith({
        _id: whiteboardId,
        snapshot: JSON.stringify({ elements: [{ id: "el-1" }], appState: {} }),
        preview: "1 shape",
      });
    });
  });

  it("shows error banner when saving scene fails", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockUpdateWhiteboard.mockRejectedValueOnce(new Error("Save failed"));
    mockUseQuery.mockReturnValue({
      _id: whiteboardId,
      title: "Board",
      snapshot: "",
    });

    render(<WhiteboardPageClient whiteboardId={whiteboardId} />);

    fireEvent.click(screen.getByTestId("trigger-change"));

    await waitFor(
      () => {
        expect(
          screen.getByText(
            "Couldn't save your last change. Check your connection.",
          ),
        ).toBeInTheDocument();
      },
      { timeout: 2000 },
    );

    consoleErrorSpy.mockRestore();
  });
});
