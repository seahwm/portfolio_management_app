import { useEffect, useState, type ComponentType } from "react";
import { NavigationRail } from "@/components/layout/NavigationRail";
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
import { TooltipProvider } from "@/components/ui/tooltip";
import type { NavRouteId } from "@/config/navigation";
import {
  UnsavedChangesProvider,
  useUnsavedChanges,
} from "@/contexts/UnsavedChangesContext";
import { AssetSnapshotPage } from "@/pages/AssetSnapshotPage";
import { AssetTypePage } from "@/pages/AssetTypePage";
import { DashboardPage } from "@/pages/DashboardPage";
import { DcaSimulationPage } from "@/pages/DcaSimulationPage";
import { SnapshotComparisonPage } from "@/pages/SnapshotComparisonPage";
import { StockMappingPage } from "@/pages/StockMappingPage";
import { StockTypePage } from "@/pages/StockTypePage";

const PAGE_REGISTRY: Record<NavRouteId, ComponentType> = {
  dashboard: DashboardPage,
  snapshot: AssetSnapshotPage,
  assetType: AssetTypePage,
  stockType: StockTypePage,
  stockMapping: StockMappingPage,
  dcaSimulation: DcaSimulationPage,
  snapshotCompare: SnapshotComparisonPage,
};

type Theme = "light" | "dark";

function getInitialTheme(): Theme {
  const saved = localStorage.getItem("portfolio-theme");
  if (saved === "light" || saved === "dark") {
    return saved;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function AppShell() {
  const { checkIsDirty, setDirty } = useUnsavedChanges();
  const [activeRoute, setActiveRoute] = useState<NavRouteId>("dashboard");
  const [pendingRoute, setPendingRoute] = useState<NavRouteId | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("portfolio-theme", theme);
  }, [theme]);

  const handleSelectRoute = (route: NavRouteId) => {
    if (route === activeRoute) {
      return;
    }
    if (checkIsDirty()) {
      setPendingRoute(route);
      return;
    }
    setActiveRoute(route);
  };

  const handleConfirmRouteSwitch = () => {
    if (!pendingRoute) {
      return;
    }
    const nextRoute = pendingRoute;
    setPendingRoute(null);
    setDirty(false);
    setActiveRoute(nextRoute);
  };

  const ActivePage = PAGE_REGISTRY[activeRoute];

  return (
    <TooltipProvider>
      <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
        <NavigationRail
          activeRoute={activeRoute}
          onSelectRoute={handleSelectRoute}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((prev) => !prev)}
          theme={theme}
          onToggleTheme={() =>
            setTheme((prev) => (prev === "dark" ? "light" : "dark"))
          }
        />

        <main className="flex flex-1 flex-col overflow-hidden bg-background">
          <ActivePage />
        </main>
      </div>

      <AlertDialog
        open={pendingRoute !== null}
        onOpenChange={(open) => {
          if (!open) setPendingRoute(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>未保存</AlertDialogTitle>
            <AlertDialogDescription>
              还有没有保存的内容，确定要放弃更改并切换页面吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRouteSwitch}>
              继续
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TooltipProvider>
  );
}

export function App() {
  return (
    <UnsavedChangesProvider>
      <AppShell />
    </UnsavedChangesProvider>
  );
}

export default App;
