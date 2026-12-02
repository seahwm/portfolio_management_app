import {
  AddAssetStock,
  AddSnapshot,
  AddSnapshotAsset,
  DeleteAssetStock,
  DeleteSnapshot,
  DeleteSnapshotAsset,
  GetSnapshots,
  ImportMoomooAsset,
  UpdateAssetStock,
  UpdateSnapshotAsset,
  UpdateSnapshotMeta,
} from "@wailsjs/go/main/App";
import { store } from "@wailsjs/go/models";
import { extractErrorMessage } from "@/services/stockTypeApi";

export interface SnapshotSummary {
  totalWorth: number;
  totalLiability: number;
  totalNetWorth: number;
  stockAssets: number;
  stockReturn: number;
  stockProfitRate: number;
}

export interface SnapshotStock {
  name: string;
  symbol: string;
  stockType: string;
  units: number;
  avgPrice: number;
  currentPrice: number;
  dividendYield: number;
  accumulatedProfit: number;
  currency: string;
  remark: string;
}

export interface SnapshotAsset {
  name: string;
  type: string;
  cost: number;
  value: number;
  currency: string;
  remark: string;
  remarkOnly: boolean;
  stockCount: number;
  stocks: SnapshotStock[];
}

export interface SnapshotAssetInput {
  name: string;
  type: string;
  cost: number;
  value: number;
  currency: string;
  remark: string;
  remarkOnly: boolean;
}

export interface SnapshotRecord {
  date: string;
  usdRate: number;
  assets: SnapshotAsset[];
  summary: SnapshotSummary;
}

function normalizeStock(s: store.StockItem): SnapshotStock {
  return {
    name: s.name ?? "",
    symbol: s.symbol ?? "",
    stockType: s.stockType ?? "",
    units: Number(s.units ?? 0),
    avgPrice: Number(s.avgPrice ?? 0),
    currentPrice: Number(s.currentPrice ?? 0),
    dividendYield: Number(s.dividendYield ?? 0),
    accumulatedProfit: Number(s.accumulatedProfit ?? 0),
    currency: s.currency || "MYR",
    remark: s.remark ?? "",
  };
}

function normalizeSnapshot(item: store.SnapshotItem): SnapshotRecord {
  return {
    date: item.date ?? "",
    usdRate: Number(item.usdRate ?? 0),
    assets: Array.isArray(item.assets)
      ? item.assets.map((a) => {
          const stocks = Array.isArray(a.stocks)
            ? a.stocks.map(normalizeStock)
            : [];
          return {
            name: a.name ?? "",
            type: a.type ?? "",
            cost: Number(a.cost ?? 0),
            value: Number(a.value ?? 0),
            currency: a.currency || "MYR",
            remark: a.remark ?? "",
            remarkOnly: Boolean(a.remarkOnly),
            stockCount: Number(a.stockCount ?? stocks.length),
            stocks,
          };
        })
      : [],
    summary: {
      totalWorth: Number(item.summary?.totalWorth ?? 0),
      totalLiability: Number(item.summary?.totalLiability ?? 0),
      totalNetWorth: Number(item.summary?.totalNetWorth ?? 0),
      stockAssets: Number(item.summary?.stockAssets ?? 0),
      stockReturn: Number(item.summary?.stockReturn ?? 0),
      stockProfitRate: Number(item.summary?.stockProfitRate ?? 0),
    },
  };
}

function toAssetInput(input: SnapshotAssetInput): store.AssetInput {
  return store.AssetInput.createFrom({
    name: input.name,
    type: input.type,
    cost: input.cost,
    value: input.value,
    currency: input.currency,
    remark: input.remark,
    remarkOnly: input.remarkOnly,
  });
}

function toStockModel(input: SnapshotStock): store.StockItem {
  return store.StockItem.createFrom({
    name: input.name,
    symbol: input.symbol,
    stockType: input.stockType,
    units: input.units,
    avgPrice: input.avgPrice,
    currentPrice: input.currentPrice,
    dividendYield: input.dividendYield,
    accumulatedProfit: input.accumulatedProfit,
    currency: input.currency,
    remark: input.remark,
  });
}

export function formatMoney(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatLongDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    return dateStr;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return `${year}年${month}月${day}日`;
}

export function formatRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) {
    return "0";
  }
  return Number(rate.toFixed(6)).toString();
}

export function formatUnits(units: number): string {
  if (!Number.isFinite(units)) return "0";
  return Number(units.toFixed(6)).toString();
}

export { extractErrorMessage };

export const snapshotApi = {
  async list(): Promise<SnapshotRecord[]> {
    const items = await GetSnapshots();
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },

  async add(date: string, usdRate: number): Promise<SnapshotRecord[]> {
    const items = await AddSnapshot(date, usdRate);
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },

  async updateMeta(
    oldDate: string,
    newDate: string,
    usdRate: number
  ): Promise<SnapshotRecord[]> {
    const items = await UpdateSnapshotMeta(oldDate, newDate, usdRate);
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },

  async remove(date: string): Promise<SnapshotRecord[]> {
    const items = await DeleteSnapshot(date);
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },

  async addAsset(
    snapshotDate: string,
    input: SnapshotAssetInput
  ): Promise<SnapshotRecord[]> {
    const items = await AddSnapshotAsset(snapshotDate, toAssetInput(input));
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },

  async updateAsset(
    snapshotDate: string,
    assetIndex: number,
    input: SnapshotAssetInput
  ): Promise<SnapshotRecord[]> {
    const items = await UpdateSnapshotAsset(
      snapshotDate,
      assetIndex,
      toAssetInput(input)
    );
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },

  async removeAsset(
    snapshotDate: string,
    assetIndex: number
  ): Promise<SnapshotRecord[]> {
    const items = await DeleteSnapshotAsset(snapshotDate, assetIndex);
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },

  async addStock(
    snapshotDate: string,
    assetIndex: number,
    stock: SnapshotStock
  ): Promise<SnapshotRecord[]> {
    const items = await AddAssetStock(
      snapshotDate,
      assetIndex,
      toStockModel(stock)
    );
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },

  async updateStock(
    snapshotDate: string,
    assetIndex: number,
    stockIndex: number,
    stock: SnapshotStock
  ): Promise<SnapshotRecord[]> {
    const items = await UpdateAssetStock(
      snapshotDate,
      assetIndex,
      stockIndex,
      toStockModel(stock)
    );
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },

  async removeStock(
    snapshotDate: string,
    assetIndex: number,
    stockIndex: number
  ): Promise<SnapshotRecord[]> {
    const items = await DeleteAssetStock(snapshotDate, assetIndex, stockIndex);
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },

  async importMoomoo(snapshotDate: string): Promise<SnapshotRecord[]> {
    const items = await ImportMoomooAsset(snapshotDate);
    return Array.isArray(items) ? items.map(normalizeSnapshot) : [];
  },
};
