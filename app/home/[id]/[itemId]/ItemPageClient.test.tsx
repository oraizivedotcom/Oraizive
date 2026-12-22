import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ItemPageClient from "./ItemPageClient";
import { useQuery } from "@/cache/useQuery";
import { getPrefetchedWhiteboard } from "@/lib/whiteboardPrefetchCache";

vi.mock("@/cache/useQuery", () => ({
  useQuery: vi.fn(),
}));

vi.mock("@/lib/whiteboardPrefetchCache", () => ({
  getPrefetchedWhiteboard: vi.fn(),
}));

vi.mock("./NotePageClient", () => ({
  default: ({ noteId }: { noteId: string }) => (
    <div data-testid="note-page">{noteId}</div>
  ),
}));

vi.mock("./WhiteboardPageClient", () => ({
  default: ({ whiteboardId }: { whiteboardId: string }) => (
    <div data-testid="whiteboard-page">{whiteboardId}</div>
  ),
}));

vi.mock("./PdfViewerPageClient", () => ({
  default: ({ pdfId }: { pdfId: string }) => (
    <div data-testid="pdf-page">{pdfId}</div>
  ),
}));

vi.mock("./PendingNoteDraftPageClient", () => ({
  default: ({ token }: { token: string }) => (
    <div data-testid="pending-note-draft">{token}</div>
  ),
}));

vi.mock("./PendingWhiteboardDraftPageClient", () => ({
  default: ({ token }: { token: string }) => (
    <div data-testid="pending-whiteboard-draft">{token}</div>
  ),
}));

vi.mock("@/components/ui/NoteLoadingSkeletonUI", () => ({
  default: () => <div data-testid="loading-skeleton" />,
}));

const mockUseQuery = vi.mocked(useQuery);
const mockGetPrefetchedWhiteboard = vi.mocked(getPrefetchedWhiteboard);

describe("ItemPageClient integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPrefetchedWhiteboard.mockReturnValue(undefined);
    mockUseQuery.mockReturnValue(undefined);
  });

  it("renders PendingWhiteboardDraftPageClient for draft-whiteboard- tokens and skips query", () => {
    render(<ItemPageClient rawItemId="draft-whiteboard-abc123" />);

    expect(screen.getByTestId("pending-whiteboard-draft")).toHaveTextContent(
      "abc123",
    );
    expect(mockUseQuery).toHaveBeenCalledWith(expect.anything(), "skip");
  });

  it("renders PendingNoteDraftPageClient for draft- tokens and skips query", () => {
    render(<ItemPageClient rawItemId="draft-xyz789" />);

    expect(screen.getByTestId("pending-note-draft")).toHaveTextContent(
      "xyz789",
    );
    expect(mockUseQuery).toHaveBeenCalledWith(expect.anything(), "skip");
  });

  it("renders WhiteboardPageClient immediately when whiteboard is in prefetch cache", () => {
    mockGetPrefetchedWhiteboard.mockReturnValue({
      _id: "wb_cached_1",
    } as ReturnType<typeof getPrefetchedWhiteboard>);

    render(<ItemPageClient rawItemId="my-board--wb_cached_1" />);

    expect(screen.getByTestId("whiteboard-page")).toHaveTextContent(
      "wb_cached_1",
    );
  });

  it("renders loading skeleton while itemType query is loading", () => {
    mockUseQuery.mockReturnValue(undefined);

    render(<ItemPageClient rawItemId="some-note--doc_123" />);

    expect(screen.getByTestId("loading-skeleton")).toBeInTheDocument();
  });

  it("routes to WhiteboardPageClient when itemType is whiteboard", () => {
    mockUseQuery.mockReturnValue("whiteboard");

    render(<ItemPageClient rawItemId="design-board--wb_456" />);

    expect(screen.getByTestId("whiteboard-page")).toHaveTextContent("wb_456");
  });

  it("routes to PdfViewerPageClient when itemType is pdf", () => {
    mockUseQuery.mockReturnValue("pdf");

    render(<ItemPageClient rawItemId="annual-report--pdf_789" />);

    expect(screen.getByTestId("pdf-page")).toHaveTextContent("pdf_789");
  });

  it("routes to NotePageClient when itemType is document", () => {
    mockUseQuery.mockReturnValue("document");

    render(<ItemPageClient rawItemId="meeting-notes--doc_999" />);

    expect(screen.getByTestId("note-page")).toHaveTextContent("doc_999");
  });
});
