import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Banknote,
  Calendar,
  CreditCard,
  Globe,
  Landmark,
  Layers,
  Loader2,
  PieChart as PieChartIcon,
  PiggyBank,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  dashboardApi,
  extractErrorMessage,
  type AllocationSliceItem,
  type DashboardPayload,
} from "@/services/dashboardApi";
import {
  formatLongDate,
  formatMoney,
  formatRate,
} from "@/services/snapshotApi";

type TrendMetricKey =
  | "netWorth"
  | "stockAssets"
  | "liquidity"
  | "stockReturnRate"
  | "parentalInvestment"
  | "parentalReturnRate";

type HoldingsLimit = 0 | 5 | 10;

interface TrendOption {
  key: TrendMetricKey;
  label: string;
  color: string;
  isPercentage: boolean;
}

const TREND_OPTIONS: TrendOption[] = [
  {
    key: "netWorth",
    label: "净资产 (Net Worth)",
    color: "#2563eb",
    isPercentage: false,
  },
  {
    key: "stockAssets",
    label: "股票资产 (Stock Assets)",
    color: "#7c3aed",
    isPercentage: false,
  },
  {
    key: "liquidity",
    label: "流动资产 (无父母/无债务)",
    color: "#0d9488",
    isPercentage: false,
  },
  {
    key: "stockReturnRate",
    label: "股票收益率 (Stock Return Rate)",
    color: "#10b981",
    isPercentage: true,
  },
  {
    key: "parentalInvestment",
    label: "父母投资资产 (Parents Investment Assets)",
    color: "#ea580c",
    isPercentage: false,
  },
  {
    key: "parentalReturnRate",
    label: "父母投资收益率 (Parents Return Rate)",
    color: "#e11d48",
    isPercentage: true,
  },
];

const PIE_PALETTE = [
  "#2563eb",
  "#10b981",
  "#7c3aed",
  "#f59e0b",
  "#ef4444",
  "#06b6d4",
  "#ea580c",
  "#6366f1",
  "#14b8a6",
  "#ec4899",
  "#84cc16",
  "#64748b",
];

function formatSignedMoney(val: number): string {
  if (val > 0) return `+RM ${formatMoney(val)}`;
  if (val < 0) return `-RM ${formatMoney(Math.abs(val))}`;
  return "RM 0.00";
}

function formatCompactMoneyAxis(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    return `${sign}RM ${Number(m.toFixed(2))}M`;
  }
  if (abs >= 10_000) {
    const k = abs / 1_000;
    return `${sign}RM ${Number(k.toFixed(1))}k`;
  }
  return `${sign}RM ${Math.round(abs).toLocaleString("en-US")}`;
}

function pickNiceStep(rawStep: number): number {
  if (!Number.isFinite(rawStep) || rawStep <= 0) return 1;
  const exponent = Math.floor(Math.log10(rawStep));
  const power = Math.pow(10, exponent);
  const fraction = rawStep / power;
  if (fraction <= 1) return 1 * power;
  if (fraction <= 2) return 2 * power;
  if (fraction <= 2.5) return 2.5 * power;
  if (fraction <= 5) return 5 * power;
  return 10 * power;
}

function computeDynamicYAxis(
  values: number[],
  isPercentage: boolean
): { domain: [number, number]; ticks: number[] } {
  if (values.length === 0) {
    return { domain: [0, 100], ticks: [0, 25, 50, 75, 100] };
  }

  let minVal = values[0];
  let maxVal = values[0];
  for (const v of values) {
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }

  const span = maxVal - minVal;
  let rawMin: number;
  let rawMax: number;

  if (span === 0) {
    if (minVal === 0) {
      rawMin = 0;
      rawMax = isPercentage ? 10 : 1000;
    } else {
      const pad = Math.abs(minVal) * 0.15;
      rawMin = minVal - pad;
      rawMax = maxVal + pad;
    }
  } else {
    rawMin = minVal - span * 0.2;
    rawMax = maxVal + span * 0.25;
  }

  // Keep all-positive currency metrics non-negative.
  if (!isPercentage && minVal >= 0 && rawMin < 0) {
    rawMin = 0;
  }

  const step = pickNiceStep((rawMax - rawMin) / 4);
  let domainMin = Math.floor(rawMin / step) * step;
  const domainMax = Math.ceil(rawMax / step) * step;

  if (!isPercentage && minVal >= 0 && domainMin < 0) {
    domainMin = 0;
  }

  const ticks: number[] = [];
  const maxSteps = 10;
  for (let i = 0; i <= maxSteps; i++) {
    const tick = Number((domainMin + i * step).toFixed(6));
    ticks.push(tick);
    if (tick >= domainMax - step * 1e-6) {
      break;
    }
  }

  return { domain: [domainMin, ticks[ticks.length - 1] ?? domainMax], ticks };
}

