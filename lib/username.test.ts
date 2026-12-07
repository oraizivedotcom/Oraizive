import { describe, expect, it } from "vitest";
import { deriveBaseUsername, sanitizeUsername } from "./username";

describe("username helpers", () => {
  it("sanitizes display names into DNS-safe subdomain labels", () => {
    expect(sanitizeUsername("Mhammed H")).toBe("mhammed-h");
    expect(sanitizeUsername("  Alice_Smith! 99  ")).toBe("alice-smith-99");
    expect(sanitizeUsername("___")).toBe("user");
    expect(sanitizeUsername("")).toBe("user");
  });

  it("avoids reserved subdomains", () => {
    expect(sanitizeUsername("app")).toBe("app-user");
    expect(sanitizeUsername("WWW")).toBe("www-user");
    expect(sanitizeUsername("api")).toBe("api-user");
  });

  it("derives base username from username, then name, then email prefix", () => {
    expect(
      deriveBaseUsername({ username: "custom", name: "Other", email: "a@b.com" }),
    ).toBe("custom");
    expect(deriveBaseUsername({ name: "Moe H", email: "moe@example.com" })).toBe(
      "moe-h",
    );
    expect(deriveBaseUsername({ email: "john.doe@example.com" })).toBe(
      "john-doe",
    );
  });
});
