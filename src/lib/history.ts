/**
 * Transaction history stored in localStorage.
 * Since database schema changes must go through Lovable, we store
 * transaction records locally for now.
 *
 * Records: bank transfers, swaps, conversions.
 */

const STORAGE_KEY = "vpay_transaction_history";

export type TransactionType = "bank-transfer" | "swap" | "conversion" | "funding";
export type TransactionStatus = "pending" | "success" | "failed";
export type TransactionDirection = "sent" | "received" | "swap";

export interface TransactionRecord {
  id: string;
  type: TransactionType;
  direction: TransactionDirection;
  title: string;
  subtitle: string;
  amount: string;
  status: TransactionStatus;
  timestamp: number;
  reference?: string;
  txSignature?: string;
  tokenSymbol?: string;
}

function loadHistory(): TransactionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as TransactionRecord[];
  } catch {
    return [];
  }
}

function saveHistory(records: TransactionRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, 100)));
  } catch {
    // localStorage might be full or unavailable
  }
}

/** Add a transaction to history. */
export function addTransaction(record: Omit<TransactionRecord, "id" | "timestamp"> & { id?: string; timestamp?: number }): TransactionRecord {
  const full: TransactionRecord = {
    id: record.id ?? `tx-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    timestamp: record.timestamp ?? Date.now(),
    type: record.type,
    direction: record.direction,
    title: record.title,
    subtitle: record.subtitle,
    amount: record.amount,
    status: record.status,
    ...(record.reference !== undefined ? { reference: record.reference } : {}),
    ...(record.txSignature !== undefined ? { txSignature: record.txSignature } : {}),
    ...(record.tokenSymbol !== undefined ? { tokenSymbol: record.tokenSymbol } : {}),
  };

  const records = loadHistory();
  records.unshift(full);
  saveHistory(records);
  return full;
}

/** Get all transactions, sorted by most recent. */
export function getTransactions(): TransactionRecord[] {
  return loadHistory().sort((a, b) => b.timestamp - a.timestamp);
}

/** Update a transaction status by id. */
export function updateTransactionStatus(id: string, status: TransactionStatus): void {
  const records = loadHistory();
  const tx = records.find((r) => r.id === id);
  if (tx) {
    tx.status = status;
    saveHistory(records);
  }
}

/** Clear all transaction history. */
export function clearHistory(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/** Format a timestamp as a relative time string. */
export function formatTimeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (days > 0) return `${days} day${days > 1 ? "s" : ""} ago`;
  if (hours > 0) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  if (mins > 0) return `${mins} min${mins > 1 ? "s" : ""} ago`;
  return "Just now";
}
