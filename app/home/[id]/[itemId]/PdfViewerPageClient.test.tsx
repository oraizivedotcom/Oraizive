import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PdfViewerPageClient, { PageNavigator } from "./PdfViewerPageClient";
import { usePdf, usePdfJump } from "@anaralabs/lector";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useQuery } from "@/cache/useQuery";
import { recordLastVisitedLocation } from "@/lib/last-visited";
import type { Id } from "@/convex/_generated/dataModel";

vi.mock("@anaralabs/lector", () => ({
  usePdf: vi.fn(),
  usePdfJump: vi.fn(),
  Root: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Pages: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Page: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CanvasLayer: () => <div />,
  TextLayer: () => <div />,
  HighlightLayer: () => <div />,
  AnnotationHighlightLayer: () => <div />,
  AnnotationsStoreProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Search: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Thumbnail: () => <div />,
  useAnnotations: vi.fn(() => []),
  usePdfSelection: vi.fn(() => null),
  useSearch: vi.fn(() => ({
    searchResults: { exactMatches: [], fuzzyMatches: [] },
    search: vi.fn(),
  })),
  calculateHighlightRects: vi.fn(() => []),
}));

vi.mock("@/cache/useQuery", () => ({
  useQuery: vi.fn(),
}));

vi.mock("convex/react", () => ({
  useMutation: vi.fn(() => vi.fn()),
}));

vi.mock("@/lib/last-visited", () => ({
  recordLastVisitedLocation: vi.fn(),
}));

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
}));

vi.mock("pdfjs-dist/web/pdf_viewer.css", () => ({}));

const mockUsePdf = vi.mocked(usePdf);
const mockUsePdfJump = vi.mocked(usePdfJump);
const mockUseQuery = vi.mocked(useQuery);
const mockRecordLastVisitedLocation = vi.mocked(recordLastVisitedLocation);

describe("PageNavigator", () => {
  beforeEach(() => {
    mockUsePdf.mockImplementation((selector) =>
      selector({
        pdfDocumentProxy: { numPages: 12 } as PDFDocumentProxy,
        currentPage: 3,
      } as Parameters<Parameters<typeof usePdf>[0]>[0]),
    );
    mockUsePdfJump.mockReturnValue({
      jumpToPage: vi.fn(),
      jumpToOffset: vi.fn(),
      jumpToHighlightRects: vi.fn(),
      scrollToHighlightRects: vi.fn(),
    });
  });

  it("keeps the current page input editable while the user is typing", () => {
    render(<PageNavigator />);

    const input = screen.getByLabelText("current-page-input");
    fireEvent.change(input, { target: { value: "7" } });

    expect((input as HTMLInputElement).value).toBe("7");
  });
});

describe("PdfViewerPageClient", () => {
  const pdfId = "pdf_123" as Id<"pdfs">;

  beforeEach(() => {
    mockRecordLastVisitedLocation.mockReset();
  });

  it("renders loading placeholder when pdf is undefined", () => {
    mockUseQuery.mockReturnValue(undefined);

    const { container } = render(<PdfViewerPageClient pdfId={pdfId} />);

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("renders unavailable message when pdf has no fileUrl", () => {
    mockUseQuery.mockReturnValue({
      _id: pdfId,
      _creationTime: 1000,
      title: "Broken PDF",
      fileUrl: null,
    } as unknown as ReturnType<typeof useQuery>);

    render(<PdfViewerPageClient pdfId={pdfId} />);

    expect(screen.getByText("PDF unavailable")).toBeInTheDocument();
    expect(
      screen.getByText("We couldn't generate a view link for this PDF."),
    ).toBeInTheDocument();
  });

  it("sets document title and records last visited location when pdf is loaded", () => {
    mockUseQuery.mockReturnValue({
      _id: pdfId,
      _creationTime: 1000,
      title: "Research Paper",
      fileUrl: "https://example.com/paper.pdf",
      workingSpaceId: "ws_1" as Id<"folders">,
      notesTableId: "tbl_1" as Id<"tables">,
    } as unknown as ReturnType<typeof useQuery>);

    render(<PdfViewerPageClient pdfId={pdfId} />);

    expect(document.title).toBe("Research Paper - oraizive PDF");
    expect(mockRecordLastVisitedLocation).toHaveBeenCalledWith("ws_1", "tbl_1");
  });
});
