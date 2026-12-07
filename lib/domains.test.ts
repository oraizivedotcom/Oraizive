import { describe, expect, it } from "vitest";
import {
  buildDashboardPath,
  getAppUrl,
  getDashboardSegments,
  getPublicDocumentUrl,
  isAppHost,
  isStrictProductionApexHost,
  parseHost,
} from "./domains";

describe("domain and route helpers", () => {
  it("classifies apex, app, and user hosts across prod and localhost", () => {
    expect(parseHost("oraizive.com").type).toBe("apex");
    expect(parseHost("www.oraizive.com").type).toBe("apex");
    expect(parseHost("app.oraizive.com").type).toBe("app");
    expect(parseHost("mhammed.oraizive.com")).toMatchObject({
      type: "user",
      username: "mhammed",
    });

    expect(parseHost("localhost:3000").type).toBe("apex");
    expect(parseHost("app.localhost:3000").type).toBe("app");
    expect(parseHost("alice.localhost:3000")).toMatchObject({
      type: "user",
      username: "alice",
    });
    expect(parseHost("oraizive-preview.vercel.app").type).toBe("apex");
  });

  it("identifies strict production apex and app hosts", () => {
    expect(isStrictProductionApexHost("oraizive.com")).toBe(true);
    expect(isStrictProductionApexHost("www.oraizive.com")).toBe(true);
    expect(isStrictProductionApexHost("app.oraizive.com")).toBe(false);
    expect(isStrictProductionApexHost("localhost:3000")).toBe(false);

    expect(isAppHost("app.oraizive.com")).toBe(true);
    expect(isAppHost("app.localhost:3000")).toBe(true);
    expect(isAppHost("oraizive.com")).toBe(false);
  });

  it("builds app and public document URLs for prod and localhost", () => {
    expect(getAppUrl("/", "oraizive.com")).toBe("https://app.oraizive.com/");
    expect(getAppUrl("/", "localhost:3000")).toBe("http://app.localhost:3000/");

    expect(getPublicDocumentUrl("Mhammed H", "doc123", "app.oraizive.com")).toBe(
      "https://mhammed-h.oraizive.com/public/document/doc123",
    );
    expect(
      getPublicDocumentUrl("alice", "doc123", "app.localhost:3000"),
    ).toBe("http://alice.localhost:3000/public/document/doc123");
  });

  it("normalizes dashboard segments and paths", () => {
    expect(getDashboardSegments("/home")).toEqual([]);
    expect(getDashboardSegments("/")).toEqual([]);
    expect(getDashboardSegments("/home/f1/n1")).toEqual(["f1", "n1"]);
    expect(getDashboardSegments("/f1/n1")).toEqual(["f1", "n1"]);

    expect(buildDashboardPath(true)).toBe("/");
    expect(buildDashboardPath(true, "f1", "n1")).toBe("/f1/n1");
    expect(buildDashboardPath(false)).toBe("/home");
    expect(buildDashboardPath(false, "f1", "n1")).toBe("/home/f1/n1");
  });
});
