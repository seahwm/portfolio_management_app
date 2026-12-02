import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CloudDownload,
  Loader2,
  Plus,
  Save,
  Search,
  StickyNote,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { SnapshotStockUpdateView } from "@/components/snapshot/SnapshotStockUpdateView";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUnsavedChanges } from "@/contexts/UnsavedChangesContext";
import { cn } from "@/lib/utils";
import type { AssetTypeItem } from "@/services/assetTypeApi";
import {
  extractErrorMessage,
  formatMoney,
  snapshotApi,
  type SnapshotAsset,
  type SnapshotRecord,
} from "@/services/snapshotApi";

interface SnapshotUpdateViewProps {
  snapshot: SnapshotRecord;
  assetTypes: AssetTypeItem[];
  onBack: () => void;
  onSnapshotsUpdated: (
    snapshots: SnapshotRecord[],
    nextSnapshotDate?: string
  ) => void;
}

type DetailMode = "idle" | "add" | "edit";

type PendingAction =
  | { type: "back" }
  | { type: "select"; index: number }
  | { type: "add" }
  | { type: "openStocks"; index: number }
  | null;

interface AssetDraft {
  name: string;
  type: string;
  cost: string;
  value: string;
  currency: string;
  remark: string;
  remarkOnly: boolean;
}

const EMPTY_ASSET_DRAFT: AssetDraft = {
  name: "",
  type: "",
  cost: "",
  value: "",
  currency: "MYR",
  remark: "",
  remarkOnly: false,
};

