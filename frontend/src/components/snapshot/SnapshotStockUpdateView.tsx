import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { useUnsavedChanges } from "@/contexts/UnsavedChangesContext";
import { cn } from "@/lib/utils";
import {
  extractErrorMessage,
  formatMoney,
  formatUnits,
  snapshotApi,
  type SnapshotAsset,
  type SnapshotRecord,
  type SnapshotStock,
} from "@/services/snapshotApi";
import { stockTypeApi } from "@/services/stockTypeApi";

interface SnapshotStockUpdateViewProps {
  snapshot: SnapshotRecord;
  assetIndex: number;
  asset: SnapshotAsset;
  onBack: () => void;
  onSnapshotsUpdated: (snapshots: SnapshotRecord[]) => void;
}

type PanelMode = "idle" | "add" | "edit";

type PendingAction =
  | { type: "back" }
  | { type: "select"; index: number }
  | { type: "add" }
  | null;

interface StockDraft {
  name: string;
  symbol: string;
  stockType: string;
  currency: string;
  units: string;
  avgPrice: string;
  currentPrice: string;
  dividendYield: string;
  accumulatedProfit: string;
  remark: string;
}

const NONE_STOCK_TYPE = "__none__";
const CURRENCY_OPTIONS = ["MYR", "USD", "HKD", "SGD", "CNH"];

function makeEmptyStockDraft(defaultCurrency: string): StockDraft {
  return {
    name: "",
    symbol: "",
    stockType: "",
    currency: defaultCurrency || "MYR",
    units: "",
    avgPrice: "",
    currentPrice: "",
    dividendYield: "",
    accumulatedProfit: "",
    remark: "",
  };
}

function stockToDraft(st: SnapshotStock): StockDraft {
  return {
    name: st.name,
    symbol: st.symbol,
    stockType: st.stockType,
    currency: st.currency || "MYR",
    units: st.units === 0 ? "0" : String(st.units),
    avgPrice: st.avgPrice === 0 ? "0" : String(st.avgPrice),
    currentPrice: st.currentPrice === 0 ? "0" : String(st.currentPrice),
    dividendYield: st.dividendYield === 0 ? "0" : String(st.dividendYield),
    accumulatedProfit:
      st.accumulatedProfit === 0 ? "0" : String(st.accumulatedProfit),
    remark: st.remark ?? "",
  };
}

