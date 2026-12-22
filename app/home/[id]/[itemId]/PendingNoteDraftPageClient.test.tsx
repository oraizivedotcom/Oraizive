import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePathname, useRouter } from "next/navigation";
import PendingNoteDraftPageClient from "./PendingNoteDraftPageClient";
import {
  usePendingNoteDraft,
  usePendingNoteDraftContext,
} from "@/components/home-components/PendingNoteDraftProvider";

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(),
  usePathname: vi.fn(),
}));

vi.mock("@/components/home-components/PendingNoteDraftProvider", () => ({
  usePendingNoteDraft: vi.fn(),
  usePendingNoteDraftContext: vi.fn(),
}));

vi.mock("@/components/home-components/DashboardRouteContext", () => ({
  useDashboardPath: () => (spaceId: string, itemId: string) =>
    `/home/${spaceId}/${itemId}`,
}));

vi.mock("@/hooks/useNoteWidth", () => ({
  useNoteWidth: () => ({ noteWidth: "normal" }),
}));

vi.mock("@/components/advanced-editor", () => ({
  default: () => <div data-testid="advanced-editor" />,
}));

const mockUseRouter = vi.mocked(useRouter);
const mockUsePathname = vi.mocked(usePathname);
const mockUsePendingNoteDraft = vi.mocked(usePendingNoteDraft);
const mockUsePendingNoteDraftContext = vi.mocked(usePendingNoteDraftContext);

describe("PendingNoteDraftPageClient integration", () => {
  const mockReplace = vi.fn();
  const mockUpdateDraft = vi.fn();
  const mockRetryDraft = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseRouter.mockReturnValue({
      replace: mockReplace,
    } as unknown as ReturnType<typeof useRouter>);
    mockUsePathname.mockReturnValue("/home/ws_1/draft-tok_1");
    mockUsePendingNoteDraftContext.mockReturnValue({
      isHydrated: true,
      updateDraft: mockUpdateDraft,
      retryDraft: mockRetryDraft,
    } as unknown as ReturnType<typeof usePendingNoteDraftContext>);
  });

  it("renders nothing before hydration when draft is missing", () => {
    mockUsePendingNoteDraft.mockReturnValue(undefined);
    mockUsePendingNoteDraftContext.mockReturnValue({
      isHydrated: false,
      updateDraft: mockUpdateDraft,
      retryDraft: mockRetryDraft,
    } as unknown as ReturnType<typeof usePendingNoteDraftContext>);

    const { container } = render(<PendingNoteDraftPageClient token="tok_1" />);
    expect(container.firstChild).toBeNull();
  });

  it("renders unavailable message when hydrated and draft does not exist", () => {
    mockUsePendingNoteDraft.mockReturnValue(undefined);

    render(<PendingNoteDraftPageClient token="tok_1" />);
    expect(
      screen.getByText(
        "This draft is no longer available. Go back and create a new note.",
      ),
    ).toBeInTheDocument();
  });

  it("redirects to the created note URL when draft phase becomes ready", () => {
    mockUsePendingNoteDraft.mockReturnValue({
      token: "tok_1",
      workingSpaceId: "ws_1",
      title: "Sprint Plan",
      content: undefined,
      phase: "ready",
      noteId: "doc_42",
    } as unknown as ReturnType<typeof usePendingNoteDraft>);

    render(<PendingNoteDraftPageClient token="tok_1" />);

    expect(mockReplace).toHaveBeenCalledWith("/home/ws_1/sprint-plan-doc_42");
  });

  it("renders editor and updates draft title on input change", () => {
    mockUsePendingNoteDraft.mockReturnValue({
      token: "tok_1",
      workingSpaceId: "ws_1",
      title: "Initial Title",
      content: undefined,
      phase: "creating",
    } as unknown as ReturnType<typeof usePendingNoteDraft>);

    render(<PendingNoteDraftPageClient token="tok_1" />);

    expect(screen.getByTestId("advanced-editor")).toBeInTheDocument();
    const titleInput = screen.getByDisplayValue("Initial Title");
    fireEvent.change(titleInput, { target: { value: "Updated Title" } });

    expect(mockUpdateDraft).toHaveBeenCalledWith("tok_1", {
      title: "Updated Title",
    });
  });
});
