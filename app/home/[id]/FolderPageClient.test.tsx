import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import FolderPageClient from "./FolderPageClient";

globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const mockUseQuery = vi.fn();
const mockUsePaginatedQuery = vi.fn();
const mockMutationFn = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("react-responsive", () => ({
  useMediaQuery: () => false,
}));

vi.mock("@/cache/useQuery", () => ({
  useQuery: (...args: any[]) => mockUseQuery(...args),
}));

vi.mock("@/cache/usePaginatedQuery", () => ({
  usePaginatedQuery: (...args: any[]) => mockUsePaginatedQuery(...args),
}));

vi.mock("convex/react", () => ({
  useMutation: () => {
    const fn = (...args: any[]) => mockMutationFn(...args);
    (fn as any).withOptimisticUpdate = () => fn;
    return fn;
  },
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    folders: {
      getFolderById: "folders:getFolderById",
      getRecentFolders: "folders:getRecentFolders",
      updateFolder: "folders:updateFolder",
    },
    tables: {
      getTables: "tables:getTables",
      updateTable: "tables:updateTable",
      deleteTable: "tables:deleteTable",
    },
    documents: {
      getNotesByTableId: "documents:getNotesByTableId",
      updateNote: "documents:updateNote",
      deleteNote: "documents:deleteNote",
    },
    pdfs: {
      getPdfs: "pdfs:getPdfs",
      getPdfsByTableId: "pdfs:getPdfsByTableId",
    },
    links: {
      getLinks: "links:getLinks",
      getLinksByTableId: "links:getLinksByTableId",
    },
    whiteboards: {
      getWhiteboards: "whiteboards:getWhiteboards",
      getWhiteboardsByTableId: "whiteboards:getWhiteboardsByTableId",
    },
  },
}));

vi.mock("@/components/home-components/CreateTableBtn", () => ({
  default: () => <button type="button">New Table</button>,
}));

vi.mock("@/components/home-components/CreateNoteBtn", () => ({
  default: () => <button type="button">New Note</button>,
}));

vi.mock("@/components/home-components/TablesNotFound", () => ({
  default: () => <div data-testid="tables-not-found">No tables found</div>,
}));

