import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { SnapshotUpdateView } from "@/components/snapshot/SnapshotUpdateView";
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
import { useUnsavedChanges } from "@/contexts/UnsavedChangesContext";
import { cn } from "@/lib/utils";
import { assetTypeApi, type AssetTypeItem } from "@/services/assetTypeApi";
import {
  extractErrorMessage,
  formatLongDate,
  formatMoney,
  formatRate,
  snapshotApi,
  type SnapshotRecord,
} from "@/services/snapshotApi";

type RightPanelMode = "idle" | "add" | "summary";

type PendingAction =
  | { type: "select"; date: string }
  | { type: "add" }
  | null;

export function AssetSnapshotPage() {
  const { setDirty } = useUnsavedChanges();

  const [snapshots, setSnapshots] = useState<SnapshotRecord[]>([]);
  const [assetTypes, setAssetTypes] = useState<AssetTypeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Level 1 vs Level 2 view switching
  const [editingSnapshotDate, setEditingSnapshotDate] = useState<string | null>(
    null
  );

  // Level 1 state
  const [searchQuery, setSearchQuery] = useState("");
  const [mode, setMode] = useState<RightPanelMode>("idle");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Add Snapshot form state
  const [addDate, setAddDate] = useState("");
  const [addUsdRate, setAddUsdRate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);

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
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setDirty(false);
    };
  }, [setDirty]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [snaps, types] = await Promise.all([
        snapshotApi.list(),
        assetTypeApi.list(),
      ]);
      setSnapshots(snaps);
      setAssetTypes(types);
    } catch (err) {
      setLoadError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedSnapshot = useMemo(
    () =>
      selectedDate !== null
        ? snapshots.find((s) => s.date === selectedDate) ?? null
        : null,
    [snapshots, selectedDate]
  );

  const editingSnapshot = useMemo(
    () =>
      editingSnapshotDate !== null
        ? snapshots.find((s) => s.date === editingSnapshotDate) ?? null
        : null,
    [snapshots, editingSnapshotDate]
  );

  const isAddDirty = useMemo(() => {
    if (editingSnapshotDate !== null || mode !== "add") {
      return false;
    }
    return addDate.trim().length > 0 || addUsdRate.trim().length > 0;
  }, [editingSnapshotDate, mode, addDate, addUsdRate]);

  useEffect(() => {
    // Only manage dirty state at Level 1; Level 2 owns its own dirty state.
    if (editingSnapshotDate === null) {
      setDirty(isAddDirty);
    }
  }, [editingSnapshotDate, isAddDirty, setDirty]);

  const filteredSnapshots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return snapshots;
    return snapshots.filter(
      (s) =>
        s.date.toLowerCase().includes(q) ||
        formatLongDate(s.date).toLowerCase().includes(q)
    );
  }, [snapshots, searchQuery]);

  const applySelectDate = useCallback((date: string) => {
    setMode("summary");
    setSelectedDate(date);
    setFormError(null);
  }, []);

  const applyEnterAddMode = useCallback(() => {
    setMode("add");
    setSelectedDate(null);
    setAddDate("");
    setAddUsdRate("");
    setFormError(null);
  }, []);

  const handleSelectDate = (date: string) => {
    if (mode === "summary" && selectedDate === date) {
      return;
    }
    if (isAddDirty) {
      setPendingAction({ type: "select", date });
      return;
    }
    applySelectDate(date);
  };

  const handleAddClick = () => {
    if (mode === "add") return;
    if (isAddDirty) {
      setPendingAction({ type: "add" });
      return;
    }
    applyEnterAddMode();
  };

  const handleConfirmDiscard = () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    if (action.type === "select") {
      applySelectDate(action.date);
    } else if (action.type === "add") {
      applyEnterAddMode();
    }
  };

  const handleAddSnapshotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDate = addDate.trim();
    if (!trimmedDate) {
      setFormError("请选择记录日期");
      return;
    }
    const parsedRate =
      addUsdRate.trim() === "" ? 0 : Number(addUsdRate.trim());
    if (!Number.isFinite(parsedRate) || parsedRate < 0) {
      setFormError("请输入有效的美元汇率");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await snapshotApi.add(trimmedDate, parsedRate);
      setSnapshots(updated);
      setAddDate("");
      setAddUsdRate("");
      setMode("summary");
      setSelectedDate(trimmedDate);
      showToast(`已添加快照「${formatLongDate(trimmedDate)}」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteSnapshot = async () => {
    if (!selectedSnapshot) return;
    const targetDate = selectedSnapshot.date;
    setSubmitting(true);
    try {
      const updated = await snapshotApi.remove(targetDate);
      setSnapshots(updated);
      setDeleteDialogOpen(false);
      setMode("idle");
      setSelectedDate(null);
      showToast(`已删除快照「${formatLongDate(targetDate)}」`);
    } catch (err) {
      setDeleteDialogOpen(false);
      showToast(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelAdd = () => {
    setMode("idle");
    setAddDate("");
    setAddUsdRate("");
    setFormError(null);
  };

  // Level 2: SnapshotUpdateView
  if (editingSnapshot !== null) {
    return (
      <SnapshotUpdateView
        snapshot={editingSnapshot}
        assetTypes={assetTypes}
        onBack={() => {
          const returnDate = editingSnapshot.date;
          setEditingSnapshotDate(null);
          setSelectedDate(returnDate);
          setMode("summary");
        }}
        onSnapshotsUpdated={(updated, nextDate) => {
          setSnapshots(updated);
          if (nextDate) {
            setEditingSnapshotDate(nextDate);
            setSelectedDate(nextDate);
          }
        }}
      />
    );
  }

  const stockReturn = selectedSnapshot?.summary.stockReturn ?? 0;
  const stockProfitRate = selectedSnapshot?.summary.stockProfitRate ?? 0;
  const isProfit = stockReturn >= 0;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      {/* Top Header Bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-border bg-background px-6 py-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              资产管理
            </h1>
            <Badge variant="secondary">{snapshots.length} 份快照</Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            按日期管理资产快照与汇总指标，点击「更新」进入快照内部增删改各项资产明细
          </p>
        </div>

        <Button onClick={handleAddClick} disabled={submitting}>
          <Plus className="size-4" />
          添加日期
        </Button>
      </header>

      {/* Master-Detail Content Area (2 : 3 ratio matching AssetSnapshot.xaml) */}
      <div className="grid min-h-0 flex-1 grid-cols-12">
        {/* Left Snapshot Date List */}
        <section
          aria-label="资产快照列表"
          className="col-span-5 flex min-h-0 flex-col border-r border-border bg-muted/20"
        >
          {/* Search Input */}
          <div className="shrink-0 border-b border-border/60 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索快照日期（例如 2026-09）..."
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

          {/* Scrollable Date List */}
          <div className="flex-1 overflow-y-auto p-3">
            {loading ? (
              <div className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                正在加载资产快照...
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-center">
                <AlertCircle className="size-6 text-destructive" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    读取数据失败
                  </p>
                  <p className="text-xs text-muted-foreground">{loadError}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void loadData()}
                >
                  重试
                </Button>
              </div>
            ) : filteredSnapshots.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center gap-2 text-center">
                <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Calendar className="size-5" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  {snapshots.length === 0 ? "暂无资产快照" : "未找到匹配日期"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {snapshots.length === 0
                    ? "点击右上角「添加日期」创建第一份快照"
                    : "尝试更换其他日期关键词"}
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5" role="listbox" aria-label="快照日期">
                {filteredSnapshots.map((snap) => {
                  const isSelected =
                    mode === "summary" && selectedDate === snap.date;

                  return (
                    <li
                      key={snap.date}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectDate(snap.date)}
                        className={cn(
                          "group relative flex w-full items-center justify-between gap-2 rounded-lg border px-3.5 py-3 text-left transition-colors cursor-pointer",
                          isSelected
                            ? "border-selection-border bg-selection text-selection-foreground shadow-2xs"
                            : "border-transparent text-muted-foreground hover:bg-background/80 hover:text-foreground"
                        )}
                      >
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1/2 left-0 h-6 w-1 -translate-y-1/2 rounded-r-full bg-selection-indicator"
                          />
                        )}

                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <Calendar
                            className={cn(
                              "size-4 shrink-0",
                              isSelected
                                ? "text-selection-indicator"
                                : "text-muted-foreground group-hover:text-foreground"
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <div
                              className={cn(
                                "truncate text-sm",
                                isSelected ? "font-semibold" : "font-medium"
                              )}
                            >
                              {formatLongDate(snap.date)}
                            </div>
                            <div
                              className={cn(
                                "mt-0.5 flex items-center gap-2 text-[11px] tabular-nums",
                                isSelected
                                  ? "text-selection-foreground/80"
                                  : "text-muted-foreground"
                              )}
                            >
                              <span>
                                {snap.assets.filter((a) => !a.remarkOnly).length}{" "}
                                项资产
                              </span>
                              <span>·</span>
                              <span>
                                净资产 RM {formatMoney(snap.summary.totalNetWorth)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <ChevronRight
                          className={cn(
                            "size-4 shrink-0 transition-opacity",
                            isSelected
                              ? "text-selection-foreground opacity-100"
                              : "text-muted-foreground opacity-0 group-hover:opacity-60"
                          )}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Right Pane: Idle / Add Snapshot / Snapshot Summary */}
        <section
          aria-label="快照详情"
          className="col-span-7 flex min-h-0 flex-col overflow-y-auto bg-background p-6"
        >
          {mode === "idle" && (
            <div className="flex flex-1 items-center justify-center">
              <div className="flex max-w-xs flex-col items-center gap-3 text-center">
                <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
                  <Calendar className="size-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    选择或添加资产快照
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    点击左侧日期查看该期净资产与股票收益概览，或点击右上角「添加日期」新建一期记录。
                  </p>
                </div>
              </div>
            </div>
          )}

          {mode === "add" && (
            <Card className="mx-auto w-full max-w-xl">
              <form onSubmit={handleAddSnapshotSubmit}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>添加资产快照</CardTitle>
                    {isAddDirty && <Badge variant="outline">未保存</Badge>}
                  </div>
                  <CardDescription>
                    创建新的日期节点并设定当日美元兑马币汇率，随后可进入明细录入各项资产。
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="snapshot-add-date">记录日期</Label>
                      <Input
                        id="snapshot-add-date"
                        type="date"
                        value={addDate}
                        onChange={(e) => {
                          setAddDate(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        disabled={submitting}
                        className="tabular-nums"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="snapshot-add-rate">
                        美元汇率 (USD/MYR)
                      </Label>
                      <Input
                        id="snapshot-add-rate"
                        type="number"
                        step="any"
                        min="0"
                        value={addUsdRate}
                        onChange={(e) => {
                          setAddUsdRate(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder={
                          snapshots.length > 0 && snapshots[0].usdRate > 0
                            ? `例如 ${formatRate(snapshots[0].usdRate)}`
                            : "例如 4.25"
                        }
                        disabled={submitting}
                        className="tabular-nums"
                      />
                    </div>
                  </div>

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
                    onClick={handleCancelAdd}
                    disabled={submitting}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    disabled={submitting || addDate.trim().length === 0}
                  >
                    {submitting ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Plus className="size-4" />
                    )}
                    添加
                  </Button>
                </CardFooter>
              </form>
            </Card>
          )}

          {mode === "summary" && selectedSnapshot !== null && (
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
              {/* Summary Header */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Calendar className="size-5 text-selection-indicator" />
                    <h2 className="text-lg font-semibold tracking-tight text-foreground">
                      快照概览
                    </h2>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    记录日期：{formatLongDate(selectedSnapshot.date)}（
                    {selectedSnapshot.date}）
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="tabular-nums">
                    USD/MYR: {formatRate(selectedSnapshot.usdRate)}
                  </Badge>
                  <Badge variant="outline" className="tabular-nums">
                    {selectedSnapshot.assets.filter((a) => !a.remarkOnly).length}{" "}
                    项资产
                  </Badge>
                  {selectedSnapshot.assets.some((a) => a.remarkOnly) && (
                    <Badge
                      variant="outline"
                      className="border-amber-500/40 text-amber-700 dark:text-amber-300 tabular-nums"
                    >
                      {selectedSnapshot.assets.filter((a) => a.remarkOnly).length}{" "}
                      条仅备注
                    </Badge>
                  )}
                </div>
              </div>

              {/* 2x2 KPI Cards Grid matching SnapshotSummary.xaml */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {/* 1. 总资产 */}
                <Card>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        总资产
                      </span>
                      <div className="flex size-8 items-center justify-center rounded-full bg-blue-500/12 text-blue-600 dark:text-blue-400">
                        <Wallet className="size-4" />
                      </div>
                    </div>
                    <div className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                      RM {formatMoney(selectedSnapshot.summary.totalWorth)}
                    </div>
                  </CardContent>
                </Card>

                {/* 2. 总债务 */}
                <Card>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        总债务
                      </span>
                      <div className="flex size-8 items-center justify-center rounded-full bg-red-500/12 text-red-600 dark:text-red-400">
                        <CreditCard className="size-4" />
                      </div>
                    </div>
                    <div className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                      RM {formatMoney(selectedSnapshot.summary.totalLiability)}
                    </div>
                  </CardContent>
                </Card>

                {/* 3. 净资产 */}
                <Card>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        净资产
                      </span>
                      <div className="flex size-8 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                        <Landmark className="size-4" />
                      </div>
                    </div>
                    <div className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                      RM {formatMoney(selectedSnapshot.summary.totalNetWorth)}
                    </div>
                  </CardContent>
                </Card>

                {/* 4. 股票收益 (赚 / 亏) */}
                <Card>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        股票收益
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          isProfit
                            ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                            : "bg-red-500/12 text-red-600 dark:text-red-400"
                        )}
                      >
                        {isProfit ? (
                          <TrendingUp className="size-3" />
                        ) : (
                          <TrendingDown className="size-3" />
                        )}
                        {isProfit ? "赚" : "亏"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums">
                      <span
                        className={cn(
                          "text-xl font-bold tracking-tight",
                          isProfit
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        )}
                      >
                        {isProfit
                          ? `+RM ${formatMoney(stockReturn)}`
                          : `-RM ${formatMoney(Math.abs(stockReturn))}`}
                      </span>
                      <span
                        className={cn(
                          "text-xs font-semibold",
                          isProfit
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        )}
                      >
                        ({stockProfitRate > 0 ? "+" : ""}
                        {stockProfitRate.toFixed(2)}%)
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Bottom Action Buttons (Delete & Update) */}
              <div className="flex items-center justify-between border-t border-border/60 pt-4">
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
                  type="button"
                  onClick={() => setEditingSnapshotDate(selectedSnapshot.date)}
                  disabled={submitting}
                >
                  <Pencil className="size-4" />
                  更新
                </Button>
              </div>
            </div>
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

      {/* Delete Snapshot Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除快照</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除{" "}
              {selectedSnapshot ? formatLongDate(selectedSnapshot.date) : ""}{" "}
              的快照记录吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDeleteSnapshot();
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
