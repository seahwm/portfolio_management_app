using LiveChartsCore;
using LiveChartsCore.SkiaSharpView;
using LiveChartsCore.SkiaSharpView.Painting;
using Microsoft.UI;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Navigation;
using SkiaSharp;
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Globalization;
using System.Linq;
using winui_portfolio.Models;
using winui_portfolio.Services;

namespace winui_portfolio.Views
{
    /// <summary>
    /// 资产大类对比条目 (Category Delta Model)
    /// </summary>
    public class CategoryDeltaItem
    {
        public string CategoryName { get; set; } = string.Empty;
        public decimal BaseValue { get; set; }
        public string BaseValueText => $"RM {BaseValue:N2}";
        public decimal TargetValue { get; set; }
        public string TargetValueText => $"RM {TargetValue:N2}";
        public decimal DeltaValue { get; set; }
        public string DeltaValueText => (DeltaValue >= 0 ? "+RM " : "-RM ") + Math.Abs(DeltaValue).ToString("N2", CultureInfo.InvariantCulture);
        public string DeltaRatioText { get; set; } = string.Empty;
        public Brush DeltaBrush { get; set; } = new SolidColorBrush(Colors.Gray);
    }

    /// <summary>
    /// 个股持仓对比明细条目 (Stock Holdings Diff Model)
    /// </summary>
    public class StockDeltaItem
    {
        public string DisplayName { get; set; } = string.Empty;
        public string SymbolText { get; set; } = string.Empty;

        public string UnitsText { get; set; } = string.Empty;
        public string UnitsStatusText { get; set; } = string.Empty;
        public Brush UnitsBrush { get; set; } = new SolidColorBrush(Colors.Gray);

        public string AvgPriceText { get; set; } = string.Empty;
        public string AvgPriceDeltaText { get; set; } = string.Empty;

        public string CurrentPriceText { get; set; } = string.Empty;
        public string PriceDeltaText { get; set; } = string.Empty;
        public Brush PriceBrush { get; set; } = new SolidColorBrush(Colors.Gray);

        public string MarketValueText { get; set; } = string.Empty;
        public string MarketValueDeltaText { get; set; } = string.Empty;
        public Brush ValueBrush { get; set; } = new SolidColorBrush(Colors.Gray);

        public string ProfitText { get; set; } = string.Empty;
        public string ProfitRateText { get; set; } = string.Empty;
        public Brush ProfitBrush { get; set; } = new SolidColorBrush(Colors.Gray);
    }

    /// <summary>
    /// 快照周期对比与投资归因分析页面 (Snapshot Comparison Page)
    /// </summary>
    public sealed partial class SnapshotComparison : Page
    {
        private bool _isInitializing = true;
        private List<Snapshot> _sortedSnapshots = new();

        private static readonly SolidColorBrush GreenBrush = new(ColorHelper.FromArgb(255, 16, 124, 65));
        private static readonly SolidColorBrush RedBrush = new(ColorHelper.FromArgb(255, 224, 86, 86));
        private static readonly SolidColorBrush BlueBrush = new(ColorHelper.FromArgb(255, 0, 120, 212));
        private static readonly SolidColorBrush NeutralBrush = new(ColorHelper.FromArgb(255, 128, 128, 128));

        public SnapshotComparison()
        {
            InitializeComponent();
            Loaded += SnapshotComparison_Loaded;
        }

        protected override void OnNavigatedTo(NavigationEventArgs e)
        {
            base.OnNavigatedTo(e);
            LoadSnapshots();
        }

        private void SnapshotComparison_Loaded(object sender, RoutedEventArgs e)
        {
            LoadSnapshots();
        }

