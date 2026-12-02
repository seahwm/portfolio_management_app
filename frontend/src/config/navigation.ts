import {
  ArrowLeftRight,
  Bookmark,
  Calculator,
  Home,
  LayoutGrid,
  List,
  Tag,
  type LucideIcon,
} from "lucide-react";

export type NavRouteId =
  | "dashboard"
  | "snapshot"
  | "assetType"
  | "stockType"
  | "stockMapping"
  | "dcaSimulation"
  | "snapshotCompare";

export interface NavItem {
  id: NavRouteId;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "总览", icon: Home },
  { id: "snapshot", label: "资产管理", icon: LayoutGrid },
  { id: "assetType", label: "资产类型", icon: Tag },
  { id: "stockType", label: "股票类型", icon: List },
  { id: "stockMapping", label: "股票映射", icon: Bookmark },
  { id: "dcaSimulation", label: "定投模拟", icon: Calculator },
  { id: "snapshotCompare", label: "快照对比", icon: ArrowLeftRight },
];
