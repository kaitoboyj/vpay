/**
 * Flutterwave server functions (createServerFn RPC bridges).
 * Kept outside the server directory so client code can safely call these
 * functions through TanStack Start's RPC bridge.
 *
 * These functions run on the server but are callable from the client
 * via TanStack Start's RPC bridge.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const FLW_BASE = "https://api.flutterwave.com/v3";

function getSecretKey(): string {
  const key = process.env["FLW_SECRET_KEY"] ?? process.env["FLUTTERWAVE_SECRET_KEY"] ?? "";
  if (!key) throw new Error("Flutterwave secret key is not configured. Set FLW_SECRET_KEY in your environment.");
  return key;
}

export interface NigerianBank {
  id: number;
  code: string;
  name: string;
}

export const getBanks = createServerFn({ method: "GET" }).handler(async () => {
  const key = getSecretKey();
  const res = await fetch(`${FLW_BASE}/banks/NG`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const data = await res.json();
  if (data.status !== "success") throw new Error(data.message ?? "Failed to fetch banks");
  return (data.data ?? []) as NigerianBank[];
});

export const resolveAccount = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    account_number: z.string().min(10).max(10),
    account_bank: z.string().min(1),
  }))
  .handler(async ({ data }) => {
    const key = getSecretKey();
    const res = await fetch(`${FLW_BASE}/accounts/resolve`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (json.status !== "success") throw new Error(json.message ?? "Could not resolve account");
    return { account_name: json.data.account_name as string };
  });

export interface TransferResult {
  id: number;
  status: string;
  reference: string;
  amount: number;
}

export const initiateTransfer = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    account_bank: z.string().min(1),
    account_number: z.string().min(10).max(10),
    amount: z.number().positive(),
    narration: z.string().optional().default("VPay transfer"),
    reference: z.string().optional(),
  }))
  .handler(async ({ data }) => {
    const key = getSecretKey();
    const reference = data.reference ?? `VPAY-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const res = await fetch(`${FLW_BASE}/transfers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        account_bank: data.account_bank,
        account_number: data.account_number,
        amount: data.amount,
        currency: "NGN",
        narration: data.narration,
        reference,
      }),
    });
    const json = await res.json();
    if (json.status !== "success") throw new Error(json.message ?? "Transfer failed");
    const d = json.data;
    return {
      id: d.id as number,
      status: d.status as string,
      reference: d.reference ?? reference,
      amount: data.amount,
    } satisfies TransferResult;
  });

export const getTransferStatus = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.number() }))
  .handler(async ({ data }) => {
    const key = getSecretKey();
    const res = await fetch(`${FLW_BASE}/transfers/${data.id}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    const json = await res.json();
    if (json.status !== "success") throw new Error(json.message ?? "Could not check transfer");
    return { status: json.data.status as string, reference: json.data.reference as string };
  });

export interface VirtualAccount {
  account_number: string;
  bank_name: string;
  order_ref: string;
  flw_ref: string;
}

export const createVirtualAccount = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    email: z.string().email(),
    tx_ref: z.string().min(1),
    firstname: z.string().optional().default("VPay"),
    lastname: z.string().optional().default("User"),
    phonenumber: z.string().optional(),
    bvn: z.string().optional(),
  }))
  .handler(async ({ data }) => {
    const key = getSecretKey();
    const res = await fetch(`${FLW_BASE}/virtual-account-numbers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (json.status !== "success") throw new Error(json.message ?? "Could not create virtual account");
    const d = json.data;
    return {
      account_number: d.account_number as string,
      bank_name: d.bank_name as string,
      order_ref: d.order_ref as string,
      flw_ref: d.flw_ref as string,
    } satisfies VirtualAccount;
  });

export const verifyTransaction = createServerFn({ method: "POST" })
  .inputValidator(z.object({ tx_ref: z.string().min(1) }))
  .handler(async ({ data }) => {
    const key = getSecretKey();
    const res = await fetch(`${FLW_BASE}/transactions/verify?tx_ref=${encodeURIComponent(data.tx_ref)}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    const json = await res.json();
    if (json.status !== "success") throw new Error(json.message ?? "Could not verify transaction");
    return {
      status: json.data.status as string,
      amount: json.data.amount as number,
      currency: json.data.currency as string,
      tx_ref: json.data.tx_ref as string,
    };
  });