interface TrendChartDatum {
  date: string;
  value: number;
  labelText: string;
  extraReturnText?: string;
}

interface TrendTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{
    payload?: TrendChartDatum;
  }>;
  option: TrendOption;
}

function TrendTooltip({ active, payload, option }: TrendTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="min-w-[180px] rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg tabular-nums">
      <div className="mb-1.5 border-b border-border/60 pb-1 font-semibold text-foreground">
        {formatLongDate(point.date)}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <span
            className="size-2.5 rounded-xs"
            style={{ backgroundColor: option.color }}
          />
          {option.label.split(" (")[0]}
        </span>
        <span className="font-semibold text-foreground">{point.labelText}</span>
      </div>
      {point.extraReturnText && (
        <div className="mt-1 flex items-center justify-between gap-4 text-[11px]">
          <span className="text-muted-foreground">对应盈亏额</span>
          <span className="font-medium text-foreground">
            {point.extraReturnText}
          </span>
        </div>
      )}
    </div>
  );
}

interface SliceTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{
    payload?: AllocationSliceItem & { color: string };
  }>;
}

function AllocationTooltip({ active, payload }: SliceTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg tabular-nums">
      <div className="flex items-center gap-1.5 font-medium">
        <span
          className="size-2.5 rounded-xs"
          style={{ backgroundColor: item.color }}
        />
        <span>{item.name}</span>
      </div>
      <div className="mt-1 font-semibold text-foreground">
        RM {formatMoney(item.value)} ({item.share.toFixed(1)}%)
      </div>
    </div>
  );
}

interface CompactPieCardProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  slices: AllocationSliceItem[];
  totalValue: number;
}