        private void LoadSnapshots()
        {
            // 按日期倒序排序（最新的在最前）
            _sortedSnapshots = ApplicationDataService.Snapshots
                .OrderByDescending(s => s.Date)
                .ToList();

            if (_sortedSnapshots.Count == 0)
            {
                return;
            }

            _isInitializing = true;

            var baseItems = _sortedSnapshots.Select(s => $"{s.Date:yyyy-MM-dd} (USD: {s.UsdRate:F4})").ToList();
            var targetItems = _sortedSnapshots.Select(s => $"{s.Date:yyyy-MM-dd} (USD: {s.UsdRate:F4})").ToList();

            BaseSnapshotComboBox.ItemsSource = baseItems;
            TargetSnapshotComboBox.ItemsSource = targetItems;

            // 默认设置：对比期为最新快照 (Index 0)，基准期为次新快照 (Index 1)
            TargetSnapshotComboBox.SelectedIndex = 0;
            BaseSnapshotComboBox.SelectedIndex = _sortedSnapshots.Count > 1 ? 1 : 0;

            _isInitializing = false;
            PerformComparison();
        }

        private void SnapshotSelection_Changed(object sender, SelectionChangedEventArgs e)
        {
            if (_isInitializing) return;
            PerformComparison();
        }

        private void PerformComparison()
        {
            int baseIndex = BaseSnapshotComboBox.SelectedIndex;
            int targetIndex = TargetSnapshotComboBox.SelectedIndex;

            if (baseIndex < 0 || targetIndex < 0 ||
                baseIndex >= _sortedSnapshots.Count || targetIndex >= _sortedSnapshots.Count)
            {
                return;
            }

            Snapshot baseSnapshot = _sortedSnapshots[baseIndex];
            Snapshot targetSnapshot = _sortedSnapshots[targetIndex];

            // 1. 顶部汇率与时间跨度指示
            BaseSnapshotInfoTextBlock.Text = $"记录日期: {baseSnapshot.Date:yyyy-MM-dd} | 汇率 1 USD = RM {baseSnapshot.UsdRate:F4}";
            TargetSnapshotInfoTextBlock.Text = $"记录日期: {targetSnapshot.Date:yyyy-MM-dd} | 汇率 1 USD = RM {targetSnapshot.UsdRate:F4}";

            int daysSpan = Math.Abs(targetSnapshot.Date.DayNumber - baseSnapshot.Date.DayNumber);
            TimeSpanBadgeTextBlock.Text = $"间隔 {daysSpan} 天";

            // 2. 核心指标数据计算 (Dashboard 对应)
            decimal baseWorth = SnapshotService.CalculateTotalWorth(baseSnapshot);
            decimal targetWorth = SnapshotService.CalculateTotalWorth(targetSnapshot);
            UpdateMetricRow(TotalAssetsTargetTextBlock, TotalAssetsBaseTextBlock, TotalAssetsDeltaTextBlock, targetWorth, baseWorth, isDebt: false);

            decimal baseDebt = SnapshotService.CalculateTotalLiability(baseSnapshot);
            decimal targetDebt = SnapshotService.CalculateTotalLiability(targetSnapshot);
            UpdateMetricRow(TotalDebtTargetTextBlock, TotalDebtBaseTextBlock, TotalDebtDeltaTextBlock, targetDebt, baseDebt, isDebt: true);

            decimal baseNetWorth = SnapshotService.CalculateTotalNetWorth(baseSnapshot);
            decimal targetNetWorth = SnapshotService.CalculateTotalNetWorth(targetSnapshot);
            UpdateMetricRow(NetWorthTargetTextBlock, NetWorthBaseTextBlock, NetWorthDeltaTextBlock, targetNetWorth, baseNetWorth, isDebt: false);

            decimal baseStock = SnapshotService.CalculateStockAssets(baseSnapshot);
            decimal targetStock = SnapshotService.CalculateStockAssets(targetSnapshot);
            UpdateMetricRow(StockAssetsTargetTextBlock, StockAssetsBaseTextBlock, StockAssetsDeltaTextBlock, targetStock, baseStock, isDebt: false);

            decimal baseStockReturn = SnapshotService.CalculateStockReturn(baseSnapshot);
            decimal targetStockReturn = SnapshotService.CalculateStockReturn(targetSnapshot);
            UpdateMetricRow(StockReturnsTargetTextBlock, StockReturnsBaseTextBlock, StockReturnsDeltaTextBlock, targetStockReturn, baseStockReturn, isDebt: false);

            decimal baseLiquidityNoDebt = SnapshotService.CalculateLiquidityAssetWithoutDebt(baseSnapshot);
            decimal targetLiquidityNoDebt = SnapshotService.CalculateLiquidityAssetWithoutDebt(targetSnapshot);
            UpdateMetricRow(LiquidityWithoutDebtTargetTextBlock, LiquidityWithoutDebtBaseTextBlock, LiquidityWithoutDebtDeltaTextBlock, targetLiquidityNoDebt, baseLiquidityNoDebt, isDebt: false);

            decimal baseLiquidityClean = SnapshotService.CalculateLiquidityAssetWithoutParentsWithoutDebt(baseSnapshot);
            decimal targetLiquidityClean = SnapshotService.CalculateLiquidityAssetWithoutParentsWithoutDebt(targetSnapshot);
            UpdateMetricRow(LiquidityWithoutParentsTargetTextBlock, LiquidityWithoutParentsBaseTextBlock, LiquidityWithoutParentsDeltaTextBlock, targetLiquidityClean, baseLiquidityClean, isDebt: false);

            decimal baseRetirement = SnapshotService.CalculateRetirementAsset(baseSnapshot);
            decimal targetRetirement = SnapshotService.CalculateRetirementAsset(targetSnapshot);
            UpdateMetricRow(RetirementTargetTextBlock, RetirementBaseTextBlock, RetirementDeltaTextBlock, targetRetirement, baseRetirement, isDebt: false);

            // 股票收益率对比 (Stock Profit Rate %)
            decimal baseStockProfitRate = SnapshotService.CalculateStockAssetsProfitRate(baseSnapshot);
            decimal targetStockProfitRate = SnapshotService.CalculateStockAssetsProfitRate(targetSnapshot);
            decimal stockProfitRateDelta = targetStockProfitRate - baseStockProfitRate;

            StockProfitRateTargetTextBlock.Text = (targetStockProfitRate >= 0 ? "+" : "") + $"{targetStockProfitRate:F2}%";
            StockProfitRateBaseTextBlock.Text = $"基准: {(baseStockProfitRate >= 0 ? "+" : "")}{baseStockProfitRate:F2}%";
            StockProfitRateDeltaTextBlock.Text = (stockProfitRateDelta >= 0 ? "+" : "") + $"{stockProfitRateDelta:F2}%";
            StockProfitRateDeltaTextBlock.Foreground = stockProfitRateDelta >= 0 ? GreenBrush : RedBrush;

            // 父母投资三项指标 (Parents Investments)
            decimal baseParentAssets = SnapshotService.CalculateParentalInvestment(baseSnapshot);
            decimal targetParentAssets = SnapshotService.CalculateParentalInvestment(targetSnapshot);
            UpdateMetricRow(ParentalAssetsTargetTextBlock, ParentalAssetsBaseTextBlock, ParentalAssetsDeltaTextBlock, targetParentAssets, baseParentAssets, isDebt: false);

            decimal baseParentReturn = SnapshotService.CalculateParentalInvestmentReturn(baseSnapshot);
            decimal targetParentReturn = SnapshotService.CalculateParentalInvestmentReturn(targetSnapshot);
            UpdateMetricRow(ParentalReturnsTargetTextBlock, ParentalReturnsBaseTextBlock, ParentalReturnsDeltaTextBlock, targetParentReturn, baseParentReturn, isDebt: false);

            decimal baseParentRate = SnapshotService.CalculateParentalInvestmentProfitRate(baseSnapshot);
            decimal targetParentRate = SnapshotService.CalculateParentalInvestmentProfitRate(targetSnapshot);
            ParentalRateTargetTextBlock.Text = (targetParentRate >= 0 ? "+" : "") + $"{targetParentRate:F2}%";
            ParentalRateBaseTextBlock.Text = $"基准: {(baseParentRate >= 0 ? "+" : "")}{baseParentRate:F2}%";
            decimal parentRateDelta = targetParentRate - baseParentRate;
            ParentalRateDeltaTextBlock.Text = (parentRateDelta >= 0 ? "+" : "") + $"{parentRateDelta:F2}%";
            ParentalRateDeltaTextBlock.Foreground = parentRateDelta >= 0 ? GreenBrush : RedBrush;

            // 3. 🌟 股票深度归因分析 (Stock Return vs Capital Flow) 🌟
            PerformStockAttribution(baseSnapshot, targetSnapshot, baseStock, targetStock, baseStockReturn, targetStockReturn);

            // 4. 🌟 个股持仓明细变动 (Stock-by-Stock Diff) 🌟
            BuildStockBreakdown(baseSnapshot, targetSnapshot);

            // 5. 渲染指标并排柱状对比图 (LiveCharts)
            RenderComparisonChart(
                baseNetWorth, targetNetWorth,
                baseWorth, targetWorth,
                baseStock, targetStock,
                baseStockReturn, targetStockReturn,
                baseLiquidityClean, targetLiquidityClean,
                baseRetirement, targetRetirement,
                baseDebt, targetDebt
            );

            // 6. 资产大类变动明细 (Category Breakdown)
            BuildCategoryBreakdown(baseSnapshot, targetSnapshot);
        }

