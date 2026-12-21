export type NigerianBank = { id: number; code: string; name: string };

export interface TransferResult {
  id: number;
  status: string;
  reference: string;
  amount: number;
}

export interface VirtualAccount {
  account_number: string;
  bank_name: string;
  order_ref: string;
  flw_ref: string;
}
