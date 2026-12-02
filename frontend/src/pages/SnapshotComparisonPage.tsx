import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  BarChart3,
  CreditCard,
  Landmark,
  Lightbulb,
  Loader2,
  PiggyBank,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  comparisonApi,
  extractErrorMessage,
  type ComparisonBarItem,
  type MetricComparisonItem,
  type SnapshotComparisonPayload,
} from "@/services/comparisonApi";
import {
  formatMoney,
  formatUnits,
  snapshotApi,
  type SnapshotRecord,
} from "@/services/snapshotApi";

const CHART_COLORS = {
  base: "#2563eb",
  target: "#10b981",
};

function formatSignedMoney(val: number): string {
  return `${val >= 0 ? "+RM " : "-RM "}${formatMoney(Math.abs(val))}`;
}

function formatIntMoney(val: number): string {
  return Math.round(val).toLocaleString("en-US");
}

function formatSignedRate(val: number, digits = 2): string {
  return `${val >= 0 ? "+" : ""}${val.toFixed(digits)}%`;
}

function formatCompactMoneyAxis(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    return `${sign}RM ${Number((abs / 1_000_000).toFixed(2))}M`;
  }
  if (abs >= 10_000) {
    return `${sign}RM ${Number((abs / 1_000).toFixed(1))}k`;
  }
  return `${sign}RM ${Math.round(abs).toLocaleString("en-US")}`;
}

interface BarTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<{
    payload?: ComparisonBarItem;
  }>;
}