        private void PerformStockAttribution(
            Snapshot baseSnapshot, Snapshot targetSnapshot,
            decimal baseStockVal, decimal targetStockVal,
            decimal baseStockReturn, decimal targetStockReturn)
        {
            // 计算股票总成本 (本金投入)
            decimal baseStockCost = CalculateTotalStockCost(baseSnapshot);
            decimal targetStockCost = CalculateTotalStockCost(targetSnapshot);

            decimal valueDelta = targetStockVal - baseStockVal;
            decimal costDelta = targetStockCost - baseStockCost; // 期间追加净本金
            decimal profitDelta = targetStockReturn - baseStockReturn; // 真实投资收益变动

            decimal baseRate = SnapshotService.CalculateStockAssetsProfitRate(baseSnapshot);
            decimal targetRate = SnapshotService.CalculateStockAssetsProfitRate(targetSnapshot);
            decimal rateDelta = targetRate - baseRate;

            // 更新归因卡片 1: 股票总市值变动
            StockTotalValueDeltaTextBlock.Text = (valueDelta >= 0 ? "+RM " : "-RM ") + Math.Abs(valueDelta).ToString("N2", CultureInfo.InvariantCulture);
            StockTotalValueDetailTextBlock.Text = $"基准 RM {baseStockVal:N0} ➔ 对比 RM {targetStockVal:N0}";

            // 更新归因卡片 2: 期间追加本金
            StockCostDeltaTextBlock.Text = (costDelta >= 0 ? "+RM " : "-RM ") + Math.Abs(costDelta).ToString("N2", CultureInfo.InvariantCulture);
            StockCostDetailTextBlock.Text = $"成本: RM {baseStockCost:N0} ➔ RM {targetStockCost:N0}";
            StockCostDeltaTextBlock.Foreground = costDelta >= 0 ? BlueBrush : NeutralBrush;

            // 更新归因卡片 3: 真实投资净增量
            StockProfitDeltaTextBlock.Text = (profitDelta >= 0 ? "+RM " : "-RM ") + Math.Abs(profitDelta).ToString("N2", CultureInfo.InvariantCulture);
            StockProfitDetailTextBlock.Text = $"未实现浮盈: RM {baseStockReturn:N0} ➔ RM {targetStockReturn:N0}";
            StockProfitDeltaTextBlock.Foreground = profitDelta >= 0 ? GreenBrush : RedBrush;

            // 更新归因卡片 4: 收益率变动
            AttrStockProfitRateDeltaTextBlock.Text = (rateDelta >= 0 ? "+" : "") + $"{rateDelta:F2}%";
            AttrStockProfitRateDetailTextBlock.Text = $"基准 {baseRate:F2}% ➔ 对比 {targetRate:F2}%";
            AttrStockProfitRateDeltaTextBlock.Foreground = rateDelta >= 0 ? GreenBrush : RedBrush;

            // 智能生成自然语言归因总结
            string costDeltaStr = (costDelta >= 0 ? "+RM " : "-RM ") + Math.Abs(costDelta).ToString("N2", CultureInfo.InvariantCulture);
            string profitDeltaStr = (profitDelta >= 0 ? "+RM " : "-RM ") + Math.Abs(profitDelta).ToString("N2", CultureInfo.InvariantCulture);

            if (costDelta > 0 && profitDelta >= 0)
            {
                StockAttributionSummaryTextBlock.Text =
                    $"💡 股票市值增加 RM {valueDelta:N2}。其中本金追加贡献了 {costDeltaStr}，市场投资真正带来净盈利 {profitDeltaStr}。整体股票收益率提升至 {targetRate:F2}%（变动 {rateDelta:+0.00;-0.00}%）。";
            }
            else if (costDelta > 0 && profitDelta < 0)
            {
                StockAttributionSummaryTextBlock.Text =
                    $"⚠️ 股票总值虽有变动，但本期新存入本金 {costDeltaStr}，而真实投资收益回撤了 {profitDeltaStr}。股票综合收益率从 {baseRate:F2}% 回落至 {targetRate:F2}%（净缩窄 {rateDelta:F2}%）。";
            }
            else if (costDelta == 0)
            {
                StockAttributionSummaryTextBlock.Text =
                    $"💡 期间无本金追加（本金不变）。股票市值的变动完全由市场涨跌收益驱动，真实净收益变动为 {profitDeltaStr}，收益率变动 {rateDelta:+0.00;-0.00}%。";
            }
            else
            {
                StockAttributionSummaryTextBlock.Text =
                    $"💡 股票本金减少（或减仓回笼资金）{costDeltaStr}，投资纯收益变动 {profitDeltaStr}，期末股票收益率为 {targetRate:F2}%。";
            }
        }

