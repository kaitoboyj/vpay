import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import {
  deriveTelegramWebhookSecret,
  matchesTelegramWebhookSecret,
} from "@/lib/telegram-webhook-auth.server";

const TELEGRAM_GATEWAY_URL = "https://connector-gateway.lovable.dev/telegram";
const MAX_UPDATE_BYTES = 1_000_000;

const telegramMessageSchema = z
  .object({
    chat: z.object({ id: z.number().int().safe() }).passthrough(),
    from: z.object({ is_bot: z.boolean().optional() }).passthrough().optional(),
    text: z.string().optional(),
  })
  .passthrough();

const telegramUpdateSchema = z
  .object({
    update_id: z.number().int().nonnegative(),
    message: telegramMessageSchema.optional(),
  })
  .passthrough();

const telegramResponseSchema = z
  .object({
    ok: z.boolean(),
    description: z.string().optional(),
  })
  .passthrough();

function replyText(command: string | undefined): string {
  if (command === "start") {
    return "Welcome to VPay. I can share basic bot help only. Try /help. Wallet funding, transfers, and crypto actions are not enabled in Telegram.";
  }

  return "VPay bot commands: /start and /help. Wallet funding, transfers, and crypto actions are not enabled in Telegram.";
}

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const telegramApiKey = process.env["TELEGRAM_API_KEY"];
        const lovableApiKey = process.env["LOVABLE_API_KEY"];

        if (!telegramApiKey || !lovableApiKey) {
          return new Response("Telegram connection is not configured", { status: 503 });
        }

        const providedSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
        const expectedSecret = deriveTelegramWebhookSecret(telegramApiKey);
        if (!matchesTelegramWebhookSecret(providedSecret, expectedSecret)) {
          return new Response("Unauthorized", { status: 401 });
        }

        const rawUpdate = await request.text();
        if (rawUpdate.length > MAX_UPDATE_BYTES) {
          return new Response("Payload too large", { status: 413 });
        }

        let body: unknown;
        try {
          body = JSON.parse(rawUpdate) as unknown;
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }

        const parsedUpdate = telegramUpdateSchema.safeParse(body);
        if (!parsedUpdate.success) {
          return new Response("Invalid Telegram update", { status: 400 });
        }

        const message = parsedUpdate.data.message;
        if (!message?.text || message.from?.is_bot) {
          return Response.json({ ok: true, ignored: true });
        }

        const command = /^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?/i.exec(message.text.trim())?.[1]?.toLowerCase();
        const telegramResponse = await fetch(`${TELEGRAM_GATEWAY_URL}/sendMessage`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${lovableApiKey}`,
            "X-Connection-Api-Key": telegramApiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            chat_id: message.chat.id,
            text: replyText(command),
          }),
        });

        const providerBody = await telegramResponse.text();
        if (!telegramResponse.ok) {
          console.error(`Telegram sendMessage failed [${telegramResponse.status}]: ${providerBody}`);
          return new Response("Telegram delivery failed", { status: 502 });
        }

        let providerResult: unknown;
        try {
          providerResult = JSON.parse(providerBody) as unknown;
        } catch {
          console.error(`Telegram sendMessage returned invalid JSON [${telegramResponse.status}]`);
          return new Response("Telegram delivery failed", { status: 502 });
        }

        const parsedResponse = telegramResponseSchema.safeParse(providerResult);
        if (!parsedResponse.success || !parsedResponse.data.ok) {
          const reason = parsedResponse.success
            ? (parsedResponse.data.description ?? "Telegram reported a delivery failure")
            : "Telegram returned an unexpected response";
          console.error(`Telegram sendMessage failed [${telegramResponse.status}]: ${reason}`);
          return new Response("Telegram delivery failed", { status: 502 });
        }

        return Response.json({ ok: true });
      },
    },
  },
});