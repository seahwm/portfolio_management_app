import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  List,
  Loader2,
  Plus,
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
import { useUnsavedChanges } from "@/contexts/UnsavedChangesContext";
import { cn } from "@/lib/utils";
import { extractErrorMessage, stockTypeApi } from "@/services/stockTypeApi";

type PanelMode = "idle" | "add" | "edit";

type PendingAction =
  | { type: "select"; item: string }
  | { type: "add" }
  | null;

export function StockTypePage() {
  const { setDirty } = useUnsavedChanges();

  const [stockTypes, setStockTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [mode, setMode] = useState<PanelMode>("idle");
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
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

  const loadStockTypes = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const items = await stockTypeApi.list();
      setStockTypes(items);
    } catch (err) {
      setLoadError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStockTypes();
  }, [loadStockTypes]);

  const isDirty = useMemo(() => {
    if (mode === "add") {
      return draftName.trim().length > 0;
    }
    if (mode === "edit" && selectedType !== null) {
      return draftName.trim() !== selectedType;
    }
    return false;
  }, [mode, draftName, selectedType]);

  useEffect(() => {
    setDirty(isDirty);
  }, [isDirty, setDirty]);

  useEffect(() => {
    if (mode === "add" || mode === "edit") {
      // Focus input smoothly after panel switches.
      const id = window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [mode, selectedType]);

  const filteredStockTypes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return stockTypes;
    }
    return stockTypes.filter((item) => item.toLowerCase().includes(q));
  }, [stockTypes, searchQuery]);

  const applySelectItem = useCallback((item: string) => {
    setMode("edit");
    setSelectedType(item);
    setDraftName(item);
    setFormError(null);
  }, []);

  const applyEnterAddMode = useCallback(() => {
    setMode("add");
    setSelectedType(null);
    setDraftName("");
    setFormError(null);
  }, []);

  const handleSelectItem = (item: string) => {
    if (mode === "edit" && selectedType === item) {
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
      inputRef.current?.focus();
      return;
    }
    if (isDirty) {
      setPendingAction({ type: "add" });
      return;
    }
    applyEnterAddMode();
  };

  const handleConfirmDiscard = () => {
    if (!pendingAction) {
      return;
    }
    const action = pendingAction;
    setPendingAction(null);
    if (action.type === "select") {
      applySelectItem(action.item);
    } else if (action.type === "add") {
      applyEnterAddMode();
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      setFormError("请输入股票类型名称");
      return;
    }
    if (stockTypes.includes(trimmed)) {
      setFormError("该股票类型已存在");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await stockTypeApi.add(trimmed);
      setStockTypes(updated);
      setMode("idle");
      setSelectedType(null);
      setDraftName("");
      showToast(`已添加股票类型「${trimmed}」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedType === null) {
      return;
    }
    const trimmed = draftName.trim();
    if (!trimmed) {
      setFormError("请输入股票类型名称");
      return;
    }
    if (trimmed === selectedType) {
      return;
    }
    if (stockTypes.includes(trimmed)) {
      setFormError("该股票类型已存在");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await stockTypeApi.update(selectedType, trimmed);
      setStockTypes(updated);
      setSelectedType(trimmed);
      setDraftName(trimmed);
      showToast(`已更新为「${trimmed}」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (selectedType === null) {
      return;
    }
    const target = selectedType;
    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await stockTypeApi.remove(target);
      setStockTypes(updated);
      setDeleteDialogOpen(false);
      setMode("idle");
      setSelectedType(null);
      setDraftName("");
      showToast(`已删除股票类型「${target}」`);
    } catch (err) {
      setDeleteDialogOpen(false);
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelForm = () => {
    setMode("idle");
    setSelectedType(null);
    setDraftName("");
    setFormError(null);
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      {/* Top Header Bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-border bg-background px-6 py-4">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                股票类型
              </h1>
              <Badge variant="secondary">{stockTypes.length} 项</Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              管理股票与投资持仓的分类标签，修改将实时同步至本地 data.json
            </p>
          </div>
        </div>

        <Button onClick={handleAddClick} disabled={submitting}>
          <Plus className="size-4" />
          添加股票类型
        </Button>
      </header>

      {/* Master-Detail Content Area (2 : 3 ratio matching original WinUI layout) */}
      <div className="grid min-h-0 flex-1 grid-cols-12">
        {/* Left List Pane */}
        <section
          aria-label="股票类型列表"
          className="col-span-5 flex min-h-0 flex-col border-r border-border bg-muted/20"
        >
          {/* Search Input */}
          <div className="shrink-0 border-b border-border/60 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索股票类型..."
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
                正在加载股票类型...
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
                  onClick={() => void loadStockTypes()}
                >
                  重试
                </Button>
              </div>
            ) : filteredStockTypes.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center gap-2 text-center">
                <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <List className="size-5" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  {stockTypes.length === 0 ? "暂无股票类型" : "未找到匹配项"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {stockTypes.length === 0
                    ? "点击右上角「添加股票类型」开始创建"
                    : "尝试更换其他搜索关键词"}
                </p>
              </div>
            ) : (
              <ul className="space-y-1" role="listbox" aria-label="股票类型">
                {filteredStockTypes.map((item) => {
                  const isSelected =
                    mode === "edit" && selectedType === item;
                  return (
                    <li key={item} role="option" aria-selected={isSelected}>
                      <button
                        type="button"
                        onClick={() => handleSelectItem(item)}
                        className={cn(
                          "group relative flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer",
                          isSelected
                            ? "border-selection-border bg-selection font-semibold text-selection-foreground shadow-2xs"
                            : "border-transparent text-muted-foreground hover:bg-background/80 hover:text-foreground"
                        )}
                      >
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-selection-indicator"
                          />
                        )}
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={cn(
                              "size-1.5 shrink-0 rounded-full transition-colors",
                              isSelected
                                ? "bg-selection-indicator"
                                : "bg-muted-foreground/30 group-hover:bg-muted-foreground/60"
                            )}
                          />
                          <span className="truncate">{item}</span>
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

        {/* Right Detail / Add Pane */}
        <section
          aria-label="股票类型详情"
          className="col-span-7 flex min-h-0 flex-col overflow-y-auto bg-background p-6"
        >
          {mode === "idle" && (
            <div className="flex flex-1 items-center justify-center">
              <div className="flex max-w-xs flex-col items-center gap-3 text-center">
                <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
                  <List className="size-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    选择或添加股票类型
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    点击左侧列表中的任意股票类型进行编辑或删除，或点击右上角按钮新增分类。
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
                    <CardTitle>添加股票类型</CardTitle>
                    {isDirty && <Badge variant="outline">未保存</Badge>}
                  </div>
                  <CardDescription>
                    创建一个新的股票分类标签，用于后续股票持仓与股票映射归类。
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="stock-type-add-input">股票类型名称</Label>
                    <Input
                      id="stock-type-add-input"
                      ref={inputRef}
                      value={draftName}
                      onChange={(e) => {
                        setDraftName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="例如: 美股, 马股, ETF, 债券..."
                      disabled={submitting}
                      aria-invalid={Boolean(formError)}
                    />
                    {formError && (
                      <p
                        role="alert"
                        className="flex items-center gap-1.5 text-xs text-destructive"
                      >
                        <AlertCircle className="size-3.5 shrink-0" />
                        {formError}
                      </p>
                    )}
                  </div>
                </CardContent>

                <CardFooter className="justify-end gap-2 border-t border-border/60 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCancelForm}
                    disabled={submitting}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    disabled={submitting || draftName.trim().length === 0}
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

          {mode === "edit" && selectedType !== null && (
            <Card className="mx-auto w-full max-w-xl">
              <form onSubmit={handleSaveSubmit}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>编辑股票类型</CardTitle>
                    {isDirty && <Badge variant="outline">未保存</Badge>}
                  </div>
                  <CardDescription>
                    修改当前选中的股票类型名称，或将其从分类列表中删除。
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="stock-type-edit-input">股票类型名称</Label>
                    <Input
                      id="stock-type-edit-input"
                      ref={inputRef}
                      value={draftName}
                      onChange={(e) => {
                        setDraftName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="请输入股票类型名称"
                      disabled={submitting}
                      aria-invalid={Boolean(formError)}
                    />
                    {formError && (
                      <p
                        role="alert"
                        className="flex items-center gap-1.5 text-xs text-destructive"
                      >
                        <AlertCircle className="size-3.5 shrink-0" />
                        {formError}
                      </p>
                    )}
                  </div>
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
                      submitting || !isDirty || draftName.trim().length === 0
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
            <AlertDialogTitle>删除股票类型</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除 &ldquo;{selectedType}&rdquo; 吗？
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
