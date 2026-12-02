import { CompareSnapshots } from "@wailsjs/go/main/App";
import { store } from "@wailsjs/go/models";
import { extractErrorMessage } from "@/services/stockTypeApi";

export interface MetricComparisonItem {
  base: number;
  target: number;
  delta: number;
  ratio: number;
  isPercentage: boolean;
  isDebt: boolean;
}

export interface StockAttributionData {
  baseValue: number;
  targetValue: number;
  valueDelta: number;
  baseCost: number;
  targetCost: number;
  costDelta: number;
  baseProfit: number;
  targetProfit: number;
  profitDelta: number;
  baseRate: number;
  targetRate: number;
  rateDelta: number;
  summary: string;
  tone: "positive" | "warning" | "neutral";
}

export interface ComparisonBarItem {
  label: string;
  base: number;
  target: number;
}

export interface StockDeltaRow {
  displayName: string;
  symbol: string;
  currency: string;
  baseUnits: number;
  targetUnits: number;
  unitsDelta: number;
  unitsStatus: string;
  unitsTone: "positive" | "negative" | "neutral";
  hasBase: boolean;
  hasTarget: boolean;
  baseAvgPrice: number;
  targetAvgPrice: number;
  avgPriceDelta: number;
  baseCurrentPrice: number;
  targetCurrentPrice: number;
  priceDelta: number;
  priceRate: number;
  baseMarketValue: number;
  targetMarketValue: number;
  marketValueDelta: number;
  targetProfit: number;
  targetProfitRate: number;
}

export interface CategoryDeltaRow {
  categoryName: string;
  baseValue: number;
  targetValue: number;
  deltaValue: number;
  deltaRatio: number;
  isNew: boolean;
}

export interface SnapshotComparisonPayload {
  baseDate: string;
  targetDate: string;
  baseUsdRate: number;
  targetUsdRate: number;
  daysSpan: number;
  netWorth: MetricComparisonItem;
  totalAssets: MetricComparisonItem;
  totalDebt: MetricComparisonItem;
  stockProfitRate: MetricComparisonItem;
  stockAssets: MetricComparisonItem;
  stockReturns: MetricComparisonItem;
  liquidityWithoutDebt: MetricComparisonItem;
  liquidityWithoutParentsWithoutDebt: MetricComparisonItem;
  retirement: MetricComparisonItem;
  parentalAssets: MetricComparisonItem;
  parentalReturns: MetricComparisonItem;
  parentalRate: MetricComparisonItem;
  attribution: StockAttributionData;
  chartBars: ComparisonBarItem[];
  stockDeltas: StockDeltaRow[];
  categoryDeltas: CategoryDeltaRow[];
}

function normMetric(m: store.MetricComparison | undefined): MetricComparisonItem {
  return {
    base: Number(m?.base ?? 0),
    target: Number(m?.target ?? 0),
    delta: Number(m?.delta ?? 0),
    ratio: Number(m?.ratio ?? 0),
    isPercentage: Boolean(m?.isPercentage),
    isDebt: Boolean(m?.isDebt),
  };
}

export { extractErrorMessage };