function parseNum(raw: string): number {
  const t = raw.trim();
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

function formatPnlWithRate(
  amount: number,
  rate: number,
  currency: string
): string {
  if (amount > 0) {
    return `+${currency} ${formatMoney(amount)} (+${rate.toFixed(2)}%)`;
  }
  if (amount < 0) {
    return `-${currency} ${formatMoney(Math.abs(amount))} (${rate.toFixed(2)}%)`;
  }
  return `${currency} 0.00 (0.00%)`;
}

export function SnapshotStockUpdateView({
  snapshot,
  assetIndex,
  asset,
  onBack,
  onSnapshotsUpdated,
}: SnapshotStockUpdateViewProps) {
  const { setDirty } = useUnsavedChanges();

  const [stockTypes, setStockTypes] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [mode, setMode] = useState<PanelMode>("idle");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState<StockDraft>(() =>
    makeEmptyStockDraft(asset.currency)
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const selectedStock = useMemo(() => {
    if (selectedIndex === null) return null;
    return asset.stocks[selectedIndex] ?? null;
  }, [asset.stocks, selectedIndex]);

  const availableStockTypes = useMemo(() => {
    if (draft.stockType && !stockTypes.includes(draft.stockType)) {
      return [...stockTypes, draft.stockType];
    }
    return stockTypes;
  }, [stockTypes, draft.stockType]);

  const availableCurrencies = useMemo(() => {
    if (draft.currency && !CURRENCY_OPTIONS.includes(draft.currency)) {
      return [...CURRENCY_OPTIONS, draft.currency];
    }
    return CURRENCY_OPTIONS;
  }, [draft.currency]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    void stockTypeApi
      .list()
      .then(setStockTypes)
      .catch(() => setStockTypes([]));
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setDirty(false);
    };
  }, [setDirty]);

  // Cash & Idle Cash Summary matching SnapshotStockUpdate.xaml.cs
  const cashSummary = useMemo(() => {
    const usdRate = snapshot.usdRate > 0 ? snapshot.usdRate : 1;
    let hasUsd = asset.currency.toUpperCase() === "USD";
    const accountTotalMyr =
      asset.currency.toUpperCase() === "USD"
        ? asset.value * usdRate
        : asset.value;

    let stocksTotalMyr = 0;
    for (const st of asset.stocks) {
      const val = st.units * st.currentPrice;
      if (st.currency.toUpperCase() === "USD") {
        hasUsd = true;
        stocksTotalMyr += val * usdRate;
      } else {
        stocksTotalMyr += val;
      }
    }

    const idleCashMyr = accountTotalMyr - stocksTotalMyr;
    const cashRatio =
      accountTotalMyr > 0 ? (idleCashMyr / accountTotalMyr) * 100 : 0;

    return {
      usdRate,
      hasUsd,
      accountTotalMyr,
      stocksTotalMyr,
      idleCashMyr,
      cashRatio,
    };
  }, [asset.currency, asset.value, asset.stocks, snapshot.usdRate]);

  const isDirty = useMemo(() => {
    if (mode === "add") {
      return (
        draft.name.trim().length > 0 ||
        draft.symbol.trim().length > 0 ||
        draft.stockType.length > 0 ||
        draft.remark.trim().length > 0 ||
        parseNum(draft.units) !== 0 ||
        parseNum(draft.avgPrice) !== 0 ||
        parseNum(draft.currentPrice) !== 0 ||
        parseNum(draft.dividendYield) !== 0 ||
        parseNum(draft.accumulatedProfit) !== 0
      );
    }
    if (mode === "edit" && selectedStock !== null) {
      return (
        draft.name.trim() !== selectedStock.name ||
        draft.symbol.trim() !== selectedStock.symbol ||
        draft.stockType !== selectedStock.stockType ||
        draft.currency !== (selectedStock.currency || "MYR") ||
        draft.remark.trim() !== (selectedStock.remark ?? "") ||
        parseNum(draft.units) !== selectedStock.units ||
        parseNum(draft.avgPrice) !== selectedStock.avgPrice ||
        parseNum(draft.currentPrice) !== selectedStock.currentPrice ||
        parseNum(draft.dividendYield) !== selectedStock.dividendYield ||
        parseNum(draft.accumulatedProfit) !== selectedStock.accumulatedProfit
      );
    }
    return false;
  }, [mode, draft, selectedStock]);

  useEffect(() => {
    setDirty(isDirty);
  }, [isDirty, setDirty]);

  useEffect(() => {
    if (mode === "add" || mode === "edit") {
      const id = window.requestAnimationFrame(() => {
        nameInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [mode, selectedIndex]);

  const filteredStocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return asset.stocks
      .map((stock, index) => ({ stock, index }))
      .filter(({ stock }) => {
        if (!q) return true;
        return (
          stock.name.toLowerCase().includes(q) ||
          stock.symbol.toLowerCase().includes(q) ||
          stock.stockType.toLowerCase().includes(q) ||
          stock.remark.toLowerCase().includes(q)
        );
      });
  }, [asset.stocks, searchQuery]);

  const livePreview = useMemo(() => {
    const units = parseNum(draft.units);
    const avg = parseNum(draft.avgPrice);
    const price = parseNum(draft.currentPrice);
    const acc = parseNum(draft.accumulatedProfit);
    if (
      Number.isNaN(units) ||
      Number.isNaN(avg) ||
      Number.isNaN(price) ||
      Number.isNaN(acc)
    ) {
      return null;
    }
    const totalCost = units * avg;
    const totalValue = units * price;
    const pnl = totalValue - totalCost;
    const pnlRate = totalCost > 0 ? (pnl / totalCost) * 100 : 0;
    const totalProfit = pnl + acc;
    const totalProfitRate = totalCost > 0 ? (totalProfit / totalCost) * 100 : 0;
    return {
      totalCost,
      totalValue,
      pnl,
      pnlRate,
      totalProfit,
      totalProfitRate,
      hasAcc: acc !== 0,
    };
  }, [draft.units, draft.avgPrice, draft.currentPrice, draft.accumulatedProfit]);

  const applySelectStock = useCallback(
    (index: number) => {
      const target = asset.stocks[index];
      if (!target) return;
      setMode("edit");
      setSelectedIndex(index);
      setDraft(stockToDraft(target));
      setFormError(null);
    },
    [asset.stocks]
  );

  const applyEnterAdd = useCallback(() => {
    setMode("add");
    setSelectedIndex(null);
    setDraft(makeEmptyStockDraft(asset.currency));
    setFormError(null);
  }, [asset.currency]);

  const handleBackClick = () => {
    if (isDirty) {
      setPendingAction({ type: "back" });
      return;
    }
    onBack();
  };

  const handleSelectStock = (index: number) => {
    if (mode === "edit" && selectedIndex === index) return;
    if (isDirty) {
      setPendingAction({ type: "select", index });
      return;
    }
    applySelectStock(index);
  };

  const handleAddClick = () => {
    if (mode === "add") {
      nameInputRef.current?.focus();
      return;
    }
    if (isDirty) {
      setPendingAction({ type: "add" });
      return;
    }
    applyEnterAdd();
  };

  const handleConfirmDiscard = () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    if (action.type === "back") {
      setDirty(false);
      onBack();
    } else if (action.type === "select") {
      applySelectStock(action.index);
    } else if (action.type === "add") {
      applyEnterAdd();
    }
  };

  const buildValidatedStock = (): SnapshotStock | null => {
    const name = draft.name.trim();
    const symbol = draft.symbol.trim();
    if (!name && !symbol) {
      setFormError("请至少填写股票名称或股票代码");
      return null;
    }
    const units = parseNum(draft.units);
    const avgPrice = parseNum(draft.avgPrice);
    const currentPrice = parseNum(draft.currentPrice);
    const dividendYield = parseNum(draft.dividendYield);
    const accumulatedProfit = parseNum(draft.accumulatedProfit);

    if (
      Number.isNaN(units) ||
      Number.isNaN(avgPrice) ||
      Number.isNaN(currentPrice) ||
      Number.isNaN(dividendYield) ||
      Number.isNaN(accumulatedProfit)
    ) {
      setFormError("请输入有效的数字格式");
      return null;
    }

    return {
      name: name || symbol,
      symbol,
      stockType: draft.stockType.trim(),
      currency: draft.currency || "MYR",
      units,
      avgPrice,
      currentPrice,
      dividendYield,
      accumulatedProfit,
      remark: draft.remark.trim(),
    };
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = buildValidatedStock();
    if (!payload) return;

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await snapshotApi.addStock(
        snapshot.date,
        assetIndex,
        payload
      );
      onSnapshotsUpdated(updated);
      setMode("idle");
      setSelectedIndex(null);
      setDraft(makeEmptyStockDraft(asset.currency));
      showToast(`已添加股票「${payload.name}」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIndex === null) return;
    const payload = buildValidatedStock();
    if (!payload) return;

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await snapshotApi.updateStock(
        snapshot.date,
        assetIndex,
        selectedIndex,
        payload
      );
      onSnapshotsUpdated(updated);
      setDraft(stockToDraft(payload));
      showToast(`已保存股票「${payload.name}」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (selectedIndex === null || !selectedStock) return;
    const label = selectedStock.name || selectedStock.symbol;
    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await snapshotApi.removeStock(
        snapshot.date,
        assetIndex,
        selectedIndex
      );
      onSnapshotsUpdated(updated);
      setDeleteDialogOpen(false);
      setMode("idle");
      setSelectedIndex(null);
      setDraft(makeEmptyStockDraft(asset.currency));
      showToast(`已删除股票「${label}」`);
    } catch (err) {
      setDeleteDialogOpen(false);
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const renderStockForm = (idPrefix: string) => (
    <div className="space-y-5">
      {/* Basic Info */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-name`}>股票名称</Label>
          <Input
            id={`${idPrefix}-name`}
            ref={nameInputRef}
            value={draft.name}
            onChange={(e) => {
              setDraft((p) => ({ ...p, name: e.target.value }));
              if (formError) setFormError(null);
            }}
            placeholder="例如: MAYBANK, Apple..."
            disabled={submitting}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-symbol`}>股票代码 / Symbol</Label>
          <Input
            id={`${idPrefix}-symbol`}
            value={draft.symbol}
            onChange={(e) => {
              setDraft((p) => ({ ...p, symbol: e.target.value }));
              if (formError) setFormError(null);
            }}
            placeholder="例如: 1155, US.AAPL..."
            disabled={submitting}
            className="font-mono"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-type`}>股票类型</Label>
          <Select
            value={draft.stockType ? draft.stockType : NONE_STOCK_TYPE}
            onValueChange={(val) => {
              setDraft((p) => ({
                ...p,
                stockType: val === NONE_STOCK_TYPE ? "" : val,
              }));
              if (formError) setFormError(null);
            }}
            disabled={submitting}
          >
            <SelectTrigger id={`${idPrefix}-type`}>
              <SelectValue placeholder="请选择股票类型" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_STOCK_TYPE}>不设置（未分类）</SelectItem>
              {availableStockTypes.map((st) => (
                <SelectItem key={st} value={st}>
                  {st}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-currency`}>结算货币</Label>
          <Select
            value={draft.currency || "MYR"}
            onValueChange={(val) => {
              setDraft((p) => ({ ...p, currency: val }));
              if (formError) setFormError(null);
            }}
            disabled={submitting}
          >
            <SelectTrigger id={`${idPrefix}-currency`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {availableCurrencies.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-units`}>持有股数 (Units)</Label>
          <Input
            id={`${idPrefix}-units`}
            type="number"
            step="any"
            value={draft.units}
            onChange={(e) => {
              setDraft((p) => ({ ...p, units: e.target.value }));
              if (formError) setFormError(null);
            }}
            placeholder="0.00"
            disabled={submitting}
            className="tabular-nums"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-remark`}>备注 (Remark)</Label>
          <Input
            id={`${idPrefix}-remark`}
            value={draft.remark}
            onChange={(e) => {
              setDraft((p) => ({ ...p, remark: e.target.value }));
              if (formError) setFormError(null);
            }}
            placeholder="例如: 长期持有, 定投..."
            disabled={submitting}
          />
        </div>
      </div>

      <div className="h-px bg-border/80" />

      {/* Price & Dividend Info */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-avg`}>买入均价 (成本)</Label>
          <Input
            id={`${idPrefix}-avg`}
            type="number"
            step="any"
            value={draft.avgPrice}
            onChange={(e) => {
              setDraft((p) => ({ ...p, avgPrice: e.target.value }));
              if (formError) setFormError(null);
            }}
            placeholder="0.00"
            disabled={submitting}
            className="tabular-nums"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-price`}>当前现价</Label>
          <Input
            id={`${idPrefix}-price`}
            type="number"
            step="any"
            value={draft.currentPrice}
            onChange={(e) => {
              setDraft((p) => ({ ...p, currentPrice: e.target.value }));
              if (formError) setFormError(null);
            }}
            placeholder="0.00"
            disabled={submitting}
            className="tabular-nums"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-yield`}>股息率 (%)</Label>
          <Input
            id={`${idPrefix}-yield`}
            type="number"
            step="any"
            value={draft.dividendYield}
            onChange={(e) => {
              setDraft((p) => ({ ...p, dividendYield: e.target.value }));
              if (formError) setFormError(null);
            }}
            placeholder="例如: 5.25"
            disabled={submitting}
            className="tabular-nums"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-acc`}>累计已实现收益 / 分红</Label>
          <Input
            id={`${idPrefix}-acc`}
            type="number"
            step="any"
            value={draft.accumulatedProfit}
            onChange={(e) => {
              setDraft((p) => ({ ...p, accumulatedProfit: e.target.value }));
              if (formError) setFormError(null);
            }}
            placeholder="0.00"
            disabled={submitting}
            className="tabular-nums"
          />
        </div>
      </div>

      {/* Live Computed Preview Strip */}
      {livePreview && (
        <div className="grid grid-cols-3 gap-2 rounded-lg border border-border/80 bg-muted/30 p-3 text-xs tabular-nums">
          <div>
            <div className="text-[11px] text-muted-foreground">总成本</div>
            <div className="mt-0.5 font-semibold text-foreground">
              {draft.currency} {formatMoney(livePreview.totalCost)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">持仓市值</div>
            <div className="mt-0.5 font-semibold text-foreground">
              {draft.currency} {formatMoney(livePreview.totalValue)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">
              {livePreview.hasAcc ? "累计总盈亏" : "持仓浮盈"}
            </div>
            <div
              className={cn(
                "mt-0.5 font-semibold",
                (livePreview.hasAcc ? livePreview.totalProfit : livePreview.pnl) >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-red-600 dark:text-red-400"
              )}
            >
              {formatPnlWithRate(
                livePreview.hasAcc ? livePreview.totalProfit : livePreview.pnl,
                livePreview.hasAcc
                  ? livePreview.totalProfitRate
                  : livePreview.pnlRate,
                draft.currency
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleBackClick}
            disabled={submitting}
          >
            <ArrowLeft className="size-4" />
            返回
          </Button>

          <div className="hidden h-5 w-px bg-border sm:block" />

          <div className="flex flex-wrap items-center gap-2">
            <TrendingUp className="size-4 text-emerald-600 dark:text-emerald-400" />
            <h1 className="text-base font-semibold tracking-tight text-foreground">
              {asset.name ? `${asset.name} - 股票持仓明细` : "股票持仓明细"}
            </h1>
            <Badge variant="secondary">{asset.stocks.length} 只股票</Badge>
            <Badge variant="outline" className="tabular-nums">
              {snapshot.date}
            </Badge>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={handleAddClick}
          disabled={submitting}
        >
          <Plus className="size-4" />
          添加股票
        </Button>
      </header>

      {/* Main Content (5 : 7 ratio matching SnapshotStockUpdate.xaml 2* : 3*) */}
      <div className="grid min-h-0 flex-1 grid-cols-12">
        {/* Left: Cash Summary Card + Stock List */}
        <section
          aria-label="股票持仓列表"
          className="col-span-5 flex min-h-0 flex-col border-r border-border bg-muted/20"
        >
          {/* Cash & Idle Cash Summary Card */}
          <div className="shrink-0 border-b border-border/60 p-3">
            <div className="space-y-2.5 rounded-lg border border-border bg-card p-3.5 shadow-2xs tabular-nums">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[11px] text-muted-foreground">
                    账户总资金 (MYR)
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-foreground">
                    RM {formatMoney(cashSummary.accountTotalMyr)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-muted-foreground">
                    股票总市值 (MYR)
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-foreground">
                    RM {formatMoney(cashSummary.stocksTotalMyr)}
                  </div>
                </div>
              </div>

              <div className="h-px bg-border/60" />

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span>闲置现金</span>
                    {cashSummary.hasUsd && (
                      <span className="text-[10px]">
                        (含USD折算, 汇率 {cashSummary.usdRate.toFixed(2)})
                      </span>
                    )}
                  </div>
                  <div
                    className={cn(
                      "mt-0.5 text-sm font-bold",
                      cashSummary.idleCashMyr < 0
                        ? "text-red-600 dark:text-red-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    RM {formatMoney(cashSummary.idleCashMyr)}
                  </div>
                </div>

                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-semibold",
                    cashSummary.idleCashMyr < 0
                      ? "bg-red-500/12 text-red-600 dark:text-red-400"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {cashSummary.idleCashMyr < 0
                    ? `透支 ${Math.abs(cashSummary.cashRatio).toFixed(1)}%`
                    : `占比 ${cashSummary.cashRatio.toFixed(1)}%`}
                </span>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索股票名称、代码或类型..."
                className="bg-background pr-8 pl-9"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="清空搜索"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Stock List */}
          <div className="flex-1 overflow-y-auto p-3">
            {filteredStocks.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center gap-2 text-center">
                <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <TrendingUp className="size-5" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  {asset.stocks.length === 0
                    ? "暂无股票持仓记录"
                    : "未找到匹配的股票"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {asset.stocks.length === 0
                    ? "点击右上角「添加股票」开始录入持仓"
                    : "尝试更换其他搜索关键词"}
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5" role="listbox" aria-label="股票持仓">
                {filteredStocks.map(({ stock, index }) => {
                  const isSelected = mode === "edit" && selectedIndex === index;
                  const totalCost = stock.units * stock.avgPrice;
                  const totalValue = stock.units * stock.currentPrice;
                  const pnl = totalValue - totalCost;
                  const pnlRate = totalCost > 0 ? (pnl / totalCost) * 100 : 0;
                  const totalProfit = pnl + stock.accumulatedProfit;
                  const totalProfitRate =
                    totalCost > 0 ? (totalProfit / totalCost) * 100 : 0;

                  const stockValMyr =
                    stock.currency.toUpperCase() === "USD"
                      ? totalValue * cashSummary.usdRate
                      : totalValue;
                  const weight =
                    cashSummary.accountTotalMyr > 0
                      ? (stockValMyr / cashSummary.accountTotalMyr) * 100
                      : 0;

                  return (
                    <li
                      key={`${index}-${stock.symbol}-${stock.name}`}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectStock(index)}
                        className={cn(
                          "group relative flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer",
                          isSelected
                            ? "border-selection-border bg-selection text-selection-foreground shadow-2xs"
                            : "border-transparent bg-background/50 text-foreground hover:bg-background/90"
                        )}
                      >
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1/2 left-0 h-7 w-1 -translate-y-1/2 rounded-r-full bg-selection-indicator"
                          />
                        )}

                        {/* Symbol Badge */}
                        <div
                          className={cn(
                            "flex min-w-[52px] shrink-0 items-center justify-center rounded px-1.5 py-1 font-mono text-[11px] font-bold",
                            isSelected
                              ? "bg-background/85 text-selection-foreground"
                              : "bg-muted text-selection-indicator"
                          )}
                        >
                          {stock.symbol || "N/A"}
                        </div>

                        {/* Middle Info */}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="truncate text-sm font-semibold">
                            {stock.name || stock.symbol}
                          </div>
                          <div
                            className={cn(
                              "flex flex-wrap items-center gap-1 text-[11px] tabular-nums",
                              isSelected
                                ? "text-selection-foreground/80"
                                : "text-muted-foreground"
                            )}
                          >
                            <span>{stock.stockType || "未分类"}</span>
                            <span>•</span>
                            <span>{formatUnits(stock.units)} 股</span>
                            <span>•</span>
                            <span className="font-semibold text-selection-indicator">
                              占比 {weight.toFixed(1)}%
                            </span>
                          </div>
                          {stock.remark && (
                            <p
                              className={cn(
                                "truncate text-[11px]",
                                isSelected
                                  ? "text-selection-foreground/70"
                                  : "text-muted-foreground/80"
                              )}
                            >
                              {stock.remark}
                            </p>
                          )}
                        </div>

                        {/* Right Prices & P&L */}
                        <div className="shrink-0 space-y-0.5 text-right text-[11px] tabular-nums">
                          <div>
                            <span className="text-muted-foreground">现: </span>
                            <span className="font-semibold">
                              {stock.currency} {formatMoney(stock.currentPrice)}
                            </span>
                            <span className="text-muted-foreground">
                              {" "}
                              • 均: {formatMoney(stock.avgPrice)}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">
                              持仓收益:{" "}
                            </span>
                            <span
                              className={cn(
                                "font-semibold",
                                pnl > 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : pnl < 0
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-muted-foreground"
                              )}
                            >
                              {formatPnlWithRate(pnl, pnlRate, stock.currency)}
                            </span>
                          </div>
                          {stock.accumulatedProfit !== 0 && (
                            <div>
                              <span className="text-muted-foreground">
                                累计收益:{" "}
                              </span>
                              <span
                                className={cn(
                                  "font-semibold",
                                  totalProfit > 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : totalProfit < 0
                                      ? "text-red-600 dark:text-red-400"
                                      : "text-muted-foreground"
                                )}
                              >
                                {formatPnlWithRate(
                                  totalProfit,
                                  totalProfitRate,
                                  stock.currency
                                )}
                              </span>
                            </div>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Right: Stock Add / Edit Form */}
        <section
          aria-label="股票详情表单"
          className="col-span-7 flex min-h-0 flex-col overflow-y-auto bg-background p-6"
        >
          {mode === "idle" && (
            <div className="flex flex-1 items-center justify-center">
              <div className="flex max-w-xs flex-col items-center gap-3 text-center">
                <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
                  <TrendingUp className="size-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    选择或添加股票持仓
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    点击左侧任意持仓查看或修改股数、均价与现价，或点击右上角「添加股票」新增持仓。
                  </p>
                </div>
              </div>
            </div>
          )}

          {mode === "add" && (
            <Card className="mx-auto w-full max-w-2xl">
              <form onSubmit={handleAddSubmit}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>添加新股票持仓</CardTitle>
                    {isDirty && <Badge variant="outline">未保存</Badge>}
                  </div>
                  <CardDescription>
                    向「{asset.name}」录入新的个股持仓与成本现价信息。
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {renderStockForm("stock-add")}

                  {formError && (
                    <p
                      role="alert"
                      className="flex items-center gap-1.5 text-xs text-destructive"
                    >
                      <AlertCircle className="size-3.5 shrink-0" />
                      {formError}
                    </p>
                  )}
                </CardContent>

                <CardFooter className="justify-end gap-2 border-t border-border/60 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setMode("idle");
                      setDraft(makeEmptyStockDraft(asset.currency));
                      setFormError(null);
                    }}
                    disabled={submitting}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    disabled={
                      submitting ||
                      (draft.name.trim().length === 0 &&
                        draft.symbol.trim().length === 0)
                    }
                  >
                    {submitting ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Plus className="size-4" />
                    )}
                    添加股票
                  </Button>
                </CardFooter>
              </form>
            </Card>
          )}

          {mode === "edit" && selectedStock !== null && (
            <Card className="mx-auto w-full max-w-2xl">
              <form onSubmit={handleSaveSubmit}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CardTitle>
                        {selectedStock.name || selectedStock.symbol || "股票详情"}
                      </CardTitle>
                      {selectedStock.stockType && (
                        <Badge variant="secondary">
                          {selectedStock.stockType}
                        </Badge>
                      )}
                    </div>
                    {isDirty && <Badge variant="outline">未保存</Badge>}
                  </div>
                  <CardDescription>
                    修改持仓股数、成本均价、现价、股息率或累计收益，保存后将立即更新本地数据。
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {renderStockForm("stock-edit")}

                  {formError && (
                    <p
                      role="alert"
                      className="flex items-center gap-1.5 text-xs text-destructive"
                    >
                      <AlertCircle className="size-3.5 shrink-0" />
                      {formError}
                    </p>
                  )}
                </CardContent>

                <CardFooter className="justify-between gap-2 border-t border-border/60 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDeleteDialogOpen(true)}
                    disabled={submitting}
                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                    删除
                  </Button>

                  <Button
                    type="submit"
                    disabled={
                      submitting ||
                      !isDirty ||
                      (draft.name.trim().length === 0 &&
                        draft.symbol.trim().length === 0)
                    }
                  >
                    {submitting ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    保存
                  </Button>
                </CardFooter>
              </form>
            </Card>
          )}
        </section>
      </div>

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="pointer-events-none fixed right-6 bottom-6 z-40 flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground shadow-md"
        >
          <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Unsaved Changes Dialog */}
      <AlertDialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>未保存</AlertDialogTitle>
            <AlertDialogDescription>
              还有没有保存的内容，确定要放弃更改并继续吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDiscard}>
              继续
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Stock Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除股票</AlertDialogTitle>
            <AlertDialogDescription>
              确定要从持仓中删除 {selectedStock?.name}
              {selectedStock?.symbol ? ` (${selectedStock.symbol})` : ""} 吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
              disabled={submitting}
              className={buttonVariants({ variant: "destructive" })}
            >
              {submitting && <Loader2 className="size-4 animate-spin" />}
              确定
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
