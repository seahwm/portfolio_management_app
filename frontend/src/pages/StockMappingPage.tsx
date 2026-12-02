import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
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
  stockMappingApi,
  type StockMappingItem,
} from "@/services/stockMappingApi";
import { stockTypeApi } from "@/services/stockTypeApi";

type PanelMode = "idle" | "add" | "edit";

type PendingAction =
  | { type: "select"; item: StockMappingItem }
  | { type: "add" }
  | null;

const EMPTY_DRAFT: StockMappingItem = {
  symbol: "",
  alias: "",
  stockType: "",
};

const NONE_STOCK_TYPE = "__none__";

export function StockMappingPage() {
  const { setDirty } = useUnsavedChanges();

  const [mappings, setMappings] = useState<StockMappingItem[]>([]);
  const [stockTypes, setStockTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [mode, setMode] = useState<PanelMode>("idle");
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [draft, setDraft] = useState<StockMappingItem>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [syncResultMessage, setSyncResultMessage] = useState<string | null>(
    null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const symbolInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const selectedItem = useMemo(
    () =>
      selectedSymbol !== null
        ? mappings.find((m) => m.symbol === selectedSymbol) ?? null
        : null,
    [mappings, selectedSymbol]
  );

  const availableStockTypes = useMemo(() => {
    if (
      draft.stockType &&
      !stockTypes.includes(draft.stockType)
    ) {
      return [...stockTypes, draft.stockType];
    }
    return stockTypes;
  }, [stockTypes, draft.stockType]);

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
      const [mappingItems, typeItems] = await Promise.all([
        stockMappingApi.list(),
        stockTypeApi.list(),
      ]);
      setMappings(mappingItems);
      setStockTypes(typeItems);
    } catch (err) {
      setLoadError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const isDirty = useMemo(() => {
    if (mode === "add") {
      return (
        draft.symbol.trim().length > 0 ||
        draft.alias.trim().length > 0 ||
        draft.stockType.trim().length > 0
      );
    }
    if (mode === "edit" && selectedItem !== null) {
      return (
        draft.symbol.trim() !== selectedItem.symbol ||
        draft.alias.trim() !== selectedItem.alias ||
        draft.stockType.trim() !== selectedItem.stockType
      );
    }
    return false;
  }, [mode, draft, selectedItem]);

  useEffect(() => {
    setDirty(isDirty);
  }, [isDirty, setDirty]);

  useEffect(() => {
    if (mode === "add" || mode === "edit") {
      const id = window.requestAnimationFrame(() => {
        symbolInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [mode, selectedSymbol]);

  const filteredMappings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return mappings;
    return mappings.filter(
      (item) =>
        item.alias.toLowerCase().includes(q) ||
        item.symbol.toLowerCase().includes(q) ||
        item.stockType.toLowerCase().includes(q)
    );
  }, [mappings, searchQuery]);

  const applySelectItem = useCallback((item: StockMappingItem) => {
    setMode("edit");
    setSelectedSymbol(item.symbol);
    setDraft({
      symbol: item.symbol,
      alias: item.alias,
      stockType: item.stockType,
    });
    setFormError(null);
  }, []);

  const applyEnterAddMode = useCallback(() => {
    setMode("add");
    setSelectedSymbol(null);
    setDraft(EMPTY_DRAFT);
    setFormError(null);
  }, []);

  const handleSelectItem = (item: StockMappingItem) => {
    if (mode === "edit" && selectedSymbol === item.symbol) {
      return;
    }
    if (isDirty) {
      setPendingAction({ type: "select", item });
      return;
    }
    applySelectItem(item);
  };

  const handleAddClick = () => {
    if (mode === "add") {
      symbolInputRef.current?.focus();
      return;
    }
    if (isDirty) {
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
      applySelectItem(action.item);
    } else if (action.type === "add") {
      applyEnterAddMode();
    }
  };

  const handleSyncClick = async () => {
    setSyncing(true);
    try {
      const res = await stockMappingApi.sync();
      setMappings(res.mappings);
      setSyncResultMessage(
        res.addedCount > 0
          ? `已从现有股票持仓中新增 ${res.addedCount} 条股票映射。`
          : "所有现有股票持仓均已有映射记录，无需新增。"
      );
    } catch (err) {
      setSyncResultMessage(`同步失败：${extractErrorMessage(err)}`);
    } finally {
      setSyncing(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const symbol = draft.symbol.trim();
    const alias = draft.alias.trim();
    const stockType = draft.stockType.trim();

    if (!symbol || !alias) {
      setFormError("请填写股票代码和程序记录别名。");
      return;
    }

    const exists = mappings.some(
      (m) => m.symbol.toLowerCase() === symbol.toLowerCase()
    );
    if (exists) {
      setFormError(`股票代码 "${symbol}" 已有映射记录，请在左侧列表中选择编辑。`);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await stockMappingApi.add({ symbol, alias, stockType });
      setMappings(updated);
      setMode("idle");
      setSelectedSymbol(null);
      setDraft(EMPTY_DRAFT);
      showToast(`已添加股票映射「${alias} (${symbol})」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;

    const symbol = draft.symbol.trim();
    const alias = draft.alias.trim();
    const stockType = draft.stockType.trim();

    if (!symbol || !alias) {
      setFormError("请填写股票代码和程序记录别名。");
      return;
    }

    const duplicate = mappings.some(
      (m) =>
        m.symbol !== selectedItem.symbol &&
        m.symbol.toLowerCase() === symbol.toLowerCase()
    );
    if (duplicate) {
      setFormError(`股票代码 "${symbol}" 已被其他映射记录使用。`);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await stockMappingApi.update(selectedItem.symbol, {
        symbol,
        alias,
        stockType,
      });
      setMappings(updated);
      setSelectedSymbol(symbol);
      setDraft({ symbol, alias, stockType });
      showToast(`已保存股票映射「${alias}」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedItem) return;
    const target = selectedItem;
    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await stockMappingApi.remove(target.symbol);
      setMappings(updated);
      setDeleteDialogOpen(false);
      setMode("idle");
      setSelectedSymbol(null);
      setDraft(EMPTY_DRAFT);
      showToast(`已删除股票映射「${target.symbol}」`);
    } catch (err) {
      setDeleteDialogOpen(false);
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelAdd = () => {
    setMode("idle");
    setSelectedSymbol(null);
    setDraft(EMPTY_DRAFT);
    setFormError(null);
  };

  const renderMappingFields = (idPrefix: string) => (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-symbol`}>股票代码 (Symbol)</Label>
        <Input
          id={`${idPrefix}-symbol`}
          ref={symbolInputRef}
          value={draft.symbol}
          onChange={(e) => {
            setDraft((prev) => ({ ...prev, symbol: e.target.value }));
            if (formError) setFormError(null);
          }}
          placeholder="例如: US.AAPL, 00700, 1155.KL..."
          disabled={submitting}
          className="font-mono"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-alias`}>程序记录别名 (Alias)</Label>
        <Input
          id={`${idPrefix}-alias`}
          value={draft.alias}
          onChange={(e) => {
            setDraft((prev) => ({ ...prev, alias: e.target.value }));
            if (formError) setFormError(null);
          }}
          placeholder="例如: Apple, 腾讯, MAYBANK..."
          disabled={submitting}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-stock-type`}>所属股票类型</Label>
        <Select
          value={draft.stockType ? draft.stockType : NONE_STOCK_TYPE}
          onValueChange={(val) => {
            setDraft((prev) => ({
              ...prev,
              stockType: val === NONE_STOCK_TYPE ? "" : val,
            }));
            if (formError) setFormError(null);
          }}
          disabled={submitting}
        >
          <SelectTrigger id={`${idPrefix}-stock-type`}>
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
    </div>
  );

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      {/* Top Header Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-6 py-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              股票映射
            </h1>
            <Badge variant="secondary">{mappings.length} 条映射</Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            维护股票代码、程序记录别名与所属股票类型的映射关系，便于自动导入与归类
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleSyncClick()}
            disabled={syncing || submitting}
          >
            <RefreshCw className={cn("size-4", syncing && "animate-spin")} />
            同步股票
          </Button>
          <Button
            type="button"
            onClick={handleAddClick}
            disabled={submitting || syncing}
          >
            <Plus className="size-4" />
            添加股票映射
          </Button>
        </div>
      </header>

      {/* Master-Detail Content Area (2 : 3 ratio matching StockMapping.xaml) */}
      <div className="grid min-h-0 flex-1 grid-cols-12">
        {/* Left List Pane */}
        <section
          aria-label="股票映射列表"
          className="col-span-5 flex min-h-0 flex-col border-r border-border bg-muted/20"
        >
          {/* Search Input */}
          <div className="shrink-0 border-b border-border/60 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索别名、股票代码或股票类型..."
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

          {/* Scrollable List */}
          <div className="flex-1 overflow-y-auto p-3">
            {loading ? (
              <div className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                正在加载股票映射...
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
            ) : filteredMappings.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center gap-2 text-center">
                <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Bookmark className="size-5" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  {mappings.length === 0 ? "暂无股票映射" : "未找到匹配项"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {mappings.length === 0
                    ? "点击右上角「同步股票」从持仓导入，或手动「添加股票映射」"
                    : "尝试更换其他搜索关键词"}
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5" role="listbox" aria-label="股票映射">
                {filteredMappings.map((item) => {
                  const isSelected =
                    mode === "edit" && selectedSymbol === item.symbol;

                  return (
                    <li
                      key={item.symbol || item.alias}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectItem(item)}
                        className={cn(
                          "group relative flex w-full items-center justify-between gap-2.5 rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer",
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

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div
                            className={cn(
                              "truncate text-sm",
                              isSelected
                                ? "font-semibold text-selection-foreground"
                                : "font-medium text-foreground"
                            )}
                          >
                            {item.alias || item.symbol}
                          </div>
                          <div
                            className={cn(
                              "truncate font-mono text-xs",
                              isSelected
                                ? "text-selection-foreground/80"
                                : "text-muted-foreground"
                            )}
                          >
                            {item.symbol}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {item.stockType ? (
                            <span
                              className={cn(
                                "rounded px-2 py-0.5 text-[11px] font-medium leading-tight",
                                isSelected
                                  ? "bg-background/80 text-selection-foreground"
                                  : "bg-muted text-muted-foreground"
                              )}
                            >
                              {item.stockType}
                            </span>
                          ) : (
                            <span
                              className={cn(
                                "rounded px-2 py-0.5 text-[11px] leading-tight opacity-70",
                                isSelected
                                  ? "bg-background/60 text-selection-foreground"
                                  : "bg-muted/70 text-muted-foreground"
                              )}
                            >
                              未分类
                            </span>
                          )}
                          <ChevronRight
                            className={cn(
                              "size-4 shrink-0 transition-opacity",
                              isSelected
                                ? "text-selection-foreground opacity-100"
                                : "text-muted-foreground opacity-0 group-hover:opacity-60"
                            )}
                          />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Right Detail / Add Pane */}
        <section
          aria-label="股票映射详情"
          className="col-span-7 flex min-h-0 flex-col overflow-y-auto bg-background p-6"
        >
          {mode === "idle" && (
            <div className="flex flex-1 items-center justify-center">
              <div className="flex max-w-xs flex-col items-center gap-3 text-center">
                <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
                  <Bookmark className="size-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    选择或添加股票映射
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    点击左侧列表中的任意股票映射进行编辑或删除，或点击右上角「同步股票」批量导入持仓代码。
                  </p>
                </div>
              </div>
            </div>
          )}

          {mode === "add" && (
            <Card className="mx-auto w-full max-w-xl">
              <form onSubmit={handleAddSubmit}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>添加股票映射</CardTitle>
                    {isDirty && <Badge variant="outline">未保存</Badge>}
                  </div>
                  <CardDescription>
                    建立股票代码与程序记录别名、股票类型的绑定关系。
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {renderMappingFields("mapping-add")}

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
                    disabled={
                      submitting ||
                      draft.symbol.trim().length === 0 ||
                      draft.alias.trim().length === 0
                    }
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

          {mode === "edit" && selectedItem !== null && (
            <Card className="mx-auto w-full max-w-xl">
              <form onSubmit={handleSaveSubmit}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>编辑股票映射</CardTitle>
                    {isDirty && <Badge variant="outline">未保存</Badge>}
                  </div>
                  <CardDescription>
                    修改股票代码、程序记录别名或默认所属股票类型。
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {renderMappingFields("mapping-edit")}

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
                      draft.symbol.trim().length === 0 ||
                      draft.alias.trim().length === 0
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

      {/* Subtle Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="pointer-events-none fixed right-6 bottom-6 z-40 flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground shadow-md"
        >
          <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Sync Result Dialog */}
      <AlertDialog
        open={syncResultMessage !== null}
        onOpenChange={(open) => {
          if (!open) setSyncResultMessage(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>同步完成</AlertDialogTitle>
            <AlertDialogDescription>{syncResultMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setSyncResultMessage(null)}>
              确定
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Unsaved Changes Confirmation Dialog */}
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

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除股票映射</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除 &ldquo;{selectedItem?.symbol} ({selectedItem?.alias})&rdquo;
              吗？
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
