import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import HomePageClient from "./HomePageClient";

globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

globalThis.requestAnimationFrame = (callback) =>
  setTimeout(() => callback(performance.now()), 0) as unknown as number;
globalThis.cancelAnimationFrame = (frame) => clearTimeout(frame);

const mockUseQuery = vi.fn();
const mockCreateFolder = vi.fn();

vi.mock("@/cache/useQuery", () => ({
  useQuery: (...args: any[]) => mockUseQuery(...args),
}));

vi.mock("convex/react", () => ({
  useMutation: () => {
    const fn = (...args: any[]) => mockCreateFolder(...args);
    (fn as any).withOptimisticUpdate = () => fn;
    return fn;
  },
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    users: { viewer: "users:viewer" },
    folders: {
      getRecentFolders: "folders:getRecentFolders",
      createFolder: "folders:createFolder",
    },
    home: {
      getRecentItems: "home:getRecentItems",
      getTaskItems: "home:getTaskItems",
    },
  },
}));

vi.mock("@/components/home-components/FolderNotFound", () => ({
  default: () => <div data-testid="folder-not-found">No folders found</div>,
}));

vi.mock("@/components/home-components/TaskKanbanBoard", () => ({
  default: ({ items, loading }: { items?: any[]; loading?: boolean }) => (
    <div data-testid="task-kanban-board" data-loading={String(Boolean(loading))}>
      {items ? `Tasks: ${items.length}` : "No tasks"}
    </div>
  ),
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

describe("HomePageClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading skeletons when queries are undefined", async () => {
    mockUseQuery.mockReturnValue(undefined);

    render(<HomePageClient />);

    expect(screen.getByText("Your Folders")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /new folder/i })).toBeDisabled();
    expect(await screen.findByTestId("task-kanban-board")).toHaveAttribute(
      "data-loading",
      "true",
    );
  });

  it("renders empty state when there are no folders", async () => {
    mockUseQuery.mockImplementation((queryName: string) => {
      if (queryName === "users:viewer") return { name: "Alex Mercer" };
      if (queryName === "folders:getRecentFolders") return [];
      if (queryName === "home:getRecentItems") return [];
      if (queryName === "home:getTaskItems") return { items: [] };
      return undefined;
    });

    render(<HomePageClient />);

    expect(await screen.findByText(/Hello, Alex M\./i)).toBeInTheDocument();
    expect(screen.getByTestId("folder-not-found")).toBeInTheDocument();
    expect(screen.queryByText("Recent")).not.toBeInTheDocument();
  });

  it("renders workspaces, recent items, and task board when data is loaded", async () => {
    mockUseQuery.mockImplementation((queryName: string) => {
      if (queryName === "users:viewer") return { name: "Alex Mercer" };
      if (queryName === "folders:getRecentFolders") {
        return [
          {
            _id: "folder-1",
            name: "Work Projects",
            slug: "work-projects",
            createdAt: 1000,
            updatedAt: 2000,
          },
        ];
      }
      if (queryName === "home:getRecentItems") {
        return [
          {
            _id: "note-1",
            kind: "note",
            title: "Sprint Notes",
            folderId: "folder-1",
            tableId: "table-1",
            updatedAt: 2000,
          },
        ];
      }
      if (queryName === "home:getTaskItems") {
        return {
          items: [
            {
              _id: "task-1",
              kind: "note",
              title: "Review PR",
              folderId: "folder-1",
              tableId: "table-1",
              updatedAt: 2000,
            },
          ],
        };
      }
      return undefined;
    });

    render(<HomePageClient />);

    expect(screen.getByText("Work Projects")).toBeInTheDocument();
    expect(await screen.findByText("Recent")).toBeInTheDocument();
    expect(await screen.findByText("Sprint Notes")).toBeInTheDocument();
    expect(await screen.findByTestId("task-kanban-board")).toHaveTextContent(
      "Tasks: 1",
    );
  });

  it("calls createFolder mutation when New Folder button is clicked", () => {
    mockUseQuery.mockImplementation((queryName: string) => {
      if (queryName === "users:viewer") return { name: "Alex Mercer" };
      if (queryName === "folders:getRecentFolders") return [];
      if (queryName === "home:getRecentItems") return [];
      if (queryName === "home:getTaskItems") return { items: [] };
      return undefined;
    });

    render(<HomePageClient />);

    const newFolderBtn = screen.getByRole("button", { name: /new folder/i });
    expect(newFolderBtn).not.toBeDisabled();
    fireEvent.click(newFolderBtn);

    expect(mockCreateFolder).toHaveBeenCalledWith({ name: "Untitled" });
  });
});
