import { useMemo, useState } from "react";
import {
  BarChart3,
  Coins,
  PieChart as PieChartIcon,
  RotateCcw,
  Sparkles,
  Tag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  calculateDcaSimulation,
  DCA_PRESETS,
  DEFAULT_DCA_PARAMS,
  type DcaChartPoint,
  type DcaSimulationParams,
} from "@/lib/dcaCalculator";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/services/snapshotApi";

type ChartMode = "line" | "stacked";

const CHART_COLORS = {
  total: "#2563eb",
  principal: "#64748b",
  returns: "#10b981",
  piePrincipal: "#2563eb",
  pieReturns: "#10b981",
};

function formatIntegerMoney(val: number): string {
  return Math.round(val).toLocaleString("en-US");
}

function formatCompactAxis(val: number): string {
  if (val >= 1_000_000) {
    return `RM ${(val / 1_000_000).toFixed(1)}M`;
  }
  if (val >= 10_000) {
    return `RM ${(val / 1_000).toFixed(0)}k`;
  }
  return `RM ${Math.round(val).toLocaleString("en-US")}`;
}

function formatDataLabel(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return "";
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(2)}M`;
  }
  if (num >= 10_000) {
    return `${(num / 1_000).toFixed(1)}k`;
  }
  return Math.round(num).toLocaleString("en-US");
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function isSameParams(a: DcaSimulationParams, b: DcaSimulationParams): boolean {
  return (
    a.monthlyContribution === b.monthlyContribution &&
    a.annualRatePercent === b.annualRatePercent &&
    a.years === b.years &&
    a.initialCapital === b.initialCapital
  );
}

interface TrajectoryTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<{
    payload?: DcaChartPoint;
  }>;
}

function TrajectoryTooltip({ active, payload, label }: TrajectoryTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="min-w-[200px] rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg">
      <div className="mb-2 border-b border-border/60 pb-1.5 font-semibold text-foreground">
        {label}
      </div>
      <div className="space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2.5 rounded-xs"
              style={{ backgroundColor: CHART_COLORS.total }}
            />
            期末总资产
          </span>
          <span className="font-semibold text-foreground">
            RM {formatMoney(point.totalValue)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2.5 rounded-xs"
              style={{ backgroundColor: CHART_COLORS.principal }}
            />
            总投入本金
          </span>
          <span className="font-medium text-foreground">
            RM {formatMoney(point.principal)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2.5 rounded-xs"
              style={{ backgroundColor: CHART_COLORS.returns }}
            />
            累计投资收益
          </span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            +RM {formatMoney(point.returns)}
          </span>
        </div>
        {point.year > 0 && (
          <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-1.5 text-[11px]">
            <span className="text-muted-foreground">累计收益率</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {point.profitRate >= 0 ? "+" : ""}
              {point.profitRate.toFixed(1)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

interface PieTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{
    name?: string;
    value?: number;
    payload?: { name: string; value: number; ratio: number; color: string };
  }>;
}

function CompositionTooltip({ active, payload }: PieTooltipProps) {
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
        RM {formatMoney(item.value)} ({(item.ratio * 100).toFixed(1)}%)
      </div>
    </div>
  );
}

export function DcaSimulationPage() {
  const [params, setParams] = useState<DcaSimulationParams>(DEFAULT_DCA_PARAMS);
  const [chartMode, setChartMode] = useState<ChartMode>("line");
  const [showDataLabels, setShowDataLabels] = useState(false);

  const result = useMemo(() => calculateDcaSimulation(params), [params]);

  const pieData = useMemo(() => {
    const returnsVal = Math.max(0, result.finalReturns);
    const total = result.finalPrincipal + returnsVal;
    return [
      {
        name: "投入本金",
        value: result.finalPrincipal,
        ratio: total > 0 ? result.finalPrincipal / total : 1,
        color: CHART_COLORS.piePrincipal,
      },
      {
        name: "投资收益",
        value: returnsVal,
        ratio: total > 0 ? returnsVal / total : 0,
        color: CHART_COLORS.pieReturns,
      },
    ];
  }, [result.finalPrincipal, result.finalReturns]);

  const updateParam = <K extends keyof DcaSimulationParams>(
    key: K,
    raw: number
  ) => {
    if (!Number.isFinite(raw)) return;
    setParams((prev) => {
      if (key === "monthlyContribution") {
        return { ...prev, monthlyContribution: Math.max(0, raw) };
      }
      if (key === "annualRatePercent") {
        return { ...prev, annualRatePercent: clamp(raw, 0, 100) };
      }
      if (key === "years") {
        return { ...prev, years: clamp(Math.round(raw), 1, 60) };
      }
      return { ...prev, initialCapital: Math.max(0, raw) };
    });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Top Header Bar with Presets */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-6 py-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            定投复利模拟
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            设定每月定投额度、预期年化利率与定投周期，实时直观预测资产增长与复利收益
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">快捷方案：</span>
          {DCA_PRESETS.map((preset) => {
            const active = isSameParams(params, preset.params);
            return (
              <Button
                key={preset.id}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setParams(preset.params)}
                className={cn(
                  active &&
                    "border-selection-border bg-selection font-semibold text-selection-foreground hover:bg-selection hover:text-selection-foreground"
                )}
              >
                {preset.label}
              </Button>
            );
          })}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={() => setParams(DEFAULT_DCA_PARAMS)}
                aria-label="重置为默认值"
                className="size-8"
              >
                <RotateCcw className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">重置为默认值</TooltipContent>
          </Tooltip>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto bg-muted/20 p-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-5">
          {/* 1. Parameter Controls Card */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">参数配置 (Parameters)</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-x-8 gap-y-5 pt-2 md:grid-cols-2">
              {/* Monthly Contribution */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="dca-monthly-input"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    每月定投金额 (Monthly Contribution)
                  </Label>
                  <span className="text-xs font-semibold text-selection-indicator tabular-nums">
                    RM {formatIntegerMoney(params.monthlyContribution)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Slider
                    min={100}
                    max={20000}
                    step={100}
                    value={[clamp(params.monthlyContribution, 100, 20000)]}
                    onValueChange={([v]) =>
                      updateParam("monthlyContribution", v)
                    }
                    className="flex-1"
                  />
                  <Input
                    id="dca-monthly-input"
                    type="number"
                    min={0}
                    step={100}
                    value={params.monthlyContribution}
                    onChange={(e) =>
                      updateParam(
                        "monthlyContribution",
                        e.target.value === "" ? 0 : Number(e.target.value)
                      )
                    }
                    className="h-8 w-28 text-right tabular-nums"
                  />
                </div>
              </div>

              {/* Annual Return Rate */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="dca-rate-input"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    预期年化收益率 (Annual Return Rate %)
                  </Label>
                  <span className="text-xs font-semibold text-selection-indicator tabular-nums">
                    {params.annualRatePercent.toFixed(1)}%
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Slider
                    min={0}
                    max={30}
                    step={0.5}
                    value={[clamp(params.annualRatePercent, 0, 30)]}
                    onValueChange={([v]) => updateParam("annualRatePercent", v)}
                    className="flex-1"
                  />
                  <Input
                    id="dca-rate-input"
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={params.annualRatePercent}
                    onChange={(e) =>
                      updateParam(
                        "annualRatePercent",
                        e.target.value === "" ? 0 : Number(e.target.value)
                      )
                    }
                    className="h-8 w-28 text-right tabular-nums"
                  />
                </div>
              </div>

              {/* Investment Horizon (Years) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="dca-years-input"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    定投周期 (Investment Horizon)
                  </Label>
                  <span className="text-xs font-semibold text-selection-indicator tabular-nums">
                    {params.years} 年 ({params.years * 12} 个月)
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Slider
                    min={1}
                    max={40}
                    step={1}
                    value={[clamp(params.years, 1, 40)]}
                    onValueChange={([v]) => updateParam("years", v)}
                    className="flex-1"
                  />
                  <Input
                    id="dca-years-input"
                    type="number"
                    min={1}
                    max={60}
                    step={1}
                    value={params.years}
                    onChange={(e) =>
                      updateParam(
                        "years",
                        e.target.value === "" ? 1 : Number(e.target.value)
                      )
                    }
                    className="h-8 w-28 text-right tabular-nums"
                  />
                </div>
              </div>

              {/* Initial Capital */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="dca-initial-input"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    初始本金 (Initial Capital - 选填)
                  </Label>
                  <span className="text-xs font-semibold text-selection-indicator tabular-nums">
                    RM {formatIntegerMoney(params.initialCapital)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Slider
                    min={0}
                    max={200000}
                    step={1000}
                    value={[clamp(params.initialCapital, 0, 200000)]}
                    onValueChange={([v]) => updateParam("initialCapital", v)}
                    className="flex-1"
                  />
                  <Input
                    id="dca-initial-input"
                    type="number"
                    min={0}
                    step={1000}
                    value={params.initialCapital}
                    onChange={(e) =>
                      updateParam(
                        "initialCapital",
                        e.target.value === "" ? 0 : Number(e.target.value)
                      )
                    }
                    className="h-8 w-28 text-right tabular-nums"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 2. Key Metric Result Cards (4 columns) */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            {/* Total Principal */}
            <Card>
              <CardContent className="space-y-1.5 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    总投入本金 (Total Principal)
                  </span>
                  <Wallet className="size-4 text-muted-foreground" />
                </div>
                <div className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                  RM {formatMoney(result.finalPrincipal)}
                </div>
                <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                  {params.initialCapital > 0
                    ? `含启动金 RM ${formatIntegerMoney(params.initialCapital)} + 每月 RM ${formatIntegerMoney(params.monthlyContribution)}`
                    : `每月定投 RM ${formatIntegerMoney(params.monthlyContribution)} × ${params.years * 12} 期`}
                </p>
              </CardContent>
            </Card>

            {/* Total Returns */}
            <Card>
              <CardContent className="space-y-1.5 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    投资总收益 (Total Returns)
                  </span>
                  <TrendingUp className="size-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span className="truncate text-xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
                    {result.finalReturns >= 0 ? "+" : "-"}RM{" "}
                    {formatMoney(Math.abs(result.finalReturns))}
                  </span>
                  <span className="rounded bg-emerald-500/12 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {result.finalProfitRate >= 0 ? "+" : ""}
                    {result.finalProfitRate.toFixed(1)}%
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  时间与复利带来的收益
                </p>
              </CardContent>
            </Card>

            {/* Ending Portfolio Value (Highlighted Accent Card) */}
            <Card className="border-transparent bg-selection-indicator text-white shadow-sm">
              <CardContent className="space-y-1.5 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white/90">
                    期末总资产 (Ending Value)
                  </span>
                  <Sparkles className="size-4 text-white/90" />
                </div>
                <div className="truncate text-xl font-bold tracking-tight text-white tabular-nums">
                  RM {formatMoney(result.finalEndingValue)}
                </div>
                <p className="text-[11px] text-white/85 tabular-nums">
                  约为本金的 {result.multiplier.toFixed(2)} 倍
                </p>
              </CardContent>
            </Card>

            {/* Profit Ratio */}
            <Card>
              <CardContent className="space-y-1.5 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    收益占总资产比例
                  </span>
                  <Coins className="size-4 text-muted-foreground" />
                </div>
                <div className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                  {(result.profitRatio * 100).toFixed(1)}%
                </div>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  本金占比 {(result.principalRatio * 100).toFixed(1)}%
                </p>
              </CardContent>
            </Card>
          </div>

          {/* 3. Asset Growth Trajectory Chart */}
          <Card>
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="size-4 text-selection-indicator" />
                  定投资产积累走势图 (Asset Growth Trajectory)
                </CardTitle>
                <CardDescription className="mt-1 text-xs">
                  对比本金线性投入与总资产复利增值之间的剪刀差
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
                  value={chartMode}
                  onValueChange={(v) => setChartMode(v as ChartMode)}
                >
                  <SelectTrigger className="h-8 w-48 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="line">
                      折线对比图 (Line Chart)
                    </SelectItem>
                    <SelectItem value="stacked">
                      柱状堆叠图 (Stacked Column)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-0">
              {/* Custom Legend */}
              <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-muted-foreground">
                {chartMode === "line" && (
                  <span className="flex items-center gap-1.5">
                    <span
                      className="size-3 rounded-xs"
                      style={{ backgroundColor: CHART_COLORS.total }}
                    />
                    总资产规模 (Total Portfolio)
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <span
                    className="size-3 rounded-xs"
                    style={{ backgroundColor: CHART_COLORS.principal }}
                  />
                  总投入本金 (Total Principal)
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="size-3 rounded-xs"
                    style={{ backgroundColor: CHART_COLORS.returns }}
                  />
                  累计投资收益 (Total Returns)
                </span>
              </div>

              {/* Chart Container */}
              <div className="h-[340px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {chartMode === "line" ? (
                    <ComposedChart
                      data={result.chartPoints}
                      margin={{ top: 28, right: 32, left: 12, bottom: 6 }}
                    >
                      <defs>
                        <linearGradient
                          id="dcaTotalGrad"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor={CHART_COLORS.total}
                            stopOpacity={0.22}
                          />
                          <stop
                            offset="100%"
                            stopColor={CHART_COLORS.total}
                            stopOpacity={0.02}
                          />
                        </linearGradient>
                        <linearGradient
                          id="dcaReturnsGrad"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor={CHART_COLORS.returns}
                            stopOpacity={0.18}
                          />
                          <stop
                            offset="100%"
                            stopColor={CHART_COLORS.returns}
                            stopOpacity={0.02}
                          />
                        </linearGradient>
                      </defs>

                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--border)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        padding={{ left: 28, right: 36 }}
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                        axisLine={{ stroke: "var(--border)" }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={formatCompactAxis}
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                        axisLine={false}
                        tickLine={false}
                        width={76}
                      />
                      <RechartsTooltip content={<TrajectoryTooltip />} />

                      <Area
                        type="monotone"
                        dataKey="totalValue"
                        name="期末总资产"
                        stroke={CHART_COLORS.total}
                        strokeWidth={2.75}
                        fill="url(#dcaTotalGrad)"
                        dot={{ r: 3, fill: CHART_COLORS.total }}
                        activeDot={{ r: 5 }}
                        isAnimationActive={false}
                      >
                        {showDataLabels && (
                          <LabelList
                            dataKey="totalValue"
                            position="top"
                            offset={8}
                            formatter={formatDataLabel}
                            style={{
                              fontSize: 10,
                              fill: "var(--foreground)",
                              fontWeight: 600,
                            }}
                          />
                        )}
                      </Area>

                      <Line
                        type="linear"
                        dataKey="principal"
                        name="总投入本金"
                        stroke={CHART_COLORS.principal}
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        dot={{ r: 2.5, fill: CHART_COLORS.principal }}
                        activeDot={{ r: 4 }}
                        isAnimationActive={false}
                      />

                      <Area
                        type="monotone"
                        dataKey="returns"
                        name="累计投资收益"
                        stroke={CHART_COLORS.returns}
                        strokeWidth={2}
                        fill="url(#dcaReturnsGrad)"
                        dot={{ r: 2.5, fill: CHART_COLORS.returns }}
                        activeDot={{ r: 4 }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  ) : (
                    <BarChart
                      data={result.chartPoints}
                      margin={{ top: 28, right: 28, left: 12, bottom: 6 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--border)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        padding={{ left: 28, right: 36 }}
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                        axisLine={{ stroke: "var(--border)" }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={formatCompactAxis}
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                        axisLine={false}
                        tickLine={false}
                        width={76}
                      />
                      <RechartsTooltip content={<TrajectoryTooltip />} />

                      <Bar
                        dataKey="principal"
                        name="总投入本金"
                        stackId="dca"
                        fill={CHART_COLORS.principal}
                        fillOpacity={0.75}
                        radius={[0, 0, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="returns"
                        name="累计投资收益"
                        stackId="dca"
                        fill={CHART_COLORS.returns}
                        fillOpacity={0.85}
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={false}
                      >
                        {showDataLabels && (
                          <LabelList
                            dataKey="totalValue"
                            position="top"
                            offset={6}
                            formatter={formatDataLabel}
                            style={{
                              fontSize: 10,
                              fill: "var(--foreground)",
                              fontWeight: 600,
                            }}
                          />
                        )}
                      </Bar>
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* 4. Bottom Row: Composition Donut Chart + Year-by-Year Breakdown Table */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Pie / Donut Composition */}
            <Card className="lg:col-span-5 xl:col-span-4">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <PieChartIcon className="size-4 text-selection-indicator" />
                  期末资产构成 (Composition)
                </CardTitle>
                <CardDescription className="text-xs">
                  期末累计本金与收益的比例划分
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-center gap-4 pt-2">
                <div className="relative h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <RechartsTooltip content={<CompositionTooltip />} />
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={58}
                        outerRadius={90}
                        paddingAngle={2}
                        stroke="var(--card)"
                        strokeWidth={2}
                        isAnimationActive={false}
                      >
                        {pieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Center Total Callout */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[11px] text-muted-foreground">
                      期末总额
                    </span>
                    <span className="mt-0.5 text-sm font-bold text-foreground tabular-nums">
                      RM {formatIntegerMoney(result.finalEndingValue)}
                    </span>
                  </div>
                </div>

                {/* Detailed Composition Legend */}
                <div className="w-full space-y-2 border-t border-border/60 pt-3 text-xs tabular-nums">
                  {pieData.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <span
                          className="size-2.5 rounded-xs"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">
                          RM {formatIntegerMoney(item.value)}
                        </span>
                        <span className="w-12 text-right font-semibold text-muted-foreground">
                          {(item.ratio * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Year-by-Year Breakdown Schedule */}
            <Card className="lg:col-span-7 xl:col-span-8">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-base">
                    年度数据测算明细 (Year-by-Year Breakdown)
                  </CardTitle>
                  <CardDescription className="mt-1 text-xs">
                    按年末逐年汇总累计投入、复利收益与回报率
                  </CardDescription>
                </div>
                <span className="text-xs text-muted-foreground">单位: RM</span>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="h-[300px] overflow-y-auto rounded-lg border border-border">
                  <table className="w-full border-collapse text-xs tabular-nums">
                    <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs">
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="px-3.5 py-2.5 text-left font-semibold">
                          年份
                        </th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">
                          累计本金
                        </th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">
                          累计收益
                        </th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">
                          期末总资产
                        </th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">
                          总收益率
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {result.yearlyBreakdown.map((row) => (
                        <tr
                          key={row.year}
                          className="transition-colors hover:bg-muted/40"
                        >
                          <td className="px-3.5 py-2.5 font-medium text-foreground">
                            {row.yearText}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-muted-foreground">
                            RM {formatIntegerMoney(row.principal)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-medium text-emerald-600 dark:text-emerald-400">
                            RM {formatIntegerMoney(row.returns)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-semibold text-foreground">
                            RM {formatIntegerMoney(row.totalValue)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-medium text-emerald-600 dark:text-emerald-400">
                            {row.profitRate >= 0 ? "+" : ""}
                            {row.profitRate.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