        private decimal CalculateTotalStockCost(Snapshot snapshot)
        {
            if (snapshot?.Assets == null) return Decimal.Zero;
            decimal totalCost = Decimal.Zero;
            foreach (var asset in snapshot.Assets)
            {
                if (asset.AssetType != null && asset.AssetType.Name == "股票")
                {
                    totalCost += ConvertToMyr(asset.Cost, asset.Currency, snapshot.UsdRate);
                }
            }
            return totalCost;
        }

        private void BuildStockBreakdown(Snapshot baseSnapshot, Snapshot targetSnapshot)
        {
            if (StockBreakdownListView == null) return;

            var baseStocks = GetAllStocks(baseSnapshot);
            var targetStocks = GetAllStocks(targetSnapshot);

            var allKeys = baseStocks.Keys.Union(targetStocks.Keys).OrderBy(k => k).ToList();
            var items = new ObservableCollection<StockDeltaItem>();

            foreach (var key in allKeys)
            {
                baseStocks.TryGetValue(key, out var bStock);
                targetStocks.TryGetValue(key, out var tStock);

                var activeStock = tStock ?? bStock;
                if (activeStock == null) continue;

                string displayName = string.IsNullOrWhiteSpace(activeStock.Name) ? activeStock.Symbol : activeStock.Name;
                string symbol = activeStock.Symbol;

                decimal bUnits = bStock?.Units ?? 0m;
                decimal tUnits = tStock?.Units ?? 0m;
                decimal unitsDelta = tUnits - bUnits;

                string unitsText = FormatUnits(tUnits);
                string unitsStatusText = "仓位不变";
                Brush unitsBrush = NeutralBrush;

                if (bStock == null && tStock != null)
                {
                    unitsStatusText = $"新买入 +{FormatUnits(tUnits)}";
                    unitsBrush = GreenBrush;
                }
                else if (bStock != null && tStock == null)
                {
                    unitsText = "0";
                    unitsStatusText = $"已清仓 (-{FormatUnits(bUnits)})";
                    unitsBrush = RedBrush;
                }
                else if (unitsDelta > 0)
                {
                    unitsStatusText = $"加仓 +{FormatUnits(unitsDelta)}";
                    unitsBrush = GreenBrush;
                }
                else if (unitsDelta < 0)
                {
                    unitsStatusText = $"减仓 {FormatUnits(unitsDelta)}";
                    unitsBrush = RedBrush;
                }

                decimal bAvg = bStock?.AvgPrice ?? 0m;
                decimal tAvg = tStock?.AvgPrice ?? 0m;
                decimal avgDelta = tAvg - bAvg;
                string avgPriceText = $"{tAvg:N3}";
                string avgPriceDeltaText = bStock != null && avgDelta != 0
                    ? $"变动: {(avgDelta >= 0 ? "+" : "")}{avgDelta:N3}"
                    : "持平";

                decimal bPrice = bStock?.CurrentPrice ?? 0m;
                decimal tPrice = tStock?.CurrentPrice ?? 0m;
                decimal priceDelta = tPrice - bPrice;
                decimal priceRate = bPrice > 0 ? (priceDelta / bPrice) * 100m : 0m;

                string currentPriceText = $"{tPrice:N3}";
                string priceDeltaText = bPrice > 0
                    ? $"{(priceDelta >= 0 ? "+" : "")}{priceDelta:N3} ({(priceRate >= 0 ? "+" : "")}{priceRate:F1}%)"
                    : "-";
                Brush priceBrush = priceDelta > 0 ? GreenBrush : (priceDelta < 0 ? RedBrush : NeutralBrush);

                decimal bValMyr = bStock != null ? ConvertToMyr(bStock.TotalValue, bStock.Currency, baseSnapshot.UsdRate) : 0m;
                decimal tValMyr = tStock != null ? ConvertToMyr(tStock.TotalValue, tStock.Currency, targetSnapshot.UsdRate) : 0m;
                decimal valDelta = tValMyr - bValMyr;

                string marketValText = $"RM {tValMyr:N2}";
                string marketValDeltaText = (valDelta >= 0 ? "+RM " : "-RM ") + Math.Abs(valDelta).ToString("N2", CultureInfo.InvariantCulture);
                Brush valBrush = valDelta > 0 ? GreenBrush : (valDelta < 0 ? RedBrush : NeutralBrush);

                decimal profitMyr = tStock != null
                    ? ConvertToMyr(tStock.ProfitLoss, tStock.Currency, targetSnapshot.UsdRate)
                    : 0m;
                decimal profitRate = tStock?.ProfitLossRate ?? 0m;
                string profitText = (profitMyr >= 0 ? "+RM " : "-RM ") + Math.Abs(profitMyr).ToString("N2", CultureInfo.InvariantCulture);
                string profitRateText = $"{(profitRate >= 0 ? "+" : "")}{profitRate:F1}%";
                Brush profitBrush = profitMyr >= 0 ? GreenBrush : RedBrush;

                items.Add(new StockDeltaItem
                {
                    DisplayName = displayName,
                    SymbolText = symbol,
                    UnitsText = unitsText,
                    UnitsStatusText = unitsStatusText,
                    UnitsBrush = unitsBrush,
                    AvgPriceText = avgPriceText,
                    AvgPriceDeltaText = avgPriceDeltaText,
                    CurrentPriceText = currentPriceText,
                    PriceDeltaText = priceDeltaText,
                    PriceBrush = priceBrush,
                    MarketValueText = marketValText,
                    MarketValueDeltaText = marketValDeltaText,
                    ValueBrush = valBrush,
                    ProfitText = profitText,
                    ProfitRateText = profitRateText,
                    ProfitBrush = profitBrush
                });
            }

            StockBreakdownListView.ItemsSource = items;
        }