function parseNumberOrZero(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function assetToDraft(asset: SnapshotAsset): AssetDraft {
  return {
    name: asset.name,
    type: asset.type,
    cost: asset.cost === 0 ? "0" : String(asset.cost),
    value: asset.value === 0 ? "0" : String(asset.value),
    currency: asset.currency || "MYR",
    remark: asset.remark ?? "",
    remarkOnly: Boolean(asset.remarkOnly),
  };
}

function getProfitLossRate(cost: number, value: number): {
  text: string;
  tone: "profit" | "loss" | "neutral";
} | null {
  if (cost <= 0) return null;
  const rate = ((value - cost) / cost) * 100;
  if (rate > 0) {
    return { text: `(+${rate.toFixed(2)}%)`, tone: "profit" };
  }
  if (rate < 0) {
    return { text: `(${rate.toFixed(2)}%)`, tone: "loss" };
  }
  return { text: "(0.00%)", tone: "neutral" };
}

export function SnapshotUpdateView({
  snapshot,
  assetTypes,
  onBack,
  onSnapshotsUpdated,
}: SnapshotUpdateViewProps) {
  const { setDirty } = useUnsavedChanges();

  // Level 3 navigation state: which asset index is currently showing its Stock holdings view
  const [editingStocksAssetIndex, setEditingStocksAssetIndex] = useState<
    number | null
  >(null);

  // Top-level snapshot metadata draft
  const [dateInput, setDateInput] = useState(snapshot.date);
  const [usdRateInput, setUsdRateInput] = useState(
    snapshot.usdRate > 0 ? String(snapshot.usdRate) : ""
  );
  const [metaError, setMetaError] = useState<string | null>(null);
  const [savingMeta, setSavingMeta] = useState(false);

  // Asset list & detail panel state
  const [searchQuery, setSearchQuery] = useState("");
  const [mode, setMode] = useState<DetailMode>("idle");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [assetDraft, setAssetDraft] = useState<AssetDraft>(EMPTY_ASSET_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [importingMoomoo, setImportingMoomoo] = useState(false);

  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const assetTypeMap = useMemo(() => {
    const map = new Map<string, AssetTypeItem>();
    for (const at of assetTypes) {
      map.set(at.name, at);
    }
    return map;
  }, [assetTypes]);

  const selectedAsset: SnapshotAsset | null = useMemo(() => {
    if (selectedIndex === null) return null;
    return snapshot.assets[selectedIndex] ?? null;
  }, [snapshot.assets, selectedIndex]);

  const editingStocksAsset: SnapshotAsset | null = useMemo(() => {
    if (editingStocksAssetIndex === null) return null;
    return snapshot.assets[editingStocksAssetIndex] ?? null;
  }, [snapshot.assets, editingStocksAssetIndex]);

  const draftAssetType = useMemo(
    () => (assetDraft.type ? assetTypeMap.get(assetDraft.type) ?? null : null),
    [assetDraft.type, assetTypeMap]
  );

  const hideCostField = Boolean(
    draftAssetType && (draftAssetType.isValOnly || draftAssetType.isDebt)
  );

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

  // Sync top-bar inputs if snapshot changes from outside
  useEffect(() => {
    setDateInput(snapshot.date);
    setUsdRateInput(snapshot.usdRate > 0 ? String(snapshot.usdRate) : "");
  }, [snapshot.date, snapshot.usdRate]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setDirty(false);
    };
  }, [setDirty]);

  const isMetaDirty = useMemo(() => {
    if (dateInput.trim() !== snapshot.date) {
      return true;
    }
    const parsedRate = parseNumberOrZero(usdRateInput);
    if (Number.isNaN(parsedRate)) {
      return true;
    }
    return parsedRate !== snapshot.usdRate;
  }, [dateInput, usdRateInput, snapshot.date, snapshot.usdRate]);

  const isInnerDirty = useMemo(() => {
    if (mode === "add") {
      const parsedCost = parseNumberOrZero(assetDraft.cost);
      const parsedVal = parseNumberOrZero(assetDraft.value);
      return (
        assetDraft.name.trim().length > 0 ||
        assetDraft.type.length > 0 ||
        assetDraft.remark.trim().length > 0 ||
        assetDraft.remarkOnly ||
        (!hideCostField &&
          assetDraft.cost.trim().length > 0 &&
          parsedCost !== 0) ||
        (assetDraft.value.trim().length > 0 && parsedVal !== 0)
      );
    }

    if (mode === "edit" && selectedAsset !== null) {
      const parsedCost = parseNumberOrZero(assetDraft.cost);
      const parsedVal = parseNumberOrZero(assetDraft.value);
      return (
        assetDraft.name.trim() !== selectedAsset.name ||
        assetDraft.type !== selectedAsset.type ||
        assetDraft.currency !== (selectedAsset.currency || "MYR") ||
        assetDraft.remark.trim() !== (selectedAsset.remark ?? "") ||
        assetDraft.remarkOnly !== Boolean(selectedAsset.remarkOnly) ||
        (!hideCostField &&
          (Number.isNaN(parsedCost) || parsedCost !== selectedAsset.cost)) ||
        Number.isNaN(parsedVal) ||
        parsedVal !== selectedAsset.value
      );
    }

    return false;
  }, [mode, assetDraft, selectedAsset, hideCostField]);

  useEffect(() => {
    if (editingStocksAssetIndex === null) {
      setDirty(isMetaDirty || isInnerDirty);
    }
  }, [editingStocksAssetIndex, isMetaDirty, isInnerDirty, setDirty]);

  useEffect(() => {
    if (editingStocksAssetIndex === null && (mode === "add" || mode === "edit")) {
      const id = window.requestAnimationFrame(() => {
        nameInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [editingStocksAssetIndex, mode, selectedIndex]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.assets
      .map((asset, index) => ({ asset, index }))
      .filter(({ asset }) => {
        if (!q) return true;
        return (
          asset.name.toLowerCase().includes(q) ||
          asset.type.toLowerCase().includes(q) ||
          asset.remark.toLowerCase().includes(q) ||
          asset.currency.toLowerCase().includes(q) ||
          (asset.remarkOnly && ("仅备注".includes(q) || "remark only".includes(q)))
        );
      });
  }, [snapshot.assets, searchQuery]);

  const applySelectAsset = useCallback(
    (index: number) => {
      const target = snapshot.assets[index];
      if (!target) return;
      setMode("edit");
      setSelectedIndex(index);
      setAssetDraft(assetToDraft(target));
      setFormError(null);
    },
    [snapshot.assets]
  );

  const applyEnterAddMode = useCallback(() => {
    setMode("add");
    setSelectedIndex(null);
    setAssetDraft(EMPTY_ASSET_DRAFT);
    setFormError(null);
  }, []);

  const handleBackClick = () => {
    if (isMetaDirty || isInnerDirty) {
      setPendingAction({ type: "back" });
      return;
    }
    onBack();
  };

  const handleSelectAsset = (index: number) => {
    if (mode === "edit" && selectedIndex === index) {
      return;
    }
    if (isInnerDirty) {
      setPendingAction({ type: "select", index });
      return;
    }
    applySelectAsset(index);
  };

  const handleAddAssetClick = () => {
    if (mode === "add") {
      nameInputRef.current?.focus();
      return;
    }
    if (isInnerDirty) {
      setPendingAction({ type: "add" });
      return;
    }
    applyEnterAddMode();
  };

  const handleOpenStocksClick = (index: number) => {
    if (isInnerDirty) {
      setPendingAction({ type: "openStocks", index });
      return;
    }
    setEditingStocksAssetIndex(index);
  };

  const handleConfirmDiscard = () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    if (action.type === "back") {
      setDirty(false);
      onBack();
    } else if (action.type === "select") {
      applySelectAsset(action.index);
    } else if (action.type === "add") {
      applyEnterAddMode();
    } else if (action.type === "openStocks") {
      const target = snapshot.assets[action.index];
      if (target) {
        setAssetDraft(assetToDraft(target));
      }
      setEditingStocksAssetIndex(action.index);
    }
  };

  const handleSaveSnapshotMeta = async () => {
    const trimmedDate = dateInput.trim();
    if (!trimmedDate) {
      setMetaError("请选择记录日期");
      return;
    }
    const parsedRate = parseNumberOrZero(usdRateInput);
    if (Number.isNaN(parsedRate) || parsedRate < 0) {
      setMetaError("请输入有效的美元汇率");
      return;
    }

    setSavingMeta(true);
    setMetaError(null);
    try {
      const updated = await snapshotApi.updateMeta(
        snapshot.date,
        trimmedDate,
        parsedRate
      );
      onSnapshotsUpdated(updated, trimmedDate);
      showToast("已保存快照日期与汇率");
    } catch (err) {
      setMetaError(extractErrorMessage(err));
    } finally {
      setSavingMeta(false);
    }
  };

  const handleImportMoomoo = async () => {
    setImportingMoomoo(true);
    setFormError(null);
    try {
      const updated = await snapshotApi.importMoomoo(snapshot.date);
      onSnapshotsUpdated(updated, snapshot.date);
      setMode("idle");
      setSelectedIndex(null);
      setAssetDraft(EMPTY_ASSET_DRAFT);
      showToast("已自动导入 Moomoo 股票资产与持仓明细");
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setImportingMoomoo(false);
    }
  };

  const handleTypeChange = (nextType: string) => {
    const at = assetTypeMap.get(nextType);
    const shouldZeroCost = Boolean(at && (at.isValOnly || at.isDebt));
    setAssetDraft((prev) => ({
      ...prev,
      type: nextType,
      cost: shouldZeroCost ? "0" : prev.cost,
    }));
    if (formError) setFormError(null);
  };

  const handleAddAssetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = assetDraft.name.trim();
    if (!trimmedName) {
      setFormError("请输入资产名称");
      return;
    }
    if (!assetDraft.remarkOnly && !assetDraft.type) {
      setFormError("请选择资产类型");
      return;
    }
    const parsedCost = hideCostField ? 0 : parseNumberOrZero(assetDraft.cost);
    const parsedValue = parseNumberOrZero(assetDraft.value);
    if (Number.isNaN(parsedCost)) {
      setFormError("请输入有效的成本数字");
      return;
    }
    if (Number.isNaN(parsedValue)) {
      setFormError("请输入有效的价值数字");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await snapshotApi.addAsset(snapshot.date, {
        name: trimmedName,
        type: assetDraft.type,
        cost: parsedCost,
        value: parsedValue,
        currency: assetDraft.currency || "MYR",
        remark: assetDraft.remark.trim(),
        remarkOnly: assetDraft.remarkOnly,
      });
      onSnapshotsUpdated(updated, snapshot.date);
      setMode("idle");
      setSelectedIndex(null);
      setAssetDraft(EMPTY_ASSET_DRAFT);
      showToast(`已添加资产「${trimmedName}」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAssetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIndex === null || selectedAsset === null) return;

    const trimmedName = assetDraft.name.trim();
    if (!trimmedName) {
      setFormError("请输入资产名称");
      return;
    }
    if (!assetDraft.remarkOnly && !assetDraft.type) {
      setFormError("请选择资产类型");
      return;
    }
    const parsedCost = hideCostField ? 0 : parseNumberOrZero(assetDraft.cost);
    const parsedValue = parseNumberOrZero(assetDraft.value);
    if (Number.isNaN(parsedCost)) {
      setFormError("请输入有效的成本数字");
      return;
    }
    if (Number.isNaN(parsedValue)) {
      setFormError("请输入有效的价值数字");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await snapshotApi.updateAsset(
        snapshot.date,
        selectedIndex,
        {
          name: trimmedName,
          type: assetDraft.type,
          cost: parsedCost,
          value: parsedValue,
          currency: assetDraft.currency || "MYR",
          remark: assetDraft.remark.trim(),
          remarkOnly: assetDraft.remarkOnly,
        }
      );
      onSnapshotsUpdated(updated, snapshot.date);
      setAssetDraft({
        name: trimmedName,
        type: assetDraft.type,
        cost: parsedCost === 0 ? "0" : String(parsedCost),
        value: parsedValue === 0 ? "0" : String(parsedValue),
        currency: assetDraft.currency || "MYR",
        remark: assetDraft.remark.trim(),
        remarkOnly: assetDraft.remarkOnly,
      });
      showToast(`已保存资产「${trimmedName}」`);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteAsset = async () => {
    if (selectedIndex === null || selectedAsset === null) return;
    const targetName = selectedAsset.name;
    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await snapshotApi.removeAsset(
        snapshot.date,
        selectedIndex
      );
      onSnapshotsUpdated(updated, snapshot.date);
      setDeleteDialogOpen(false);
      setMode("idle");
      setSelectedIndex(null);
      setAssetDraft(EMPTY_ASSET_DRAFT);
      showToast(`已删除资产「${targetName}」`);
    } catch (err) {
      setDeleteDialogOpen(false);
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelAdd = () => {
    setMode("idle");
    setSelectedIndex(null);
    setAssetDraft(EMPTY_ASSET_DRAFT);
    setFormError(null);
  };

  // Level 3: Stock Holdings Editor
  if (editingStocksAssetIndex !== null && editingStocksAsset !== null) {
    return (
      <SnapshotStockUpdateView
        snapshot={snapshot}
        assetIndex={editingStocksAssetIndex}
        asset={editingStocksAsset}
        onBack={() => {
          const returnIdx = editingStocksAssetIndex;
          setEditingStocksAssetIndex(null);
          const refreshed = snapshot.assets[returnIdx];
          if (refreshed) {
            setSelectedIndex(returnIdx);
            setMode("edit");
            setAssetDraft(assetToDraft(refreshed));
          }
        }}
        onSnapshotsUpdated={(updated) => {
          onSnapshotsUpdated(updated, snapshot.date);
        }}
      />
    );
  }

  const renderAssetFormFields = (idPrefix: string) => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {/* Row 0: 资产名称 & 资产类型 */}
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-name`}>资产名称</Label>
        <Input
          id={`${idPrefix}-name`}
          ref={nameInputRef}
          value={assetDraft.name}
          onChange={(e) => {
            setAssetDraft((prev) => ({ ...prev, name: e.target.value }));
            if (formError) setFormError(null);
          }}
          placeholder="例如: 定期存款, 股票投资..."
          disabled={submitting || importingMoomoo}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-type`}>资产类型</Label>
        <Select
          value={assetDraft.type || undefined}
          onValueChange={handleTypeChange}
          disabled={submitting || importingMoomoo}
        >
          <SelectTrigger id={`${idPrefix}-type`}>
            <SelectValue placeholder="选择资产类型" />
          </SelectTrigger>
          <SelectContent>
            {assetTypes.map((at) => (
              <SelectItem key={at.name} value={at.name}>
                {at.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Row 1: 成本 (conditionally hidden) & 价值 */}
      {!hideCostField && (
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-cost`}>成本</Label>
          <Input
            id={`${idPrefix}-cost`}
            type="number"
            step="any"
            value={assetDraft.cost}
            onChange={(e) => {
              setAssetDraft((prev) => ({ ...prev, cost: e.target.value }));
              if (formError) setFormError(null);
            }}
            placeholder="0.00"
            disabled={submitting || importingMoomoo}
            className="tabular-nums"
          />
        </div>
      )}

      <div className={cn("space-y-2", hideCostField && "sm:col-span-2")}>
        <Label htmlFor={`${idPrefix}-value`}>价值</Label>
        <Input
          id={`${idPrefix}-value`}
          type="number"
          step="any"
          value={assetDraft.value}
          onChange={(e) => {
            setAssetDraft((prev) => ({ ...prev, value: e.target.value }));
            if (formError) setFormError(null);
          }}
          placeholder="0.00"
          disabled={submitting || importingMoomoo}
          className="tabular-nums"
        />
      </div>

      {/* Row 2: 货币 & 备注 */}
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-currency`}>货币</Label>
        <Select
          value={assetDraft.currency || "MYR"}
          onValueChange={(val) => {
            setAssetDraft((prev) => ({ ...prev, currency: val }));
            if (formError) setFormError(null);
          }}
          disabled={submitting || importingMoomoo}
        >
          <SelectTrigger id={`${idPrefix}-currency`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="MYR">MYR</SelectItem>
            <SelectItem value="USD">USD</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-remark`}>备注 (Remark)</Label>
        <Input
          id={`${idPrefix}-remark`}
          value={assetDraft.remark}
          onChange={(e) => {
            setAssetDraft((prev) => ({ ...prev, remark: e.target.value }));
            if (formError) setFormError(null);
          }}
          placeholder="输入资产备注..."
          disabled={submitting || importingMoomoo}
        />
      </div>

      {/* Row 3: 仅备注 (Remark Only) 开关 */}
      <label
        htmlFor={`${idPrefix}-remark-only`}
        className={cn(
          "sm:col-span-2 flex items-start gap-3 rounded-lg border p-3.5 transition-colors",
          submitting || importingMoomoo
            ? "cursor-not-allowed border-border/60 bg-muted/30 opacity-75"
            : assetDraft.remarkOnly
              ? "cursor-pointer border-amber-500/45 bg-amber-500/[0.08]"
              : "cursor-pointer border-border bg-background hover:bg-muted/40"
        )}
      >
        <Checkbox
          id={`${idPrefix}-remark-only`}
          checked={assetDraft.remarkOnly}
          disabled={submitting || importingMoomoo}
          onCheckedChange={(val) => {
            setAssetDraft((prev) => ({ ...prev, remarkOnly: val === true }));
            if (formError) setFormError(null);
          }}
          className="mt-0.5"
        />
        <div className="space-y-0.5 leading-snug">
          <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            仅备注 (Remark Only)
            {assetDraft.remarkOnly && (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                不参与计算
              </span>
            )}
          </span>
          <span className="block text-xs text-muted-foreground">
            勾选后该条仅用于留档备忘（例如已迁移至其他账户的旧记录），不计入总资产、债务、收益及对比统计。
          </span>
        </div>
      </label>
    </div>
  );

  const isSelectedStockAsset = Boolean(
    selectedAsset &&
      (selectedAsset.type === "股票" ||
        selectedAsset.type.includes("股票") ||
        selectedAsset.stockCount > 0 ||
        assetDraft.type === "股票" ||
        assetDraft.type.includes("股票"))
  );

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      {/* Top Bar: Back + Snapshot Date + USD Rate + Actions */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleBackClick}
            disabled={savingMeta || submitting || importingMoomoo}
          >
            <ArrowLeft className="size-4" />
            返回
          </Button>

          <div className="hidden h-5 w-px bg-border sm:block" />

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="size-4 text-selection-indicator" />
              <Label
                htmlFor="snapshot-edit-date"
                className="text-xs text-muted-foreground"
              >
                记录日期
              </Label>
              <Input
                id="snapshot-edit-date"
                type="date"
                value={dateInput}
                onChange={(e) => {
                  setDateInput(e.target.value);
                  if (metaError) setMetaError(null);
                }}
                disabled={savingMeta}
                className="h-8 w-40 tabular-nums"
              />
            </div>

            <div className="flex items-center gap-2">
              <Label
                htmlFor="snapshot-edit-rate"
                className="text-xs text-muted-foreground"
              >
                美元汇率
              </Label>
              <Input
                id="snapshot-edit-rate"
                type="number"
                step="any"
                min="0"
                value={usdRateInput}
                onChange={(e) => {
                  setUsdRateInput(e.target.value);
                  if (metaError) setMetaError(null);
                }}
                placeholder="例如 4.25"
                disabled={savingMeta}
                className="h-8 w-28 tabular-nums"
              />
            </div>

            {isMetaDirty && <Badge variant="outline">未保存</Badge>}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={isMetaDirty ? "default" : "outline"}
            onClick={() => void handleSaveSnapshotMeta()}
            disabled={savingMeta || !isMetaDirty}
          >
            {savingMeta ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            保存快照
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleAddAssetClick}
            disabled={submitting || importingMoomoo}
          >
            <Plus className="size-4" />
            添加资产
          </Button>
        </div>
      </header>

      {metaError && (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-5 py-2 text-xs text-destructive"
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle className="size-3.5 shrink-0" />
            {metaError}
          </span>
          <button
            type="button"
            onClick={() => setMetaError(null)}
            className="rounded p-0.5 hover:bg-destructive/15 cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Master-Detail Content Area (1 : 1 matching SnapshotUpdate.xaml) */}
      <div className="grid min-h-0 flex-1 grid-cols-12">
        {/* Left: Asset List */}
        <section
          aria-label="快照资产列表"
          className="col-span-6 flex min-h-0 flex-col border-r border-border bg-muted/20"
        >
          {/* Search + Count Bar */}
          <div className="flex shrink-0 items-center gap-2 border-b border-border/60 p-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索资产名称、类型或备注..."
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
            <Badge variant="secondary" className="shrink-0">
              {snapshot.assets.length} 项
            </Badge>
          </div>

          {/* Scrollable Asset List */}
          <div className="flex-1 overflow-y-auto p-3">
            {filteredAssets.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center gap-2 text-center">
                <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Wallet className="size-5" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  {snapshot.assets.length === 0
                    ? "该快照暂无资产记录"
                    : "未找到匹配的资产"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {snapshot.assets.length === 0
                    ? "点击右上角「添加资产」开始录入"
                    : "尝试更换其他搜索关键词"}
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5" role="listbox" aria-label="资产列表">
                {filteredAssets.map(({ asset, index }) => {
                  const isSelected = mode === "edit" && selectedIndex === index;
                  const at = assetTypeMap.get(asset.type);
                  const isStockType = asset.type === "股票";
                  const showCost = !(at && (at.isValOnly || at.isDebt));
                  const pnl = showCost
                    ? getProfitLossRate(asset.cost, asset.value)
                    : null;

                  return (
                    <li
                      key={`${index}-${asset.name}`}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectAsset(index)}
                        className={cn(
                          "group relative flex w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer",
                          isSelected
                            ? "border-selection-border bg-selection text-selection-foreground shadow-2xs"
                            : "border-transparent bg-background/40 text-foreground hover:bg-background/90"
                        )}
                      >
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1/2 left-0 h-7 w-1 -translate-y-1/2 rounded-r-full bg-selection-indicator"
                          />
                        )}

                        {/* Icon */}
                        <div
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-lg",
                            asset.remarkOnly
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                              : isStockType
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                : at?.isDebt
                                  ? "bg-destructive/15 text-destructive"
                                  : "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                          )}
                        >
                          {asset.remarkOnly ? (
                            <StickyNote className="size-4" />
                          ) : isStockType ? (
                            <TrendingUp className="size-4" />
                          ) : (
                            <Wallet className="size-4" />
                          )}
                        </div>

                        {/* Middle: Name, Type, Stock Badge, Remark */}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div
                            className={cn(
                              "truncate text-sm font-semibold",
                              asset.remarkOnly && !isSelected && "text-muted-foreground"
                            )}
                          >
                            {asset.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "truncate text-xs",
                                isSelected
                                  ? "text-selection-foreground/80"
                                  : "text-muted-foreground"
                              )}
                            >
                              {asset.type || "未分类"}
                            </span>
                            {asset.remarkOnly && (
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[10px] font-medium leading-none",
                                  isSelected
                                    ? "bg-background/85 text-amber-700 dark:text-amber-300"
                                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                )}
                              >
                                仅备注
                              </span>
                            )}
                            {(isStockType || asset.stockCount > 0) && (
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[10px] font-medium leading-none",
                                  isSelected
                                    ? "bg-background/80 text-selection-foreground"
                                    : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                )}
                              >
                                股票持仓
                                {asset.stockCount > 0
                                  ? ` · ${asset.stockCount}`
                                  : ""}
                              </span>
                            )}
                          </div>
                          {asset.remark && (
                            <p
                              className={cn(
                                "truncate text-[11px]",
                                isSelected
                                  ? "text-selection-foreground/70"
                                  : "text-muted-foreground/80"
                              )}
                            >
                              {asset.remark}
                            </p>
                          )}
                        </div>

                        {/* Right: Cost / P&L & Current Value */}
                        <div className="shrink-0 space-y-0.5 text-right tabular-nums">
                          {asset.remarkOnly ? (
                            <>
                              <div
                                className={cn(
                                  "text-[11px] font-medium",
                                  isSelected
                                    ? "text-selection-foreground/80"
                                    : "text-amber-700/85 dark:text-amber-300/85"
                                )}
                              >
                                不计入统计
                              </div>
                              {asset.value !== 0 && (
                                <div className="text-xs text-muted-foreground line-through opacity-65">
                                  {asset.currency} {formatMoney(asset.value)}
                                </div>
                              )}
                            </>
                          ) : (
                            <>
                              {showCost && (
                                <div className="flex items-center justify-end gap-1 text-[11px]">
                                  <span
                                    className={cn(
                                      isSelected
                                        ? "text-selection-foreground/75"
                                        : "text-muted-foreground"
                                    )}
                                  >
                                    均价: {asset.currency}{" "}
                                    {formatMoney(asset.cost)}
                                  </span>
                                  {pnl && (
                                    <span
                                      className={cn(
                                        "font-semibold",
                                        pnl.tone === "profit"
                                          ? "text-emerald-600 dark:text-emerald-400"
                                          : pnl.tone === "loss"
                                            ? "text-red-600 dark:text-red-400"
                                            : "text-muted-foreground"
                                      )}
                                    >
                                      {pnl.text}
                                    </span>
                                  )}
                                </div>
                              )}
                              <div className="flex items-center justify-end gap-1">
                                <span
                                  className={cn(
                                    "text-[11px] font-medium",
                                    isSelected
                                      ? "text-selection-foreground/80"
                                      : "text-muted-foreground"
                                  )}
                                >
                                  现价: {asset.currency}
                                </span>
                                <span className="text-sm font-bold">
                                  {formatMoney(asset.value)}
                                </span>
                              </div>
                            </>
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

        {/* Right: Asset Add / Detail Form */}
        <section
          aria-label="资产详情表单"
          className="col-span-6 flex min-h-0 flex-col overflow-y-auto bg-background p-6"
        >
          {mode === "idle" && (
            <div className="flex flex-1 items-center justify-center">
              <div className="flex max-w-xs flex-col items-center gap-3 text-center">
                <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
                  <Wallet className="size-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    选择或添加资产
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    点击左侧列表中的任意资产查看和编辑详情，或点击右上角「添加资产」新增记录（支持 Moomoo 一键导入）。
                  </p>
                </div>
              </div>
            </div>
          )}

          {mode === "add" && (
            <Card className="mx-auto w-full max-w-2xl">
              <form onSubmit={handleAddAssetSubmit}>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CardTitle>添加资产</CardTitle>
                      {isInnerDirty && <Badge variant="outline">未保存</Badge>}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleImportMoomoo()}
                      disabled={importingMoomoo || submitting}
                    >
                      {importingMoomoo ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <CloudDownload className="size-4" />
                      )}
                      自动添加 Moomoo 资产
                    </Button>
                  </div>
                  <CardDescription>
                    向当前快照（{snapshot.date}）手动录入资产，或通过本地 Moomoo 接口一键导入持仓。
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {renderAssetFormFields("asset-add")}

                  {formError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}
                </CardContent>

                <CardFooter className="justify-end gap-2 border-t border-border/60 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCancelAdd}
                    disabled={submitting || importingMoomoo}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    disabled={
                      submitting ||
                      importingMoomoo ||
                      assetDraft.name.trim().length === 0 ||
                      (!assetDraft.remarkOnly && assetDraft.type.length === 0)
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

          {mode === "edit" && selectedAsset !== null && selectedIndex !== null && (
            <Card className="mx-auto w-full max-w-2xl">
              <form onSubmit={handleSaveAssetSubmit}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>{selectedAsset.name || "资产详情"}</CardTitle>
                    {isInnerDirty && <Badge variant="outline">未保存</Badge>}
                  </div>
                  <CardDescription>
                    编辑该资产的类型、成本、当前价值、币种或备注信息。
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {renderAssetFormFields("asset-edit")}

                  {/* Layer-3 Stock Holdings Shortcut Card */}
                  {isSelectedStockAsset && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-selection-border/70 bg-selection/40 px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          <TrendingUp className="size-4" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-foreground">
                            股票持仓明细
                          </div>
                          <div className="text-xs text-muted-foreground">
                            当前共记录 {selectedAsset.stockCount} 只个股，点击进入管理持股数、成本价、现价与闲置现金
                          </div>
                        </div>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenStocksClick(selectedIndex)}
                        disabled={submitting}
                        className="border-selection-border bg-background hover:bg-selection hover:text-selection-foreground"
                      >
                        管理持仓
                        <ArrowRight className="size-3.5" />
                      </Button>
                    </div>
                  )}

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
                      !isInnerDirty ||
                      assetDraft.name.trim().length === 0 ||
                      (!assetDraft.remarkOnly && assetDraft.type.length === 0)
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

      {/* Delete Asset Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除资产</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除资产 &ldquo;{selectedAsset?.name}&rdquo; 吗？
              {selectedAsset && selectedAsset.stockCount > 0
                ? `（包含 ${selectedAsset.stockCount} 条股票持仓记录）`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDeleteAsset();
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
