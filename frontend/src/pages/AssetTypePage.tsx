import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Info,
  Loader2,
  Lock,
  Plus,
  Save,
  Search,
  Tag,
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUnsavedChanges } from "@/contexts/UnsavedChangesContext";
import { cn } from "@/lib/utils";
import {
  assetTypeApi,
  extractErrorMessage,
  type AssetTypeItem,
} from "@/services/assetTypeApi";

type PanelMode = "idle" | "add" | "edit";

type PendingAction =
  | { type: "select"; item: AssetTypeItem }
  | { type: "add" }
  | null;

type AssetTypeDraft = Omit<AssetTypeItem, "sysRec">;

const EMPTY_DRAFT: AssetTypeDraft = {
  name: "",
  isDebt: false,
  isRetirement: false,
  isValOnly: false,
  isParent: false,
};

interface FlagOption {
  key: keyof Omit<AssetTypeDraft, "name">;
  label: string;
  description: string;
}

const FLAG_OPTIONS: FlagOption[] = [
  {
    key: "isDebt",
    label: "债务",
    description: "计入净资产统计时作为负债扣除",
  },
  {
    key: "isRetirement",
    label: "退休金",
    description: "归类为退休金或公积金等长期锁定资产",
  },
  {
    key: "isValOnly",
    label: "存款",
    description: "仅记录当前估值，不包含成本与持仓明细",
  },
  {
    key: "isParent",
    label: "父母投资",
    description: "标记为归属父母账户的投资资产",
  },
];

function getActiveFlagLabels(item: AssetTypeItem): string[] {
  const labels: string[] = [];
  if (item.isDebt) labels.push("债务");
  if (item.isRetirement) labels.push("退休金");
  if (item.isValOnly) labels.push("存款");
  if (item.isParent) labels.push("父母投资");
  return labels;
}