export const comparisonApi = {
  async compare(
    baseDate: string,
    targetDate: string
  ): Promise<SnapshotComparisonPayload> {
    const raw = await CompareSnapshots(baseDate, targetDate);
    const toneRaw = raw?.attribution?.tone;
    const tone: "positive" | "warning" | "neutral" =
      toneRaw === "positive" || toneRaw === "warning" ? toneRaw : "neutral";

    return {
      baseDate: raw?.baseDate ?? baseDate,
      targetDate: raw?.targetDate ?? targetDate,
      baseUsdRate: Number(raw?.baseUsdRate ?? 0),
      targetUsdRate: Number(raw?.targetUsdRate ?? 0),
      daysSpan: Number(raw?.daysSpan ?? 0),
      netWorth: normMetric(raw?.netWorth),
      totalAssets: normMetric(raw?.totalAssets),
      totalDebt: normMetric(raw?.totalDebt),
      stockProfitRate: normMetric(raw?.stockProfitRate),
      stockAssets: normMetric(raw?.stockAssets),
      stockReturns: normMetric(raw?.stockReturns),
      liquidityWithoutDebt: normMetric(raw?.liquidityWithoutDebt),
      liquidityWithoutParentsWithoutDebt: normMetric(
        raw?.liquidityWithoutParentsWithoutDebt
      ),
      retirement: normMetric(raw?.retirement),
      parentalAssets: normMetric(raw?.parentalAssets),
      parentalReturns: normMetric(raw?.parentalReturns),
      parentalRate: normMetric(raw?.parentalRate),
      attribution: {
        baseValue: Number(raw?.attribution?.baseValue ?? 0),
        targetValue: Number(raw?.attribution?.targetValue ?? 0),
        valueDelta: Number(raw?.attribution?.valueDelta ?? 0),
        baseCost: Number(raw?.attribution?.baseCost ?? 0),
        targetCost: Number(raw?.attribution?.targetCost ?? 0),
        costDelta: Number(raw?.attribution?.costDelta ?? 0),
        baseProfit: Number(raw?.attribution?.baseProfit ?? 0),
        targetProfit: Number(raw?.attribution?.targetProfit ?? 0),
        profitDelta: Number(raw?.attribution?.profitDelta ?? 0),
        baseRate: Number(raw?.attribution?.baseRate ?? 0),
        targetRate: Number(raw?.attribution?.targetRate ?? 0),
        rateDelta: Number(raw?.attribution?.rateDelta ?? 0),
        summary: raw?.attribution?.summary ?? "",
        tone,
      },
      chartBars: Array.isArray(raw?.chartBars)
        ? raw.chartBars.map((b) => ({
            label: b.label ?? "",
            base: Number(b.base ?? 0),
            target: Number(b.target ?? 0),
          }))
        : [],
      stockDeltas: Array.isArray(raw?.stockDeltas)
        ? raw.stockDeltas.map((s) => ({
            displayName: s.displayName ?? "",
            symbol: s.symbol ?? "",
            currency: s.currency || "MYR",
            baseUnits: Number(s.baseUnits ?? 0),
            targetUnits: Number(s.targetUnits ?? 0),
            unitsDelta: Number(s.unitsDelta ?? 0),
            unitsStatus: s.unitsStatus ?? "",
            unitsTone:
              s.unitsTone === "positive" || s.unitsTone === "negative"
                ? s.unitsTone
                : "neutral",
            hasBase: Boolean(s.hasBase),
            hasTarget: Boolean(s.hasTarget),
            baseAvgPrice: Number(s.baseAvgPrice ?? 0),
            targetAvgPrice: Number(s.targetAvgPrice ?? 0),
            avgPriceDelta: Number(s.avgPriceDelta ?? 0),
            baseCurrentPrice: Number(s.baseCurrentPrice ?? 0),
            targetCurrentPrice: Number(s.targetCurrentPrice ?? 0),
            priceDelta: Number(s.priceDelta ?? 0),
            priceRate: Number(s.priceRate ?? 0),
            baseMarketValue: Number(s.baseMarketValue ?? 0),
            targetMarketValue: Number(s.targetMarketValue ?? 0),
            marketValueDelta: Number(s.marketValueDelta ?? 0),
            targetProfit: Number(s.targetProfit ?? 0),
            targetProfitRate: Number(s.targetProfitRate ?? 0),
          }))
        : [],
      categoryDeltas: Array.isArray(raw?.categoryDeltas)
        ? raw.categoryDeltas.map((c) => ({
            categoryName: c.categoryName ?? "",
            baseValue: Number(c.baseValue ?? 0),
            targetValue: Number(c.targetValue ?? 0),
            deltaValue: Number(c.deltaValue ?? 0),
            deltaRatio: Number(c.deltaRatio ?? 0),
            isNew: Boolean(c.isNew),
          }))
        : [],
    };
  },
};
