import { describe, expect, it, vi } from "vitest";
import type { ConvexReactClient } from "convex/react";
import {
  getPrefetchedNote,
  prefetchNote,
  type PrefetchedNote,
} from "./notePrefetchCache";

describe("note prefetch cache", () => {
  it("deduplicates concurrent fetches and reuses the fetched note", async () => {
    const noteId = `prefetch-test-${crypto.randomUUID()}`;
    const note = { _id: noteId } as unknown as PrefetchedNote;
    const query = vi.fn().mockResolvedValue(note);
    const convex = { query } as unknown as ConvexReactClient;

    const firstRequest = prefetchNote(convex, noteId);
    const secondRequest = prefetchNote(convex, noteId);

    expect(firstRequest).toBe(secondRequest);
    await Promise.all([firstRequest, secondRequest]);

    expect(query).toHaveBeenCalledTimes(1);
    expect(getPrefetchedNote(noteId)).toBe(note);
    await prefetchNote(convex, noteId);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("fetches a note again after its prefetch cache entry expires", async () => {
    vi.useFakeTimers();
    const noteId = `prefetch-expiry-test-${crypto.randomUUID()}`;
    const firstNote = { _id: noteId } as unknown as PrefetchedNote;
    const refreshedNote = { _id: noteId } as unknown as PrefetchedNote;
    const query = vi
      .fn()
      .mockResolvedValueOnce(firstNote)
      .mockResolvedValueOnce(refreshedNote);
    const convex = { query } as unknown as ConvexReactClient;

    try {
      await prefetchNote(convex, noteId);
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      await prefetchNote(convex, noteId);

      expect(query).toHaveBeenCalledTimes(2);
      expect(getPrefetchedNote(noteId)).toBe(refreshedNote);
    } finally {
      vi.useRealTimers();
    }
  });
});