export function AssetTypePage() {
  const { setDirty } = useUnsavedChanges();

  const [assetTypes, setAssetTypes] = useState<AssetTypeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [mode, setMode] = useState<PanelMode>("idle");
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [draft, setDraft] = useState<AssetTypeDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const selectedItem = useMemo(
    () =>
      selectedName !== null
        ? assetTypes.find((t) => t.name === selectedName) ?? null
        : null,
    [assetTypes, selectedName]
  );

  const isReadOnly = mode === "edit" && Boolean(selectedItem?.sysRec);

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

  const loadAssetTypes = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const items = await assetTypeApi.list();
      setAssetTypes(items);
    } catch (err) {
      setLoadError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssetTypes();
  }, [loadAssetTypes]);

  const isDirty = useMemo(() => {
    if (mode === "add") {
      return (
        draft.name.trim().length > 0 ||
        draft.isDebt ||
        draft.isRetirement ||
        draft.isValOnly ||
        draft.isParent
      );
    }
    if (mode === "edit" && selectedItem !== null) {
      if (selectedItem.sysRec) {
        return false;
      }
      return (
        draft.name.trim() !== selectedItem.name ||
        draft.isDebt !== selectedItem.isDebt ||
        draft.isRetirement !== selectedItem.isRetirement ||
        draft.isValOnly !== selectedItem.isValOnly ||
        draft.isParent !== selectedItem.isParent
      );
    }
    return false;
  }, [mode, draft, selectedItem]);

  useEffect(() => {
    setDirty(isDirty);
  }, [isDirty, setDirty]);

  useEffect(() => {
    if (mode === "add" || (mode === "edit" && !isReadOnly)) {
      const id = window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [mode, selectedName, isReadOnly]);

  const filteredAssetTypes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return assetTypes;
    }
    return assetTypes.filter((item) => {
      if (item.name.toLowerCase().includes(q)) {
        return true;
      }
      return getActiveFlagLabels(item).some((label) =>
        label.toLowerCase().includes(q)
      );
    });
  }, [assetTypes, searchQuery]);

  const applySelectItem = useCallback((item: AssetTypeItem) => {
    setMode("edit");
    setSelectedName(item.name);
    setDraft({
      name: item.name,
      isDebt: item.isDebt,
      isRetirement: item.isRetirement,
      isValOnly: item.isValOnly,
      isParent: item.isParent,
    });
    setFormError(null);
  }, []);

  const applyEnterAddMode = useCallback(() => {
    setMode("add");
    setSelectedName(null);
    setDraft(EMPTY_DRAFT);
    setFormError(null);
  }, []);

  const handleSelectItem = (item: AssetTypeItem) => {
    if (mode === "edit" && selectedName === item.name) {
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

  const updateFlag = (
    key: keyof Omit<AssetTypeDraft, "name">,
    checked: boolean
  ) => {
    setDraft((prev) => ({ ...prev, [key]: checked }));
    if (formError) setFormError(null);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.name.trim();
    if (!trimmed) {
      setFormError("请输入资产类型名称");
      return;
    }
    if (assetTypes.some((item) => item.name === trimmed)) {
      setFormError("该资产类型已存在");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await assetTypeApi.add({ ...draft, name: trimmed });
      setAssetTypes(updated);
      setMode("idle");
      setSelectedName(null);
      setDraft(EMPTY_DRAFT);
      showToast(`已添加资产类型「${trimmed}」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItem === null || selectedItem.sysRec) {
      return;
    }
    const trimmed = draft.name.trim();
    if (!trimmed) {
      setFormError("请输入资产类型名称");
      return;
    }
    if (
      trimmed !== selectedItem.name &&
      assetTypes.some((item) => item.name === trimmed)
    ) {
      setFormError("该资产类型已存在");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await assetTypeApi.update(selectedItem.name, {
        ...draft,
        name: trimmed,
      });
      setAssetTypes(updated);
      setSelectedName(trimmed);
      setDraft((prev) => ({ ...prev, name: trimmed }));
      showToast(`已保存资产类型「${trimmed}」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (selectedItem === null || selectedItem.sysRec) {
      return;
    }
    const targetName = selectedItem.name;
    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await assetTypeApi.remove(targetName);
      setAssetTypes(updated);
      setDeleteDialogOpen(false);
      setMode("idle");
      setSelectedName(null);
      setDraft(EMPTY_DRAFT);
      showToast(`已删除资产类型「${targetName}」`);
    } catch (err) {
      setDeleteDialogOpen(false);
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelForm = () => {
    setMode("idle");
    setSelectedName(null);
    setDraft(EMPTY_DRAFT);
    setFormError(null);
  };

  const renderFlagOptions = (disabled: boolean, idPrefix: string) => (
    <div className="space-y-2.5">
      <Label>分类属性</Label>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {FLAG_OPTIONS.map((option) => {
          const checked = draft[option.key];
          const inputId = `${idPrefix}-${option.key}`;
          return (
            <label
              key={option.key}
              htmlFor={inputId}
              className={cn(
                "flex items-start gap-3 rounded-lg border p-3.5 transition-colors",
                disabled
                  ? checked
                    ? "cursor-not-allowed border-selection-border/60 bg-selection/35 opacity-85"
                    : "cursor-not-allowed border-border/60 bg-muted/30 opacity-75"
                  : checked
                    ? "cursor-pointer border-selection-border bg-selection/60"
                    : "cursor-pointer border-border bg-background hover:bg-muted/40"
              )}
            >
              <Checkbox
                id={inputId}
                checked={checked}
                disabled={disabled}
                onCheckedChange={(val) => updateFlag(option.key, val === true)}
                className="mt-0.5"
              />
              <div className="space-y-0.5 leading-snug">
                <span className="block text-sm font-medium text-foreground">
                  {option.label}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {option.description}
                </span>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      {/* Top Header Bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-border bg-background px-6 py-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              资产类型
            </h1>
            <Badge variant="secondary">{assetTypes.length} 项</Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            配置资产分类及其统计属性（债务、退休金、存款、父母投资），重命名时自动同步历史快照引用
          </p>
        </div>

        <Button onClick={handleAddClick} disabled={submitting}>
          <Plus className="size-4" />
          添加资产类型
        </Button>
      </header>

      {/* Master-Detail Content Area (2 : 3 ratio matching original WinUI layout) */}
      <div className="grid min-h-0 flex-1 grid-cols-12">
        {/* Left List Pane */}
        <section
          aria-label="资产类型列表"
          className="col-span-5 flex min-h-0 flex-col border-r border-border bg-muted/20"
        >
          {/* Search Input */}
          <div className="shrink-0 border-b border-border/60 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索资产类型或属性..."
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
                正在加载资产类型...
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
                  onClick={() => void loadAssetTypes()}
                >
                  重试
                </Button>
              </div>
            ) : filteredAssetTypes.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center gap-2 text-center">
                <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Tag className="size-5" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  {assetTypes.length === 0 ? "暂无资产类型" : "未找到匹配项"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {assetTypes.length === 0
                    ? "点击右上角「添加资产类型」开始创建"
                    : "尝试更换其他搜索关键词"}
                </p>
              </div>
            ) : (
              <ul className="space-y-1" role="listbox" aria-label="资产类型">
                {filteredAssetTypes.map((item) => {
                  const isSelected =
                    mode === "edit" && selectedName === item.name;
                  const flagLabels = getActiveFlagLabels(item);

                  return (
                    <li
                      key={item.name}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectItem(item)}
                        className={cn(
                          "group relative flex w-full items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer",
                          isSelected
                            ? "border-selection-border bg-selection text-selection-foreground shadow-2xs"
                            : "border-transparent text-muted-foreground hover:bg-background/80 hover:text-foreground"
                        )}
                      >
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-selection-indicator"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "size-1.5 shrink-0 rounded-full transition-colors",
                                isSelected
                                  ? "bg-selection-indicator"
                                  : "bg-muted-foreground/30 group-hover:bg-muted-foreground/60"
                              )}
                            />
                            <span
                              className={cn(
                                "truncate text-sm",
                                isSelected ? "font-semibold" : "font-normal"
                              )}
                            >
                              {item.name}
                            </span>
                            {item.sysRec && (
                              <Badge
                                variant="secondary"
                                className={cn(
                                  "px-1.5 py-0 text-[10px] font-normal",
                                  isSelected &&
                                    "bg-background/80 text-selection-foreground"
                                )}
                              >
                                <Lock className="size-2.5" />
                                系统
                              </Badge>
                            )}
                          </div>

                          {flagLabels.length > 0 && (
                            <div className="flex flex-wrap gap-1 pl-3.5">
                              {flagLabels.map((label) => (
                                <span
                                  key={label}
                                  className={cn(
                                    "rounded px-1.5 py-0.5 text-[11px] leading-none",
                                    label === "债务"
                                      ? "bg-destructive/15 text-destructive"
                                      : isSelected
                                        ? "bg-background/80 text-selection-foreground/90"
                                        : "bg-muted text-muted-foreground"
                                  )}
                                >
                                  {label}
                                </span>
                              ))}
                            </div>
                          )}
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
          aria-label="资产类型详情"
          className="col-span-7 flex min-h-0 flex-col overflow-y-auto bg-background p-6"
        >
          {mode === "idle" && (
            <div className="flex flex-1 items-center justify-center">
              <div className="flex max-w-xs flex-col items-center gap-3 text-center">
                <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
                  <Tag className="size-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    选择或添加资产类型
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    点击左侧列表中的任意资产类型查看或编辑属性，或点击右上角按钮新增分类。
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
                    <CardTitle>添加资产类型</CardTitle>
                    {isDirty && <Badge variant="outline">未保存</Badge>}
                  </div>
                  <CardDescription>
                    定义新的资产类别及其统计规则，用于资产快照归类与净资产计算。
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="asset-type-add-name">资产类型名称</Label>
                    <Input
                      id="asset-type-add-name"
                      ref={inputRef}
                      value={draft.name}
                      onChange={(e) => {
                        setDraft((prev) => ({ ...prev, name: e.target.value }));
                        if (formError) setFormError(null);
                      }}
                      placeholder="例如: 股票, 基金, 房产..."
                      disabled={submitting}
                      aria-invalid={Boolean(formError)}
                    />
                  </div>

                  {renderFlagOptions(submitting, "add")}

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
                    onClick={handleCancelForm}
                    disabled={submitting}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    disabled={submitting || draft.name.trim().length === 0}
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
                    <CardTitle>编辑资产类型</CardTitle>
                    {isReadOnly ? (
                      <Badge variant="secondary">
                        <Lock className="size-3" />
                        系统内置（只读）
                      </Badge>
                    ) : isDirty ? (
                      <Badge variant="outline">未保存</Badge>
                    ) : null}
                  </div>
                  <CardDescription>
                    {isReadOnly
                      ? "查看系统内置资产类型的预设属性。"
                      : "修改资产类型名称或属性，保存后将同步更新本地数据。"}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-5">
                  {isReadOnly && (
                    <div
                      role="note"
                      className="flex items-start gap-2.5 rounded-lg border border-blue-500/25 bg-blue-500/[0.06] px-3.5 py-3 text-xs leading-relaxed text-blue-700 dark:border-blue-400/25 dark:bg-blue-400/10 dark:text-blue-300"
                    >
                      <Info className="mt-0.5 size-4 shrink-0" />
                      <span>
                        此资产类型为系统内置记录（只读），无法修改或删除。
                      </span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="asset-type-edit-name">资产类型名称</Label>
                    <Input
                      id="asset-type-edit-name"
                      ref={inputRef}
                      value={draft.name}
                      onChange={(e) => {
                        setDraft((prev) => ({ ...prev, name: e.target.value }));
                        if (formError) setFormError(null);
                      }}
                      placeholder="请输入资产类型名称"
                      disabled={submitting || isReadOnly}
                      aria-invalid={Boolean(formError)}
                    />
                  </div>

                  {renderFlagOptions(submitting || isReadOnly, "edit")}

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
                    disabled={submitting || isReadOnly}
                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                    删除
                  </Button>

                  <Button
                    type="submit"
                    disabled={
                      submitting ||
                      isReadOnly ||
                      !isDirty ||
                      draft.name.trim().length === 0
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
            <AlertDialogTitle>删除资产类型</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除 &ldquo;{selectedItem?.name}&rdquo; 吗？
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
