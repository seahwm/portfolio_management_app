import { GetDashboardData } from "@wailsjs/go/main/App";
import { store } from "@wailsjs/go/models";
import { extractErrorMessage } from "@/services/stockTypeApi";

export interface DashboardMetricsData {
  latestDate: string;
  latestUsdRate: number;
  totalAssets: number;
  totalDebt: number;
  netWorth: number;
  stockAssets: number;
  stockAssetsRatio: number;
  stockReturn: number;
  stockProfitRate: number;
  liquidityWithoutDebt: number;
  liquidityWithoutParentsWithoutDebt: number;
  retirementAsset: number;
}

export interface DashboardTrendItem {
  date: string;
  netWorth: number;
  stockAssets: number;
  liquidityWithoutParentsWithoutDebt: number;
  stockReturnRate: number;
  stockReturn: number;
  parentalInvestment: number;
  parentalInvestmentReturnRate: number;
  parentalInvestmentReturn: number;
}

export interface AllocationSliceItem {
  name: string;
  value: number;
  share: number;
}

export interface DashboardPayload {
  hasData: boolean;
  snapshotCount: number;
  metrics: DashboardMetricsData;
  trends: DashboardTrendItem[];
  totalStockValue: number;
  marketAllocation: AllocationSliceItem[];
  styleAllocation: AllocationSliceItem[];
  holdingAllocation: AllocationSliceItem[];
}

function normalizeSlices(
  items: store.AllocationSlice[] | undefined
): AllocationSliceItem[] {
  if (!Array.isArray(items)) return [];
  return items.map((s) => ({
    name: s.name ?? "",
    value: Number(s.value ?? 0),
    share: Number(s.share ?? 0),
  }));
}

export { extractErrorMessage };

export const dashboardApi = {
  async get(): Promise<DashboardPayload> {
    const raw = await GetDashboardData();
    return {
      hasData: Boolean(raw?.hasData),
      snapshotCount: Number(raw?.snapshotCount ?? 0),
      metrics: {
        latestDate: raw?.metrics?.latestDate ?? "",
        latestUsdRate: Number(raw?.metrics?.latestUsdRate ?? 0),
        totalAssets: Number(raw?.metrics?.totalAssets ?? 0),
        totalDebt: Number(raw?.metrics?.totalDebt ?? 0),
        netWorth: Number(raw?.metrics?.netWorth ?? 0),
        stockAssets: Number(raw?.metrics?.stockAssets ?? 0),
        stockAssetsRatio: Number(raw?.metrics?.stockAssetsRatio ?? 0),
        stockReturn: Number(raw?.metrics?.stockReturn ?? 0),
        stockProfitRate: Number(raw?.metrics?.stockProfitRate ?? 0),
        liquidityWithoutDebt: Number(raw?.metrics?.liquidityWithoutDebt ?? 0),
        liquidityWithoutParentsWithoutDebt: Number(
          raw?.metrics?.liquidityWithoutParentsWithoutDebt ?? 0
        ),
        retirementAsset: Number(raw?.metrics?.retirementAsset ?? 0),
      },
      trends: Array.isArray(raw?.trends)
        ? raw.trends.map((t) => ({
            date: t.date ?? "",
            netWorth: Number(t.netWorth ?? 0),
            stockAssets: Number(t.stockAssets ?? 0),
            liquidityWithoutParentsWithoutDebt: Number(
              t.liquidityWithoutParentsWithoutDebt ?? 0
            ),
            stockReturnRate: Number(t.stockReturnRate ?? 0),
            stockReturn: Number(t.stockReturn ?? 0),
            parentalInvestment: Number(t.parentalInvestment ?? 0),
            parentalInvestmentReturnRate: Number(
              t.parentalInvestmentReturnRate ?? 0
            ),
            parentalInvestmentReturn: Number(t.parentalInvestmentReturn ?? 0),
          }))
        : [],
      totalStockValue: Number(raw?.totalStockValue ?? 0),
      marketAllocation: normalizeSlices(raw?.marketAllocation),
      styleAllocation: normalizeSlices(raw?.styleAllocation),
      holdingAllocation: normalizeSlices(raw?.holdingAllocation),
    };
  },
};
