import {
  AddStockMapping,
  DeleteStockMapping,
  GetStockMappings,
  SyncStockMappings,
  UpdateStockMapping,
} from "@wailsjs/go/main/App";
import { store } from "@wailsjs/go/models";
import { extractErrorMessage } from "@/services/stockTypeApi";

export interface StockMappingItem {
  symbol: string;
  alias: string;
  stockType: string;
}

export interface SyncStockMappingsResponse {
  addedCount: number;
  mappings: StockMappingItem[];
}

function normalizeMapping(item: store.StockMapping): StockMappingItem {
  return {
    symbol: item.symbol ?? "",
    alias: item.alias ?? "",
    stockType: item.stockType ?? "",
  };
}

function toWailsMapping(item: StockMappingItem): store.StockMapping {
  return store.StockMapping.createFrom({
    symbol: item.symbol,
    alias: item.alias,
    stockType: item.stockType,
  });
}

export { extractErrorMessage };

export const stockMappingApi = {
  async list(): Promise<StockMappingItem[]> {
    const items = await GetStockMappings();
    return Array.isArray(items) ? items.map(normalizeMapping) : [];
  },

  async add(item: StockMappingItem): Promise<StockMappingItem[]> {
    const items = await AddStockMapping(toWailsMapping(item));
    return Array.isArray(items) ? items.map(normalizeMapping) : [];
  },

  async update(
    oldSymbol: string,
    item: StockMappingItem
  ): Promise<StockMappingItem[]> {
    const items = await UpdateStockMapping(oldSymbol, toWailsMapping(item));
    return Array.isArray(items) ? items.map(normalizeMapping) : [];
  },

  async remove(symbol: string): Promise<StockMappingItem[]> {
    const items = await DeleteStockMapping(symbol);
    return Array.isArray(items) ? items.map(normalizeMapping) : [];
  },

  async sync(): Promise<SyncStockMappingsResponse> {
    const res = await SyncStockMappings();
    return {
      addedCount: Number(res?.addedCount ?? 0),
      mappings: Array.isArray(res?.mappings)
        ? res.mappings.map(normalizeMapping)
        : [],
    };
  },
};