        private Dictionary<string, Stock> GetAllStocks(Snapshot snapshot)
        {
            var dict = new Dictionary<string, Stock>();
            if (snapshot?.Assets == null) return dict;

            foreach (var asset in snapshot.Assets)
            {
                if (asset.Stocks != null)
                {
                    foreach (var s in asset.Stocks)
                    {
                        string key = !string.IsNullOrWhiteSpace(s.Symbol) ? s.Symbol : s.Name;
                        if (!string.IsNullOrWhiteSpace(key) && !dict.ContainsKey(key))
                        {
                            dict[key] = s;
                        }
                    }
                }
            }
            return dict;
        }

        private void UpdateMetricRow(TextBlock targetBlock, TextBlock baseBlock, TextBlock deltaBlock, decimal targetVal, decimal baseVal, bool isDebt)
        {
            if (targetBlock != null)
            {
                targetBlock.Text = $"RM {targetVal:N2}";
            }

            if (baseBlock != null)
            {
                baseBlock.Text = $"基准: RM {baseVal:N2}";
            }

            if (deltaBlock == null) return;

            decimal delta = targetVal - baseVal;
            decimal ratio = baseVal != 0 ? (delta / Math.Abs(baseVal)) * 100m : 0m;

            string deltaStr = (delta >= 0 ? "+RM " : "-RM ") + Math.Abs(delta).ToString("N2", CultureInfo.InvariantCulture);
            string ratioStr = (ratio >= 0 ? "+" : "") + ratio.ToString("F1", CultureInfo.InvariantCulture) + "%";

            deltaBlock.Text = $"{deltaStr} ({ratioStr})";

            // 债务减少是好消息 (绿色)；资产增加是好消息 (绿色)
            if (isDebt)
            {
                deltaBlock.Foreground = delta < 0 ? GreenBrush : (delta > 0 ? RedBrush : NeutralBrush);
            }
            else
            {
                deltaBlock.Foreground = delta > 0 ? GreenBrush : (delta < 0 ? RedBrush : NeutralBrush);
            }
        }

