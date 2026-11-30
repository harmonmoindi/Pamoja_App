import { api, type Page } from "@/lib/apiClient";

export interface InventoryItem {
  id: number;
  reference: string | null;
  organizationId: number;
  name: string;
  category: string;
  county: string;
  quantity: number;
  unit: string;
  minimum: number;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryInput {
  name: string;
  category: string;
  county: string;
  quantity: number;
  unit: string;
  minimum: number;
}

export const listInventory = (page = 1, perPage = 100) =>
  api<Page<InventoryItem>>("/inventory", { params: { page, perPage } });

export const createInventory = (data: InventoryInput) =>
  api<{ item: InventoryItem }>("/inventory", { method: "POST", body: data });

export const updateInventory = (id: number, data: Partial<InventoryInput>) =>
  api<{ item: InventoryItem }>(`/inventory/${id}`, { method: "PATCH", body: data });
