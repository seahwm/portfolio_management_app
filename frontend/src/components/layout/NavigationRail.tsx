import { Moon, PanelLeftClose, PanelLeftOpen, Sun, Wallet } from "lucide-react";
import { NAV_ITEMS, type NavRouteId } from "@/config/navigation";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface NavigationRailProps {
  activeRoute: NavRouteId;
  onSelectRoute: (route: NavRouteId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export function NavigationRail({
  activeRoute,
  onSelectRoute,
  collapsed,
  onToggleCollapse,
  theme,
  onToggleTheme,
}: NavigationRailProps) {
  return (
    <aside
      aria-label="主导航"
      className={cn(
        "flex h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out",
        collapsed ? "w-[68px]" : "w-56"
      )}
    >
      {/* Header / Brand */}
      <div
        className={cn(
          "flex h-14 items-center border-b border-sidebar-border/60 px-3",
          collapsed ? "justify-center" : "justify-between"
        )}
      >
        {!collapsed && (
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Wallet className="size-4" />
            </div>
            <span className="truncate text-sm font-semibold tracking-tight">
              资产管理
            </span>
          </div>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
              className="size-8 shrink-0 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {collapsed ? "展开导航栏" : "收起导航栏"}
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeRoute === item.id;

          const button = (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectRoute(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "group relative flex w-full items-center rounded-lg border text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                collapsed ? "h-10 justify-center px-0" : "h-10 gap-3 px-3",
                isActive
                  ? "border-selection-border bg-selection font-semibold text-selection-foreground shadow-2xs"
                  : "border-transparent text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-selection-indicator"
                />
              )}
              <Icon
                className={cn(
                  "size-[18px] shrink-0 transition-colors",
                  isActive
                    ? "text-selection-indicator"
                    : "text-muted-foreground group-hover:text-sidebar-foreground"
                )}
              />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );

          if (collapsed) {
            return (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>{button}</TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            );
          }

          return button;
        })}
      </nav>

      {/* Footer Utility: Theme Toggle */}
      <div className="border-t border-sidebar-border/60 p-2.5">
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onToggleTheme}
                aria-label={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
                className="mx-auto flex size-10 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
              >
                {theme === "dark" ? (
                  <Sun className="size-[18px]" />
                ) : (
                  <Moon className="size-[18px]" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {theme === "dark" ? "浅色模式" : "深色模式"}
            </TooltipContent>
          </Tooltip>
        ) : (
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground cursor-pointer"
          >
            {theme === "dark" ? (
              <Sun className="size-[18px] shrink-0" />
            ) : (
              <Moon className="size-[18px] shrink-0" />
            )}
            <span className="truncate">
              {theme === "dark" ? "浅色模式" : "深色模式"}
            </span>
          </button>
        )}
      </div>
    </aside>
  );
}