        private void RenderComparisonChart(
            decimal baseNet, decimal targetNet,
            decimal baseWorth, decimal targetWorth,
            decimal baseStock, decimal targetStock,
            decimal baseStockRet, decimal targetStockRet,
            decimal baseLiq, decimal targetLiq,
            decimal baseRetire, decimal targetRetire,
            decimal baseDebt, decimal targetDebt)
        {
            if (MetricsComparisonChart == null) return;

            var labels = new string[]
            {
                "净资产", "总资产", "股票资产", "股票收益", "流动(净现金)", "退休金", "总债务"
            };

            var baseValues = new double[]
            {
                (double)baseNet, (double)baseWorth, (double)baseStock, (double)baseStockRet, (double)baseLiq, (double)baseRetire, (double)baseDebt
            };

            var targetValues = new double[]
            {
                (double)targetNet, (double)targetWorth, (double)targetStock, (double)targetStockRet, (double)targetLiq, (double)targetRetire, (double)targetDebt
            };

            MetricsComparisonChart.Series = new ISeries[]
            {
                new ColumnSeries<double>
                {
                    Name = "基准期 (Base)",
                    Values = baseValues,
                    Fill = new SolidColorPaint(SKColor.Parse("#0078D4")),
                    Stroke = null,
                    MaxBarWidth = 24,
                    YToolTipLabelFormatter = point => $"基准: RM {point.Coordinate.PrimaryValue:N2}"
                },
                new ColumnSeries<double>
                {
                    Name = "对比期 (Target)",
                    Values = targetValues,
                    Fill = new SolidColorPaint(SKColor.Parse("#107C41")),
                    Stroke = null,
                    MaxBarWidth = 24,
                    YToolTipLabelFormatter = point => $"对比: RM {point.Coordinate.PrimaryValue:N2}"
                }
            };

            MetricsComparisonChart.XAxes = new Axis[]
            {
                new Axis
                {
                    Labels = labels,
                    LabelsPaint = new SolidColorPaint(SKColors.Gray),
                    TextSize = 11
                }
            };

            MetricsComparisonChart.YAxes = new Axis[]
            {
                new Axis
                {
                    Labeler = value => "RM " + value.ToString("N0", CultureInfo.InvariantCulture),
                    LabelsPaint = new SolidColorPaint(SKColors.Gray),
                    TextSize = 11
                }
            };
        }