vi.mock("@/components/IntentPrefetchLink", () => ({
  default: ({ children, href, prefetchNoteId: _prefetchNoteId, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/home-components/HomePaneDrawer", () => ({
  useHomePane: () => ({
    openPane: vi.fn(),
    closePane: vi.fn(),
    isOpen: false,
  }),
}));

vi.mock("@/components/home-components/DashboardRouteContext", () => ({
  useDashboardPath: () => (path: string) => path,
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/components/home-components/ItemContextMenu", () => ({
  default: ({ children }: any) => <>{children}</>,
}));

vi.mock("@/components/home-components/ItemSettingsMenu", () => ({
  default: () => null,
  ItemSettingsKind: {},
}));

vi.mock("@/components/home-components/ItemProperties", () => ({
  ItemPropertiesBadges: () => null,
}));

vi.mock("@/components/ui/tooltip", () => ({
  Tooltip: ({ children }: any) => <>{children}</>,
  TooltipTrigger: ({ children }: any) => <>{children}</>,
  TooltipContent: ({ children }: any) => <>{children}</>,
}));

vi.mock("@/lib/last-visited", () => ({
  recordLastVisitedLocation: vi.fn(),
  getLastVisitedTableForFolder: () => null,
}));

describe("FolderPageClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mockUsePaginatedQuery.mockReturnValue({
      results: [],
      status: "Exhausted",
      loadMore: vi.fn(),
      isLoading: false,
    });
  });

  it("renders loading skeletons when folder and tables are undefined", () => {
    mockUseQuery.mockReturnValue(undefined);

    render(<FolderPageClient workingSpaceId={"folder-loading" as any} />);

    expect(screen.queryByTestId("tables-not-found")).not.toBeInTheDocument();
  });

  it("renders TablesNotFound when folder has no tables", () => {
    mockUseQuery.mockImplementation((queryName: string) => {
      if (queryName === "folders:getFolderById") {
        return { _id: "folder-empty", name: "Empty Folder", slug: "empty-folder" };
      }
      if (queryName === "tables:getTables") {
        return [];
      }
      return undefined;
    });

    render(<FolderPageClient workingSpaceId={"folder-empty" as any} />);

    expect(screen.getByText("Empty Folder")).toBeInTheDocument();
    expect(screen.getByTestId("tables-not-found")).toBeInTheDocument();
  });

  it("renders folder, table tabs, and paginated note items", () => {
    mockUseQuery.mockImplementation((queryName: string) => {
      if (queryName === "folders:getFolderById") {
        return { _id: "folder-1", name: "Design Docs", slug: "design-docs" };
      }
      if (queryName === "tables:getTables") {
        return [{ _id: "table-1", name: "Specs", slug: "specs", folderId: "folder-1" }];
      }
      return undefined;
    });

    mockUsePaginatedQuery.mockImplementation((queryName: string) => {
      if (queryName === "documents:getNotesByTableId") {
        return {
          results: [
            {
              _id: "note-1",
              title: "Architecture RFC",
              body: "",
              createdAt: 1000,
              updatedAt: 2000,
              tablesId: "table-1",
              folderId: "folder-1",
            },
            {
              _id: "note-2",
              title: "Meeting Summary",
              body: "",
              createdAt: 1000,
              updatedAt: 2000,
              tablesId: "table-1",
              folderId: "folder-1",
            },
          ],
          status: "Exhausted",
          loadMore: vi.fn(),
          isLoading: false,
        };
      }
      return {
        results: [],
        status: "Exhausted",
        loadMore: vi.fn(),
        isLoading: false,
      };
    });

    render(<FolderPageClient workingSpaceId={"folder-1" as any} />);

    expect(screen.getByText("Design Docs")).toBeInTheDocument();
    expect(screen.getByText("Specs")).toBeInTheDocument();
    expect(screen.getByText("Architecture RFC")).toBeInTheDocument();
    expect(screen.getByText("Meeting Summary")).toBeInTheDocument();
  });

  it("filters items by search query and switches to calendar view", () => {
    mockUseQuery.mockImplementation((queryName: string) => {
      if (queryName === "folders:getFolderById") {
        return { _id: "folder-1", name: "Design Docs", slug: "design-docs" };
      }
      if (queryName === "tables:getTables") {
        return [{ _id: "table-1", name: "Specs", slug: "specs", folderId: "folder-1" }];
      }
      return undefined;
    });

    mockUsePaginatedQuery.mockImplementation((queryName: string) => {
      if (queryName === "documents:getNotesByTableId") {
        return {
          results: [
            {
              _id: "note-1",
              title: "Architecture RFC",
              body: "",
              createdAt: 1000,
              updatedAt: 2000,
              tablesId: "table-1",
              folderId: "folder-1",
            },
            {
              _id: "note-2",
              title: "Meeting Summary",
              body: "",
              createdAt: 1000,
              updatedAt: 2000,
              tablesId: "table-1",
              folderId: "folder-1",
            },
          ],
          status: "Exhausted",
          loadMore: vi.fn(),
          isLoading: false,
        };
      }
      return {
        results: [],
        status: "Exhausted",
        loadMore: vi.fn(),
        isLoading: false,
      };
    });

    render(<FolderPageClient workingSpaceId={"folder-1" as any} />);

    const searchInput = screen.getByPlaceholderText(/search/i);
    fireEvent.change(searchInput, { target: { value: "Architecture" } });

    expect(screen.queryByText("Meeting Summary")).not.toBeInTheDocument();

    const calendarBtn = screen.getByRole("button", { name: "calendar-view" });
    fireEvent.click(calendarBtn);
    expect(localStorage.getItem("oraizive_view_mode")).toBe("calendar");
  });
});
