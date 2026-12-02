import {
  AddStockType,
  DeleteStockType,
  GetStockTypes,
  UpdateStockType,
} from "@wailsjs/go/main/App";

export function extractErrorMessage(err: unknown): string {
  if (typeof err === "string" && err.trim().length > 0) {
    return err;
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return "操作失败，请稍后重试";
}

export const stockTypeApi = {
  async list(): Promise<string[]> {
    const items = await GetStockTypes();
    return Array.isArray(items) ? items : [];
  },

  async add(name: string): Promise<string[]> {
    const items = await AddStockType(name);
    return Array.isArray(items) ? items : [];
  },

  async update(oldName: string, newName: string): Promise<string[]> {
    const items = await UpdateStockType(oldName, newName);
    return Array.isArray(items) ? items : [];
  },

  async remove(name: string): Promise<string[]> {
    const items = await DeleteStockType(name);
    return Array.isArray(items) ? items : [];
  },
};