        private void BuildCategoryBreakdown(Snapshot baseSnapshot, Snapshot targetSnapshot)
        {
            if (CategoryBreakdownListView == null) return;

            // 统计各大类估值
            var baseCategories = AggregateCategories(baseSnapshot);
            var targetCategories = AggregateCategories(targetSnapshot);

            var allCategoryNames = baseCategories.Keys.Union(targetCategories.Keys).OrderBy(k => k).ToList();
            var items = new ObservableCollection<CategoryDeltaItem>();

            foreach (var catName in allCategoryNames)
            {
                decimal bVal = baseCategories.ContainsKey(catName) ? baseCategories[catName] : 0m;
                decimal tVal = targetCategories.ContainsKey(catName) ? targetCategories[catName] : 0m;
                decimal dVal = tVal - bVal;
                decimal ratio = bVal != 0 ? (dVal / Math.Abs(bVal)) * 100m : 0m;

                string ratioText = bVal != 0
                    ? (ratio >= 0 ? "+" : "") + ratio.ToString("F1", CultureInfo.InvariantCulture) + "%"
                    : (tVal > 0 ? "新增项" : "0.0%");

                Brush brush = dVal > 0 ? GreenBrush : (dVal < 0 ? RedBrush : NeutralBrush);

                items.Add(new CategoryDeltaItem
                {
                    CategoryName = catName,
                    BaseValue = bVal,
                    TargetValue = tVal,
                    DeltaValue = dVal,
                    DeltaRatioText = ratioText,
                    DeltaBrush = brush
                });
            }

            CategoryBreakdownListView.ItemsSource = items;
        }

        private Dictionary<string, decimal> AggregateCategories(Snapshot snapshot)
        {
            var dict = new Dictionary<string, decimal>();
            if (snapshot?.Assets == null) return dict;

            foreach (var asset in snapshot.Assets)
            {
                string name = asset.AssetType?.Name ?? asset.Name ?? "其他未分类";
                decimal val = ConvertToMyr(asset.Value, asset.Currency, snapshot.UsdRate);
                if (asset.AssetType != null && asset.AssetType.IsDebt)
                {
                    val = -val;
                }

                if (dict.ContainsKey(name))
                {
                    dict[name] += val;
                }
                else
                {
                    dict[name] = val;
                }
            }

            return dict;
        }

        private static string FormatUnits(decimal units)
        {
            // 美股碎股不进位，保留必要小数位（最多6位），并去除末尾无效的0
            return units.ToString("0.######", CultureInfo.InvariantCulture);
        }

        private static decimal ConvertToMyr(decimal amount, string? currency, decimal usdRate)
        {
            if (string.Equals(currency, "USD", StringComparison.OrdinalIgnoreCase))
            {
                return amount * (usdRate > 0 ? usdRate : 1m);
            }
            return amount;
        }
    }
}