function ComparisonBarTooltip({ active, payload, label }: BarTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  const delta = item.target - item.base;

  return (
    <div className="min-w-[200px] rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg tabular-nums">
      <div className="mb-2 border-b border-border/60 pb-1.5 font-semibold text-foreground">
        {label}
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2.5 rounded-xs"
              style={{ backgroundColor: CHART_COLORS.base }}
            />
            基准期 (Base)
          </span>
          <span className="font-medium text-foreground">
            RM {formatMoney(item.base)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2.5 rounded-xs"
              style={{ backgroundColor: CHART_COLORS.target }}
            />
            对比期 (Target)
          </span>
          <span className="font-semibold text-foreground">
            RM {formatMoney(item.target)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-1.5">
          <span className="text-muted-foreground">变动差额</span>
          <span
            className={cn(
              "font-semibold",
              delta > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : delta < 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-muted-foreground"
            )}
          >
            {formatSignedMoney(delta)}
          </span>
        </div>
      </div>
    </div>
  );
}

interface MetricCardProps {
  title: string;
  icon: React.ReactNode;
  metric: MetricComparisonItem;
  highlight?: boolean;
  targetTone?: "default" | "debt" | "profit";
}

function ComparisonMetricCard({
  title,
  icon,
  metric,
  highlight = false,
  targetTone = "default",
}: MetricCardProps) {
  const isGoodDelta = metric.isDebt ? metric.delta < 0 : metric.delta > 0;
  const isBadDelta = metric.isDebt ? metric.delta > 0 : metric.delta < 0;

  const targetText = metric.isPercentage
    ? formatSignedRate(metric.target, 2)
    : `RM ${formatMoney(metric.target)}`;
  const baseText = metric.isPercentage
    ? `基准: ${formatSignedRate(metric.base, 2)}`
    : `基准: RM ${formatMoney(metric.base)}`;
  const deltaText = metric.isPercentage
    ? formatSignedRate(metric.delta, 2)
    : `${formatSignedMoney(metric.delta)} (${formatSignedRate(metric.ratio, 1)})`;

  if (highlight) {
    return (
      <Card className="border-transparent bg-selection-indicator text-white shadow-sm">
        <CardContent className="space-y-1.5 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/90">{title}</span>
            <span className="text-white/90">{icon}</span>
          </div>
          <div className="truncate text-xl font-bold tracking-tight text-white tabular-nums">
            {targetText}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] tabular-nums">
            <span className="text-white/80">{baseText}</span>
            <span className="font-semibold text-white">{deltaText}</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="space-y-1.5 p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            {title}
          </span>
          {icon}
        </div>
        <div
          className={cn(
            "truncate text-xl font-bold tracking-tight tabular-nums",
            targetTone === "debt"
              ? "text-red-600 dark:text-red-400"
              : targetTone === "profit"
                ? metric.target >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-red-600 dark:text-red-400"
                : "text-foreground"
          )}
        >
          {targetText}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] tabular-nums">
          <span className="text-muted-foreground">{baseText}</span>
          <span
            className={cn(
              "font-semibold",
              isGoodDelta
                ? "text-emerald-600 dark:text-emerald-400"
                : isBadDelta
                  ? "text-red-600 dark:text-red-400"
                  : "text-muted-foreground"
            )}
          >
            {deltaText}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

export function SnapshotComparisonPage() {
  const [snapshots, setSnapshots] = useState<SnapshotRecord[]>([]);
  const [baseDate, setBaseDate] = useState<string>("");
  const [targetDate, setTargetDate] = useState<string>("");

  const [comparison, setComparison] =
    useState<SnapshotComparisonPayload | null>(null);
  const [loadingSnapshots, setLoadingSnapshots] = useState(true);
  const [loadingComparison, setLoadingComparison] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSnapshots = useCallback(async () => {
    setLoadingSnapshots(true);
    setError(null);
    try {
      const list = await snapshotApi.list();
      setSnapshots(list);
      if (list.length > 0) {
        const defaultTarget = list[0].date;
        const defaultBase = list.length > 1 ? list[1].date : list[0].date;
        setTargetDate((prev) =>
          prev && list.some((s) => s.date === prev) ? prev : defaultTarget
        );
        setBaseDate((prev) =>
          prev && list.some((s) => s.date === prev) ? prev : defaultBase
        );
      } else {
        setBaseDate("");
        setTargetDate("");
        setComparison(null);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoadingSnapshots(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshots();
  }, [loadSnapshots]);

  const runComparison = useCallback(async (bDate: string, tDate: string) => {
    if (!bDate || !tDate) return;
    setLoadingComparison(true);
    setError(null);
    try {
      const payload = await comparisonApi.compare(bDate, tDate);
      setComparison(payload);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoadingComparison(false);
    }
  }, []);

  useEffect(() => {
    if (baseDate && targetDate) {
      void runComparison(baseDate, targetDate);
    }
  }, [baseDate, targetDate, runComparison]);

  const handleSwapDates = () => {
    const prevBase = baseDate;
    setBaseDate(targetDate);
    setTargetDate(prevBase);
  };

  const attr = comparison?.attribution;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Top Header Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-6 py-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            快照周期对比与投资归因
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            对比任意两期快照，剥离本金追加与真实市场收益，深度透视资产变化动因
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void loadSnapshots()}
          disabled={loadingSnapshots || loadingComparison}
        >
          <RefreshCw
            className={cn(
              "size-3.5",
              (loadingSnapshots || loadingComparison) && "animate-spin"
            )}
          />
          刷新
        </Button>
      </header>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto bg-muted/20 p-6">
        {loadingSnapshots && snapshots.length === 0 ? (
          <div className="flex h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
            正在加载快照列表...
          </div>
        ) : snapshots.length === 0 ? (
          <Card className="mx-auto max-w-md">
            <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
              <div className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <ArrowLeftRight className="size-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  暂无可对比的快照数据
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  请先在左侧「资产管理」创建至少两期资产快照，即可在此进行周期变动与归因分析。
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="mx-auto flex max-w-7xl flex-col gap-5">
            {/* 1. Snapshot Selectors Bar */}
            <Card>
              <CardContent className="p-5">
                <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
                  {/* Base Snapshot */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-blue-500/12 px-2 py-0.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                        基准期 (前期/起始)
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Base Snapshot
                      </span>
                    </div>
                    <Select value={baseDate} onValueChange={setBaseDate}>
                      <SelectTrigger className="tabular-nums">
                        <SelectValue placeholder="选择基准期快照" />
                      </SelectTrigger>
                      <SelectContent>
                        {snapshots.map((s) => (
                          <SelectItem
                            key={`base-${s.date}`}
                            value={s.date}
                            className="tabular-nums"
                          >
                            {s.date} (USD: {s.usdRate.toFixed(4)})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {comparison
                        ? `记录日期: ${comparison.baseDate} | 汇率 1 USD = RM ${comparison.baseUsdRate.toFixed(4)}`
                        : "汇率: 1 USD = RM --"}
                    </p>
                  </div>

                  {/* Center Span & Swap */}
                  <div className="flex flex-col items-center justify-center gap-2 px-2">
                    <div className="flex items-center gap-1.5">
                      <ArrowRight className="size-5 text-selection-indicator" />
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={handleSwapDates}
                            aria-label="互换基准期与对比期"
                            className="size-7 text-muted-foreground hover:text-foreground"
                          >
                            <ArrowLeftRight className="size-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="top">
                          互换基准期与对比期
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <Badge variant="secondary" className="tabular-nums">
                      间隔 {comparison ? comparison.daysSpan : "--"} 天
                    </Badge>
                  </div>

                  {/* Target Snapshot */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        对比期 (后期/当前)
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Target Snapshot
                      </span>
                    </div>
                    <Select value={targetDate} onValueChange={setTargetDate}>
                      <SelectTrigger className="tabular-nums">
                        <SelectValue placeholder="选择对比期快照" />
                      </SelectTrigger>
                      <SelectContent>
                        {snapshots.map((s) => (
                          <SelectItem
                            key={`target-${s.date}`}
                            value={s.date}
                            className="tabular-nums"
                          >
                            {s.date} (USD: {s.usdRate.toFixed(4)})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {comparison
                        ? `记录日期: ${comparison.targetDate} | 汇率 1 USD = RM ${comparison.targetUsdRate.toFixed(4)}`
                        : "汇率: 1 USD = RM --"}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive"
              >
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {comparison && attr && (
              <>
                {/* 2. Stock Attribution Hero Card */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <TrendingUp className="size-4 text-selection-indicator" />
                      股票资产变动归因分析 (Stock Attribution: 本金追加 vs 真实收益)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      剥离因定投加仓存入的本金增量，精准量化市场涨跌带来的真实净增益
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4 pt-0">
                    {/* Summary Banner */}
                    <div
                      className={cn(
                        "flex items-start gap-2.5 rounded-lg border px-4 py-3 text-xs leading-relaxed",
                        attr.tone === "positive"
                          ? "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-800 dark:text-emerald-300"
                          : attr.tone === "warning"
                            ? "border-amber-500/30 bg-amber-500/[0.08] text-amber-800 dark:text-amber-300"
                            : "border-border bg-muted/40 text-foreground"
                      )}
                    >
                      {attr.tone === "warning" ? (
                        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      ) : (
                        <Lightbulb className="mt-0.5 size-4 shrink-0" />
                      )}
                      <span>{attr.summary}</span>
                    </div>

                    {/* 4 Criteria Sub-cards */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
                      <div className="rounded-lg border border-border/70 bg-muted/25 p-3.5">
                        <div className="text-xs text-muted-foreground">
                          股票市值变动 (Value Delta)
                        </div>
                        <div className="mt-1 text-lg font-bold text-foreground">
                          {formatSignedMoney(attr.valueDelta)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          基准 RM {formatIntMoney(attr.baseValue)} ➔ 对比 RM{" "}
                          {formatIntMoney(attr.targetValue)}
                        </div>
                      </div>

                      <div className="rounded-lg border border-border/70 bg-muted/25 p-3.5">
                        <div className="text-xs text-muted-foreground">
                          期间追加本金 (New Capital)
                        </div>
                        <div
                          className={cn(
                            "mt-1 text-lg font-bold",
                            attr.costDelta >= 0
                              ? "text-selection-indicator"
                              : "text-muted-foreground"
                          )}
                        >
                          {formatSignedMoney(attr.costDelta)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          成本: RM {formatIntMoney(attr.baseCost)} ➔ RM{" "}
                          {formatIntMoney(attr.targetCost)}
                        </div>
                      </div>

                      <div className="rounded-lg border border-border/70 bg-muted/25 p-3.5">
                        <div className="text-xs text-muted-foreground">
                          投资收益净增量 (True Gain)
                        </div>
                        <div
                          className={cn(
                            "mt-1 text-lg font-bold",
                            attr.profitDelta >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
                          )}
                        >
                          {formatSignedMoney(attr.profitDelta)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          未实现浮盈: RM {formatIntMoney(attr.baseProfit)} ➔ RM{" "}
                          {formatIntMoney(attr.targetProfit)}
                        </div>
                      </div>

                      <div className="rounded-lg border border-border/70 bg-muted/25 p-3.5">
                        <div className="text-xs text-muted-foreground">
                          股票收益率 (Profit Rate)
                        </div>
                        <div
                          className={cn(
                            "mt-1 text-lg font-bold",
                            attr.rateDelta >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
                          )}
                        >
                          {formatSignedRate(attr.rateDelta, 2)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          基准 {attr.baseRate.toFixed(2)}% ➔ 对比{" "}
                          {attr.targetRate.toFixed(2)}%
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 3. 12 Key Metrics Comparison Grid (4 x 3) */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
                  <ComparisonMetricCard
                    title="净资产 (Net Worth)"
                    icon={<Sparkles className="size-4" />}
                    metric={comparison.netWorth}
                    highlight
                  />
                  <ComparisonMetricCard
                    title="总资产 (Total Assets)"
                    icon={<Wallet className="size-4 text-muted-foreground" />}
                    metric={comparison.totalAssets}
                  />
                  <ComparisonMetricCard
                    title="总债务 (Total Debt)"
                    icon={<CreditCard className="size-4 text-red-500/80" />}
                    metric={comparison.totalDebt}
                    targetTone="debt"
                  />
                  <ComparisonMetricCard
                    title="股票收益率 (Stock Profit Rate)"
                    icon={
                      <TrendingUp className="size-4 text-emerald-600 dark:text-emerald-400" />
                    }
                    metric={comparison.stockProfitRate}
                    targetTone="profit"
                  />

                  <ComparisonMetricCard
                    title="股票总资产 (Stock Assets)"
                    icon={<Landmark className="size-4 text-muted-foreground" />}
                    metric={comparison.stockAssets}
                  />
                  <ComparisonMetricCard
                    title="股票收益 (Stock Returns)"
                    icon={
                      <TrendingUp className="size-4 text-emerald-600 dark:text-emerald-400" />
                    }
                    metric={comparison.stockReturns}
                    targetTone="profit"
                  />
                  <ComparisonMetricCard
                    title="流动资产 (无债务)"
                    icon={<Banknote className="size-4 text-muted-foreground" />}
                    metric={comparison.liquidityWithoutDebt}
                  />
                  <ComparisonMetricCard
                    title="流动资产 (无父母/债务)"
                    icon={
                      <ShieldCheck className="size-4 text-muted-foreground" />
                    }
                    metric={comparison.liquidityWithoutParentsWithoutDebt}
                  />

                  <ComparisonMetricCard
                    title="退休资产 (Retirement)"
                    icon={
                      <PiggyBank className="size-4 text-muted-foreground" />
                    }
                    metric={comparison.retirement}
                  />
                  <ComparisonMetricCard
                    title="父母投资 (Parents Assets)"
                    icon={<Users className="size-4 text-orange-500" />}
                    metric={comparison.parentalAssets}
                  />
                  <ComparisonMetricCard
                    title="父母收益 (Parents Returns)"
                    icon={
                      <Users className="size-4 text-emerald-600 dark:text-emerald-400" />
                    }
                    metric={comparison.parentalReturns}
                    targetTone="profit"
                  />
                  <ComparisonMetricCard
                    title="父母收益率 (Parents Rate)"
                    icon={
                      <TrendingUp className="size-4 text-emerald-600 dark:text-emerald-400" />
                    }
                    metric={comparison.parentalRate}
                    targetTone="profit"
                  />
                </div>

                {/* 4. Metrics Side-by-Side Bar Chart */}
                <Card>
                  <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <BarChart3 className="size-4 text-selection-indicator" />
                        核心财务指标并排对比 (Metrics Side-by-Side)
                      </CardTitle>
                      <CardDescription className="mt-1 text-xs">
                        直观展现基准期与对比期各项资产与债务的体量升降
                      </CardDescription>
                    </div>

                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <span
                          className="size-3 rounded-xs"
                          style={{ backgroundColor: CHART_COLORS.base }}
                        />
                        基准期 ({comparison.baseDate})
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span
                          className="size-3 rounded-xs"
                          style={{ backgroundColor: CHART_COLORS.target }}
                        />
                        对比期 ({comparison.targetDate})
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-0">
                    <div className="h-[310px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={comparison.chartBars}
                          margin={{ top: 16, right: 20, left: 12, bottom: 4 }}
                          barGap={4}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="var(--border)"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="label"
                            tick={{
                              fontSize: 11,
                              fill: "var(--muted-foreground)",
                            }}
                            axisLine={{ stroke: "var(--border)" }}
                            tickLine={false}
                          />
                          <YAxis
                            tickFormatter={formatCompactMoneyAxis}
                            tick={{
                              fontSize: 11,
                              fill: "var(--muted-foreground)",
                            }}
                            axisLine={false}
                            tickLine={false}
                            width={82}
                          />
                          <ReferenceLine
                            y={0}
                            stroke="var(--muted-foreground)"
                            strokeOpacity={0.4}
                          />
                          <RechartsTooltip content={<ComparisonBarTooltip />} />
                          <Bar
                            dataKey="base"
                            name="基准期 (Base)"
                            fill={CHART_COLORS.base}
                            radius={[4, 4, 0, 0]}
                            maxBarSize={28}
                            isAnimationActive={false}
                          />
                          <Bar
                            dataKey="target"
                            name="对比期 (Target)"
                            fill={CHART_COLORS.target}
                            radius={[4, 4, 0, 0]}
                            maxBarSize={28}
                            isAnimationActive={false}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                {/* 5. Stock Holdings Diff Table */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">
                      个股持仓明细变动 (Stock Holdings Diff: 股数、成本均价与现价)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      透视每只股票是加仓/减仓、均价变动还是股价涨跌（共{" "}
                      {comparison.stockDeltas.length} 只标的）
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-0">
                    {comparison.stockDeltas.length === 0 ? (
                      <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
                        两期快照均暂无个股持仓明细记录
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-border">
                        <table className="w-full min-w-[760px] border-collapse text-xs tabular-nums">
                          <thead className="bg-muted/70">
                            <tr className="border-b border-border text-muted-foreground">
                              <th className="px-3.5 py-2.5 text-left font-semibold">
                                股票名称 / 代码
                              </th>
                              <th className="px-3.5 py-2.5 text-right font-semibold">
                                持股数变动
                              </th>
                              <th className="px-3.5 py-2.5 text-right font-semibold">
                                成本均价变动
                              </th>
                              <th className="px-3.5 py-2.5 text-right font-semibold">
                                最新股价变动
                              </th>
                              <th className="px-3.5 py-2.5 text-right font-semibold">
                                总市值 (RM)
                              </th>
                              <th className="px-3.5 py-2.5 text-right font-semibold">
                                浮盈 / 收益率
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {comparison.stockDeltas.map((row) => (
                              <tr
                                key={`${row.symbol}-${row.displayName}`}
                                className="transition-colors hover:bg-muted/35"
                              >
                                <td className="px-3.5 py-2.5">
                                  <div className="font-medium text-foreground">
                                    {row.displayName}
                                  </div>
                                  <div className="font-mono text-[11px] text-muted-foreground">
                                    {row.symbol}
                                    {row.currency ? ` · ${row.currency}` : ""}
                                  </div>
                                </td>

                                <td className="px-3.5 py-2.5 text-right">
                                  <div className="font-semibold text-foreground">
                                    {row.hasTarget
                                      ? formatUnits(row.targetUnits)
                                      : "0"}
                                  </div>
                                  <div
                                    className={cn(
                                      "text-[11px]",
                                      row.unitsTone === "positive"
                                        ? "text-emerald-600 dark:text-emerald-400"
                                        : row.unitsTone === "negative"
                                          ? "text-red-600 dark:text-red-400"
                                          : "text-muted-foreground"
                                    )}
                                  >
                                    {row.unitsStatus}
                                  </div>
                                </td>

                                <td className="px-3.5 py-2.5 text-right">
                                  <div className="text-foreground">
                                    {row.targetAvgPrice.toFixed(3)}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground">
                                    {row.hasBase && row.avgPriceDelta !== 0
                                      ? `变动: ${row.avgPriceDelta >= 0 ? "+" : ""}${row.avgPriceDelta.toFixed(3)}`
                                      : "持平"}
                                  </div>
                                </td>

                                <td className="px-3.5 py-2.5 text-right">
                                  <div className="text-foreground">
                                    {row.targetCurrentPrice.toFixed(3)}
                                  </div>
                                  <div
                                    className={cn(
                                      "text-[11px] font-semibold",
                                      row.priceDelta > 0
                                        ? "text-emerald-600 dark:text-emerald-400"
                                        : row.priceDelta < 0
                                          ? "text-red-600 dark:text-red-400"
                                          : "text-muted-foreground"
                                    )}
                                  >
                                    {row.baseCurrentPrice > 0
                                      ? `${row.priceDelta >= 0 ? "+" : ""}${row.priceDelta.toFixed(3)} (${formatSignedRate(row.priceRate, 1)})`
                                      : "-"}
                                  </div>
                                </td>

                                <td className="px-3.5 py-2.5 text-right">
                                  <div className="font-semibold text-foreground">
                                    RM {formatMoney(row.targetMarketValue)}
                                  </div>
                                  <div
                                    className={cn(
                                      "text-[11px]",
                                      row.marketValueDelta > 0
                                        ? "text-emerald-600 dark:text-emerald-400"
                                        : row.marketValueDelta < 0
                                          ? "text-red-600 dark:text-red-400"
                                          : "text-muted-foreground"
                                    )}
                                  >
                                    {formatSignedMoney(row.marketValueDelta)}
                                  </div>
                                </td>

                                <td className="px-3.5 py-2.5 text-right">
                                  <div
                                    className={cn(
                                      "font-semibold",
                                      row.targetProfit >= 0
                                        ? "text-emerald-600 dark:text-emerald-400"
                                        : "text-red-600 dark:text-red-400"
                                    )}
                                  >
                                    {formatSignedMoney(row.targetProfit)}
                                  </div>
                                  <div
                                    className={cn(
                                      "text-[11px]",
                                      row.targetProfit >= 0
                                        ? "text-emerald-600 dark:text-emerald-400"
                                        : "text-red-600 dark:text-red-400"
                                    )}
                                  >
                                    {formatSignedRate(row.targetProfitRate, 1)}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* 6. Asset Category Breakdown Table */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-3">
                    <div>
                      <CardTitle className="text-base">
                        资产大类变动明细 (Asset Category Breakdown)
                      </CardTitle>
                      <CardDescription className="mt-1 text-xs">
                        对比各大资产大类的估值升降与贡献差额（债务按负值计入）
                      </CardDescription>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      单位: RM
                    </span>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="overflow-x-auto rounded-lg border border-border">
                      <table className="w-full min-w-[600px] border-collapse text-xs tabular-nums">
                        <thead className="bg-muted/70">
                          <tr className="border-b border-border text-muted-foreground">
                            <th className="px-3.5 py-2.5 text-left font-semibold">
                              资产大类
                            </th>
                            <th className="px-3.5 py-2.5 text-right font-semibold">
                              基准期估值
                            </th>
                            <th className="px-3.5 py-2.5 text-right font-semibold">
                              对比期估值
                            </th>
                            <th className="px-3.5 py-2.5 text-right font-semibold">
                              变动差额 (Delta)
                            </th>
                            <th className="px-3.5 py-2.5 text-right font-semibold">
                              变动比例
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {comparison.categoryDeltas.map((cat) => (
                            <tr
                              key={cat.categoryName}
                              className="transition-colors hover:bg-muted/35"
                            >
                              <td className="px-3.5 py-2.5 font-medium text-foreground">
                                {cat.categoryName}
                              </td>
                              <td className="px-3.5 py-2.5 text-right text-muted-foreground">
                                RM {formatMoney(cat.baseValue)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-semibold text-foreground">
                                RM {formatMoney(cat.targetValue)}
                              </td>
                              <td
                                className={cn(
                                  "px-3.5 py-2.5 text-right font-semibold",
                                  cat.deltaValue > 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : cat.deltaValue < 0
                                      ? "text-red-600 dark:text-red-400"
                                      : "text-muted-foreground"
                                )}
                              >
                                {formatSignedMoney(cat.deltaValue)}
                              </td>
                              <td
                                className={cn(
                                  "px-3.5 py-2.5 text-right font-medium",
                                  cat.deltaValue > 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : cat.deltaValue < 0
                                      ? "text-red-600 dark:text-red-400"
                                      : "text-muted-foreground"
                                )}
                              >
                                {cat.isNew
                                  ? "新增项"
                                  : formatSignedRate(cat.deltaRatio, 1)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
