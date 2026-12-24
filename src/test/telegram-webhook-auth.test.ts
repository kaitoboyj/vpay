import { describe, expect, it } from "vitest";

import {
  deriveTelegramWebhookSecret,
  matchesTelegramWebhookSecret,
} from "@/lib/telegram-webhook-auth.server";

describe("Telegram webhook authentication", () => {
  it("derives Telegram's configured secret from the connector key", () => {
    expect(deriveTelegramWebhookSecret("test-key")).toBe(
      "mQPnsipiStt0M2rVxe_Ef4v6X43rZ17qNF_-aGFpqts",
    );
  });

  it("accepts only the exact webhook secret", () => {
    expect(matchesTelegramWebhookSecret("shared-value", "shared-value")).toBe(true);
    expect(matchesTelegramWebhookSecret("wrong-value", "shared-value")).toBe(false);
    expect(matchesTelegramWebhookSecret("short", "a-longer-value")).toBe(false);
  });
});