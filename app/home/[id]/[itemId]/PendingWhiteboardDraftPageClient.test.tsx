import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PendingWhiteboardDraftPageClient from "./PendingWhiteboardDraftPageClient";

const mockUpdateDraft = vi.fn();
const mockRetryDraft = vi.fn();
const mockUpdateWhiteboard = vi.fn();
const mockCachePrefetchedWhiteboard = vi.fn();
const mockUseQuery = vi.fn();
const mockUsePendingWhiteboardDraft = vi.fn();
const mockUsePendingWhiteboardDraftContext = vi.fn();
const mockSerializeAsJSON = vi.fn(() => '{"elements":[],"appState":{}}');

vi.mock("next/dynamic", () => ({
  default: () => {
    return function MockExcalidraw(props: {
      theme?: string;
      onChange?: (elements: unknown[], appState: unknown, files: unknown) => void;
    }) {
      return (
        <div data-testid="excalidraw-mock" data-theme={props.theme}>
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

vi.mock("@/components/home-components/PendingWhiteboardDraftProvider", () => ({
  usePendingWhiteboardDraft: (...args: unknown[]) =>
    mockUsePendingWhiteboardDraft(...args),
  usePendingWhiteboardDraftContext: () =>
    mockUsePendingWhiteboardDraftContext(),
}));

vi.mock("@/components/home-components/DashboardRouteContext", () => ({
  useDashboardPath: () => (workingSpaceId: string, slug: string) =>
    `/home/${workingSpaceId}/${slug}`,
}));

vi.mock("@/lib/whiteboardPrefetchCache", () => ({
  cachePrefetchedWhiteboard: (...args: unknown[]) =>
    mockCachePrefetchedWhiteboard(...args),
}));

vi.mock("@excalidraw/excalidraw", () => ({
  serializeAsJSON: (...args: Parameters<typeof mockSerializeAsJSON>) =>
    mockSerializeAsJSON(...args),
}));

describe("PendingWhiteboardDraftPageClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseQuery.mockReturnValue(undefined);
    mockUsePendingWhiteboardDraftContext.mockReturnValue({
      isHydrated: true,
      retryDraft: mockRetryDraft,
      updateDraft: mockUpdateDraft,
    });
  });

  it("renders nothing while unhydrated and draft is missing", () => {
    mockUsePendingWhiteboardDraft.mockReturnValue(undefined);
    mockUsePendingWhiteboardDraftContext.mockReturnValue({
      isHydrated: false,
      retryDraft: mockRetryDraft,
      updateDraft: mockUpdateDraft,
    });

    const { container } = render(
      <PendingWhiteboardDraftPageClient token="draft-1" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders not-found message when hydrated and draft is missing", () => {
    mockUsePendingWhiteboardDraft.mockReturnValue(undefined);

    render(<PendingWhiteboardDraftPageClient token="draft-1" />);
    expect(
      screen.getByText("This whiteboard draft is no longer available."),
    ).toBeInTheDocument();
  });

  it("renders Excalidraw canvas when draft is ready", () => {
    mockUsePendingWhiteboardDraft.mockReturnValue({
      token: "draft-1",
      title: "My Draft",
      workingSpaceId: "ws-1",
      phase: "creating",
    });

    render(<PendingWhiteboardDraftPageClient token="draft-1" />);
    const canvas = screen.getByTestId("excalidraw-mock");
    expect(canvas).toBeInTheDocument();
    expect(canvas).toHaveAttribute("data-theme", "light");
  });

  it("caches synced whiteboard and replaces URL when whiteboardId is resolved", () => {
    const replaceStateSpy = vi.spyOn(window.history, "replaceState");
    const syncedBoard = {
      _id: "wb-123",
      title: "My Draft",
    };
    mockUsePendingWhiteboardDraft.mockReturnValue({
      token: "draft-1",
      title: "My Draft",
      workingSpaceId: "ws-1",
      whiteboardId: "wb-123",
      phase: "ready",
    });
    mockUseQuery.mockReturnValue(syncedBoard);

    render(<PendingWhiteboardDraftPageClient token="draft-1" />);

    expect(mockCachePrefetchedWhiteboard).toHaveBeenCalledWith(syncedBoard);
    expect(replaceStateSpy).toHaveBeenCalledWith(
      {},
      "",
      expect.stringContaining("/home/ws-1/my-draft-wb-123"),
    );
    replaceStateSpy.mockRestore();
  });

  it("renders error banner and calls retryDraft when Retry is clicked", () => {
    mockUsePendingWhiteboardDraft.mockReturnValue({
      token: "draft-1",
      title: "My Draft",
      workingSpaceId: "ws-1",
      phase: "error",
      error: "Network error",
    });

    render(<PendingWhiteboardDraftPageClient token="draft-1" />);

    expect(screen.getByText("Network error")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mockRetryDraft).toHaveBeenCalledWith("draft-1");
  });

  it("updates draft and saves live scene on Excalidraw change", async () => {
    mockUsePendingWhiteboardDraft.mockReturnValue({
      token: "draft-1",
      title: "My Draft",
      workingSpaceId: "ws-1",
      whiteboardId: "wb-123",
      phase: "ready",
    });

    const { unmount } = render(
      <PendingWhiteboardDraftPageClient token="draft-1" />,
    );

    fireEvent.click(screen.getByTestId("trigger-change"));

    await waitFor(() => {
      expect(mockUpdateDraft).toHaveBeenCalledWith(
        "draft-1",
        '{"elements":[],"appState":{}}',
      );
    });

    // Unmount flushes the debounced saveLiveScene
    unmount();

    await waitFor(() => {
      expect(mockUpdateWhiteboard).toHaveBeenCalledWith({
        _id: "wb-123",
        snapshot: '{"elements":[],"appState":{}}',
        preview: "1 shape",
      });
    });
  });
});
