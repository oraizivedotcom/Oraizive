import { ConvexError } from "convex/values";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthUserId } from "@convex-dev/auth/server";
import { createFolder } from "./folders";

vi.mock("@convex-dev/auth/server", () => ({
  getAuthUserId: vi.fn(),
}));

vi.mock("./_generated/server", () => ({
  mutation: (config: unknown) => config,
  query: (config: unknown) => config,
}));

const mockGetAuthUserId = vi.mocked(getAuthUserId);

type FolderHandler = {
  handler: (ctx: unknown, args: { name: string }) => Promise<unknown>;
};

function createMockDb(options?: { existingFolderSlugs?: string[]; existingTableSlugs?: string[] }) {
  const existingFolderSlugs = new Set(options?.existingFolderSlugs ?? []);
  const existingTableSlugs = new Set(options?.existingTableSlugs ?? []);
  const inserted: Array<{ table: string; doc: Record<string, unknown> }> = [];
  let idCounter = 1;

  return {
    inserted,
    db: {
      query: (table: string) => ({
        withIndex: (_indexName: string, cb: (q: { eq: (field: string, value: string) => unknown }) => unknown) => {
          let queriedSlug = "";
          cb({
            eq: (_field: string, value: string) => {
              queriedSlug = value;
              return null;
            },
          });
          return {
            first: async () => {
              if (table === "folders" && existingFolderSlugs.has(queriedSlug)) {
                return { _id: `existing_folder_${queriedSlug}`, slug: queriedSlug };
              }
              if (table === "tables" && existingTableSlugs.has(queriedSlug)) {
                return { _id: `existing_table_${queriedSlug}`, slug: queriedSlug };
              }
              return null;
            },
          };
        },
      }),
      insert: async (table: string, doc: Record<string, unknown>) => {
        const id = `${table}_${idCounter++}`;
        inserted.push({ table, doc });
        return id;
      },
    },
  };
}

describe("convex/folders createFolder integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws ConvexError when user is not authenticated", async () => {
    mockGetAuthUserId.mockResolvedValue(null);
    const { db } = createMockDb();

    await expect(
      (createFolder as unknown as FolderHandler).handler({ db }, { name: "Work" }),
    ).rejects.toThrow(ConvexError);
  });

  it("creates a folder and its default Documents table for an authenticated user", async () => {
    mockGetAuthUserId.mockResolvedValue("user_123" as never);
    const { db, inserted } = createMockDb();

    const folderId = await (createFolder as unknown as FolderHandler).handler(
      { db },
      { name: "Product Notes" },
    );

    expect(folderId).toBe("folders_1");
    expect(inserted).toHaveLength(2);
    expect(inserted[0]).toMatchObject({
      table: "folders",
      doc: {
        name: "Product Notes",
        userId: "user_123",
        slug: "product-notes",
      },
    });
    expect(inserted[1]).toMatchObject({
      table: "tables",
      doc: {
        name: "Documents",
        slug: "documents-product-notes",
      },
    });
  });

  it("appends a numeric suffix when the folder slug already exists", async () => {
    mockGetAuthUserId.mockResolvedValue("user_123" as never);
    const { db, inserted } = createMockDb({
      existingFolderSlugs: ["inbox", "inbox-1"],
    });

    await (createFolder as unknown as FolderHandler).handler(
      { db },
      { name: "Inbox" },
    );

    expect(inserted[0]).toMatchObject({
      table: "folders",
      doc: {
        name: "Inbox",
        slug: "inbox-2",
      },
    });
    expect(inserted[1]).toMatchObject({
      table: "tables",
      doc: {
        slug: "documents-inbox-2",
      },
    });
  });
});