function CompactAllocationCard({
  title,
  description,
  icon,
  slices,
  totalValue,
}: CompactPieCardProps) {
  const coloredSlices = useMemo(
    () =>
      slices.map((s, idx) => ({
        ...s,
        color: PIE_PALETTE[idx % PIE_PALETTE.length],
      })),
    [slices]
  );

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
        </CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        {coloredSlices.length === 0 ? (
          <div className="flex h-[240px] flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
            <PieChartIcon className="size-7 opacity-40" />
            <span>最新快照暂无股票持仓明细数据</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
            <div className="relative h-[220px] sm:col-span-6">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <RechartsTooltip content={<AllocationTooltip />} />
                  <Pie
                    data={coloredSlices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={54}
                    outerRadius={86}
                    paddingAngle={2}
                    stroke="var(--card)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  >
                    {coloredSlices.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
                <span className="text-[10px] text-muted-foreground">
                  持仓总额
                </span>
                <span className="mt-0.5 text-xs font-bold text-foreground tabular-nums">
                  RM {Math.round(totalValue).toLocaleString("en-US")}
                </span>
              </div>
            </div>

            <div className="max-h-[220px] space-y-2 overflow-y-auto pr-1 text-xs tabular-nums sm:col-span-6">
              {coloredSlices.map((item) => (
                <div key={item.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 text-foreground">
                      <span
                        className="size-2.5 shrink-0 rounded-xs"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium">{item.name}</span>
                    </span>
                    <span className="shrink-0 font-semibold text-foreground">
                      {item.share.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pl-4 text-[11px] text-muted-foreground">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(2, item.share))}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                    <span className="shrink-0">
                      RM {formatMoney(item.value)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [trendKey, setTrendKey] = useState<TrendMetricKey>("netWorth");
  const [showDataLabels, setShowDataLabels] = useState(false);
  const [holdingsLimit, setHoldingsLimit] = useState<HoldingsLimit>(0);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await dashboardApi.get();
      setData(payload);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const activeTrendOption = useMemo(
    () => TREND_OPTIONS.find((o) => o.key === trendKey) ?? TREND_OPTIONS[0],
    [trendKey]
  );

  const trendChartData = useMemo<TrendChartDatum[]>(() => {
    if (!data) return [];
    return data.trends.map((t) => {
      switch (trendKey) {
        case "netWorth":
          return {
            date: t.date,
            value: t.netWorth,
            labelText: `RM ${formatMoney(t.netWorth)}`,
          };
        case "stockAssets":
          return {
            date: t.date,
            value: t.stockAssets,
            labelText: `RM ${formatMoney(t.stockAssets)}`,
          };
        case "liquidity":
          return {
            date: t.date,
            value: t.liquidityWithoutParentsWithoutDebt,
            labelText: `RM ${formatMoney(t.liquidityWithoutParentsWithoutDebt)}`,
          };
        case "stockReturnRate":
          return {
            date: t.date,
            value: t.stockReturnRate,
            labelText: `${t.stockReturnRate >= 0 ? "+" : ""}${t.stockReturnRate.toFixed(2)}%`,
            extraReturnText: formatSignedMoney(t.stockReturn),
          };
        case "parentalInvestment":
          return {
            date: t.date,
            value: t.parentalInvestment,
            labelText: `RM ${formatMoney(t.parentalInvestment)}`,
          };
        case "parentalReturnRate":
          return {
            date: t.date,
            value: t.parentalInvestmentReturnRate,
            labelText: `${t.parentalInvestmentReturnRate >= 0 ? "+" : ""}${t.parentalInvestmentReturnRate.toFixed(2)}%`,
            extraReturnText: formatSignedMoney(t.parentalInvestmentReturn),
          };
      }
    });
  }, [data, trendKey]);

  const trendYAxis = useMemo(
    () =>
      computeDynamicYAxis(
        trendChartData.map((d) => d.value),
        activeTrendOption.isPercentage
      ),
    [trendChartData, activeTrendOption.isPercentage]
  );

  const displayedHoldings = useMemo(() => {
    const all = data?.holdingAllocation ?? [];
    if (holdingsLimit === 0 || all.length <= holdingsLimit) {
      return all.map((item, idx) => ({
        ...item,
        color: PIE_PALETTE[idx % PIE_PALETTE.length],
      }));
    }
    const top = all.slice(0, holdingsLimit);
    const rest = all.slice(holdingsLimit);
    const otherVal = rest.reduce((acc, s) => acc + s.value, 0);
    const total = data?.totalStockValue ?? 0;
    const otherShare =
      total > 0 ? Math.round((otherVal / total) * 1000) / 10 : 0;

    const merged: AllocationSliceItem[] =
      otherVal > 0
        ? [...top, { name: `其他 (${rest.length} 只)`, value: otherVal, share: otherShare }]
        : top;

    return merged.map((item, idx) => ({
      ...item,
      color: PIE_PALETTE[idx % PIE_PALETTE.length],
    }));
  }, [data?.holdingAllocation, data?.totalStockValue, holdingsLimit]);

  const metrics = data?.metrics;
  const stockReturn = metrics?.stockReturn ?? 0;
  const stockProfitRate = metrics?.stockProfitRate ?? 0;
  const isStockProfit = stockReturn >= 0;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Top Header Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-6 py-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            投资组合概览
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            实时跟踪个人总净值、现金流与股票资产分布
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data?.hasData && metrics?.latestDate && (
            <>
              <Badge variant="secondary" className="gap-1.5 tabular-nums">
                <Calendar className="size-3" />
                最新快照：{formatLongDate(metrics.latestDate)}
              </Badge>
              {metrics.latestUsdRate > 0 && (
                <Badge variant="outline" className="tabular-nums">
                  USD/MYR: {formatRate(metrics.latestUsdRate)}
                </Badge>
              )}
            </>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void loadDashboard()}
            disabled={loading}
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
            刷新
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto bg-muted/20 p-6">
        {loading && !data ? (
          <div className="flex h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
            正在加载资产总览数据...
          </div>
        ) : error ? (
          <Card className="mx-auto max-w-md">
            <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
              <AlertCircle className="size-8 text-destructive" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  读取总览数据失败
                </p>
                <p className="text-xs text-muted-foreground">{error}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void loadDashboard()}
              >
                重试
              </Button>
            </CardContent>
          </Card>
        ) : !data || !data.hasData ? (
          <Card className="mx-auto max-w-md">
            <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
              <div className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <Landmark className="size-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  暂无资产快照数据
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  请先前往左侧「资产管理」创建第一份资产快照并录入资产，总览图表将自动汇总呈现。
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="mx-auto flex max-w-7xl flex-col gap-5">
            {/* 1. 8 Core Financial KPI Cards (4 x 2 Grid) */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              {/* 1. 总资产 */}
              <Card>
                <CardContent className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      总资产 (Total Assets)
                    </span>
                    <Wallet className="size-4 text-muted-foreground" />
                  </div>
                  <div className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                    RM {formatMoney(metrics!.totalAssets)}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    包含流动与固定资产
                  </p>
                </CardContent>
              </Card>

              {/* 2. 总债务 */}
              <Card>
                <CardContent className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      总债务 (Total Debt)
                    </span>
                    <CreditCard className="size-4 text-red-500/80" />
                  </div>
                  <div className="truncate text-xl font-bold tracking-tight text-red-600 dark:text-red-400 tabular-nums">
                    RM {formatMoney(metrics!.totalDebt)}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    贷款及信用卡欠款
                  </p>
                </CardContent>
              </Card>

              {/* 3. 净资产 (Highlighted Accent Card) */}
              <Card className="border-transparent bg-selection-indicator text-white shadow-sm">
                <CardContent className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-white/90">
                      净资产 (Net Worth)
                    </span>
                    <Sparkles className="size-4 text-white/90" />
                  </div>
                  <div className="truncate text-xl font-bold tracking-tight text-white tabular-nums">
                    RM {formatMoney(metrics!.netWorth)}
                  </div>
                  <p className="text-[11px] text-white/85">
                    资产减去负债余额
                  </p>
                </CardContent>
              </Card>

              {/* 4. 股票资产 */}
              <Card>
                <CardContent className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      股票资产 (Stock Assets)
                    </span>
                    <TrendingUp className="size-4 text-muted-foreground" />
                  </div>
                  <div className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                    RM {formatMoney(metrics!.stockAssets)}
                  </div>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    占总资产 {metrics!.stockAssetsRatio.toFixed(1)}%
                  </p>
                </CardContent>
              </Card>

              {/* 5. 股票收益 */}
              <Card>
                <CardContent className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      股票收益 (Total Return)
                    </span>
                    {isStockProfit ? (
                      <TrendingUp className="size-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <TrendingDown className="size-4 text-red-600 dark:text-red-400" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                    <span
                      className={cn(
                        "truncate text-xl font-bold tracking-tight",
                        isStockProfit
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
                      )}
                    >
                      {isStockProfit
                        ? `+RM ${formatMoney(stockReturn)}`
                        : `-RM ${formatMoney(Math.abs(stockReturn))}`}
                    </span>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[11px] font-semibold",
                        stockProfitRate >= 0
                          ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                          : "bg-red-500/12 text-red-600 dark:text-red-400"
                      )}
                    >
                      {stockProfitRate >= 0 ? "+" : ""}
                      {stockProfitRate.toFixed(2)}%
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    累计未实现盈亏
                  </p>
                </CardContent>
              </Card>

              {/* 6. 流动资产 (无债务) */}
              <Card>
                <CardContent className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      流动资产 (无债务)
                    </span>
                    <Banknote className="size-4 text-muted-foreground" />
                  </div>
                  <div className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                    RM {formatMoney(metrics!.liquidityWithoutDebt)}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    扣除即时负债后的流动资产
                  </p>
                </CardContent>
              </Card>

              {/* 7. 流动资产 (无父母/债务) */}
              <Card>
                <CardContent className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      流动资产 (无父母/债务)
                    </span>
                    <ShieldCheck className="size-4 text-muted-foreground" />
                  </div>
                  <div className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                    RM {formatMoney(metrics!.liquidityWithoutParentsWithoutDebt)}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    完全独立可支配流动金
                  </p>
                </CardContent>
              </Card>

              {/* 8. 退休资产 */}
              <Card>
                <CardContent className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      退休资产 (Retirement)
                    </span>
                    <PiggyBank className="size-4 text-muted-foreground" />
                  </div>
                  <div className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                    RM {formatMoney(metrics!.retirementAsset)}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    公积金 / 退休金账户
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* 2. Yearly Asset Trends Chart */}
            <Card>
              <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">
                    年度资产变化趋势 (Yearly Asset Trends)
                  </CardTitle>
                  <CardDescription className="mt-1 text-xs">
                    历史资产复合增长表现（共 {data.snapshotCount} 期快照）
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowDataLabels((prev) => !prev)}
                    className={cn(
                      showDataLabels &&
                        "border-selection-border bg-selection font-semibold text-selection-foreground hover:bg-selection hover:text-selection-foreground"
                    )}
                  >
                    <Tag className="size-3.5" />
                    显示数值
                  </Button>

                  <Select
                    value={trendKey}
                    onValueChange={(v) => setTrendKey(v as TrendMetricKey)}
                  >
                    <SelectTrigger className="h-8 w-64 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TREND_OPTIONS.map((opt) => (
                        <SelectItem key={opt.key} value={opt.key}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>

              <CardContent className="pt-1">
                <div className="h-[310px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={trendChartData}
                      margin={{ top: 30, right: 36, left: 16, bottom: 8 }}
                    >
                      <defs>
                        <linearGradient
                          id="dashboardTrendGrad"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor={activeTrendOption.color}
                            stopOpacity={
                              activeTrendOption.isPercentage ? 0.08 : 0.22
                            }
                          />
                          <stop
                            offset="100%"
                            stopColor={activeTrendOption.color}
                            stopOpacity={0.01}
                          />
                        </linearGradient>
                      </defs>

                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--border)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="date"
                        padding={{ left: 52, right: 56 }}
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                        axisLine={{ stroke: "var(--border)" }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={trendYAxis.domain}
                        ticks={trendYAxis.ticks}
                        tickFormatter={(val: number) =>
                          activeTrendOption.isPercentage
                            ? `${Number(val.toFixed(2))}%`
                            : formatCompactMoneyAxis(val)
                        }
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                        axisLine={false}
                        tickLine={false}
                        width={84}
                      />
                      {activeTrendOption.isPercentage && (
                        <ReferenceLine
                          y={0}
                          stroke="var(--muted-foreground)"
                          strokeDasharray="4 4"
                          strokeOpacity={0.5}
                        />
                      )}
                      <RechartsTooltip
                        content={<TrendTooltip option={activeTrendOption} />}
                      />

                      <Area
                        type="monotone"
                        dataKey="value"
                        baseValue={trendYAxis.domain[0]}
                        stroke={activeTrendOption.color}
                        strokeWidth={2.75}
                        fill={
                          activeTrendOption.isPercentage
                            ? "transparent"
                            : "url(#dashboardTrendGrad)"
                        }
                        dot={{
                          r: 4,
                          fill: activeTrendOption.color,
                          stroke: "var(--card)",
                          strokeWidth: 1.5,
                        }}
                        activeDot={{ r: 6 }}
                        isAnimationActive={false}
                      >
                        {showDataLabels && (
                          <LabelList
                            dataKey="labelText"
                            position="top"
                            offset={10}
                            style={{
                              fontSize: 11,
                              fill: "var(--foreground)",
                              fontWeight: 600,
                            }}
                          />
                        )}
                      </Area>
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* 3. Stock Allocation Pie Charts Section */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Pie 1: Market Allocation */}
              <CompactAllocationCard
                title="股票市场分布 (Market)"
                description="按最新快照股票计价币种折算 MYR 后的市场占比"
                icon={<Globe className="size-4 text-selection-indicator" />}
                slices={data.marketAllocation}
                totalValue={data.totalStockValue}
              />

              {/* Pie 2: Stock Type / Style Allocation */}
              <CompactAllocationCard
                title="股票类型风格 (Styles)"
                description="按最新快照股票分类标签统计的持仓风格结构"
                icon={<Layers className="size-4 text-selection-indicator" />}
                slices={data.styleAllocation}
                totalValue={data.totalStockValue}
              />

              {/* Pie 3: Individual Holdings (Full Width) */}
              <Card className="lg:col-span-2">
                <CardHeader className="flex flex-col gap-3 pb-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <PieChartIcon className="size-4 text-selection-indicator" />
                      个股持仓分布 (Holdings)
                    </CardTitle>
                    <CardDescription className="mt-1 text-xs">
                      按个股名称汇总最新快照的持仓市值占比（共{" "}
                      {data.holdingAllocation.length} 只标的）
                    </CardDescription>
                  </div>

                  {data.holdingAllocation.length > 5 && (
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { value: 0 as HoldingsLimit, label: "全部" },
                          { value: 5 as HoldingsLimit, label: "Top 5" },
                          { value: 10 as HoldingsLimit, label: "Top 10" },
                        ] as const
                      ).map((opt) => (
                        <Button
                          key={opt.value}
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setHoldingsLimit(opt.value)}
                          className={cn(
                            "h-7 px-2.5 text-xs",
                            holdingsLimit === opt.value &&
                              "border-selection-border bg-selection font-semibold text-selection-foreground hover:bg-selection hover:text-selection-foreground"
                          )}
                        >
                          {opt.label}
                        </Button>
                      ))}
                    </div>
                  )}
                </CardHeader>

                <CardContent className="pt-2">
                  {displayedHoldings.length === 0 ? (
                    <div className="flex h-[240px] flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
                      <PieChartIcon className="size-7 opacity-40" />
                      <span>最新快照暂无个股持仓明细数据</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
                      {/* Left Donut */}
                      <div className="relative h-[260px] lg:col-span-5">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <RechartsTooltip content={<AllocationTooltip />} />
                            <Pie
                              data={displayedHoldings}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              innerRadius={64}
                              outerRadius={104}
                              paddingAngle={1.5}
                              stroke="var(--card)"
                              strokeWidth={2}
                              isAnimationActive={false}
                            >
                              {displayedHoldings.map((entry) => (
                                <Cell key={entry.name} fill={entry.color} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                          <span className="text-[11px] text-muted-foreground">
                            持仓总值
                          </span>
                          <span className="mt-0.5 text-sm font-bold text-foreground tabular-nums">
                            RM{" "}
                            {Math.round(data.totalStockValue).toLocaleString(
                              "en-US"
                            )}
                          </span>
                          <span className="mt-0.5 text-[10px] text-muted-foreground">
                            {data.holdingAllocation.length} 只持仓
                          </span>
                        </div>
                      </div>

                      {/* Right Ranked Holdings Legend */}
                      <div className="max-h-[260px] overflow-y-auto pr-1 lg:col-span-7">
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {displayedHoldings.map((item) => (
                            <div
                              key={item.name}
                              className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs tabular-nums"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                                  <span
                                    className="size-2.5 shrink-0 rounded-xs"
                                    style={{ backgroundColor: item.color }}
                                  />
                                  <span className="truncate">{item.name}</span>
                                </span>
                                <span className="shrink-0 font-semibold text-foreground">
                                  {item.share.toFixed(1)}%
                                </span>
                              </div>
                              <div className="mt-1.5 flex items-center justify-between gap-2 pl-4 text-[11px] text-muted-foreground">
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.min(100, Math.max(2, item.share))}%`,
                                      backgroundColor: item.color,
                                    }}
                                  />
                                </div>
                                <span className="shrink-0">
                                  RM {formatMoney(item.value)}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
