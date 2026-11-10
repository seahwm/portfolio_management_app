using LiveChartsCore;
using LiveChartsCore.Measure;
using LiveChartsCore.SkiaSharpView;
using LiveChartsCore.SkiaSharpView.Painting;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Controls.Primitives;
using Microsoft.UI.Xaml.Navigation;
using SkiaSharp;
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Globalization;

namespace winui_portfolio.Views
{
    /// <summary>
    /// 定投年度明细行模型 (Yearly Simulation Record)
    /// </summary>
    public class DcaYearlyItem
    {
        public int Year { get; set; }
        public string YearText => $"第 {Year} 年";
        public double Principal { get; set; }
        public string PrincipalText => $"RM {Principal:N0}";
        public double Returns { get; set; }
        public string ReturnText => $"RM {Returns:N0}";
        public double TotalValue { get; set; }
        public string TotalValueText => $"RM {TotalValue:N0}";
        public double ProfitRate { get; set; }
        public string ProfitRateText => $"{(ProfitRate >= 0 ? "+" : "")}{ProfitRate:F1}%";
    }

    /// <summary>
    /// 定投收益模拟页面 (DCA Investment Simulation Page)
    /// </summary>
    public sealed partial class DcaSimulation : Page
    {
        private bool _isUpdating = false;

        public DcaSimulation()
        {
            InitializeComponent();
            Loaded += DcaSimulation_Loaded;
        }

        private void DcaSimulation_Loaded(object sender, RoutedEventArgs e)
        {
            RecalculateSimulation();
        }

        protected override void OnNavigatedTo(NavigationEventArgs e)
        {
            base.OnNavigatedTo(e);
            RecalculateSimulation();
        }

        #region 参数交互与联动 (Parameter Sync)

        private void Parameter_Changed(object sender, RangeBaseValueChangedEventArgs e)
        {
            if (_isUpdating) return;
            _isUpdating = true;

            try
            {
                if (ReferenceEquals(sender, MonthlyAmountSlider) && MonthlyAmountNumberBox != null)
                {
                    MonthlyAmountNumberBox.Value = MonthlyAmountSlider.Value;
                }
                else if (ReferenceEquals(sender, AnnualRateSlider) && AnnualRateNumberBox != null)
                {
                    AnnualRateNumberBox.Value = AnnualRateSlider.Value;
                }
                else if (ReferenceEquals(sender, YearsSlider) && YearsNumberBox != null)
                {
                    YearsNumberBox.Value = YearsSlider.Value;
                }
                else if (ReferenceEquals(sender, InitialCapitalSlider) && InitialCapitalNumberBox != null)
                {
                    InitialCapitalNumberBox.Value = InitialCapitalSlider.Value;
                }

                RecalculateSimulation();
            }
            finally
            {
                _isUpdating = false;
            }
        }

        private void MonthlyAmountNumberBox_ValueChanged(NumberBox sender, NumberBoxValueChangedEventArgs args)
        {
            if (_isUpdating || double.IsNaN(sender.Value)) return;
            _isUpdating = true;
            try
            {
                MonthlyAmountSlider.Value = Math.Clamp(sender.Value, MonthlyAmountSlider.Minimum, MonthlyAmountSlider.Maximum);
                RecalculateSimulation();
            }
            finally
            {
                _isUpdating = false;
            }
        }

        private void AnnualRateNumberBox_ValueChanged(NumberBox sender, NumberBoxValueChangedEventArgs args)
        {
            if (_isUpdating || double.IsNaN(sender.Value)) return;
            _isUpdating = true;
            try
            {
                AnnualRateSlider.Value = Math.Clamp(sender.Value, AnnualRateSlider.Minimum, AnnualRateSlider.Maximum);
                RecalculateSimulation();
            }
            finally
            {
                _isUpdating = false;
            }
        }

        private void YearsNumberBox_ValueChanged(NumberBox sender, NumberBoxValueChangedEventArgs args)
        {
            if (_isUpdating || double.IsNaN(sender.Value)) return;
            _isUpdating = true;
            try
            {
                YearsSlider.Value = Math.Clamp(sender.Value, YearsSlider.Minimum, YearsSlider.Maximum);
                RecalculateSimulation();
            }
            finally
            {
                _isUpdating = false;
            }
        }

        private void InitialCapitalNumberBox_ValueChanged(NumberBox sender, NumberBoxValueChangedEventArgs args)
        {
            if (_isUpdating || double.IsNaN(sender.Value)) return;
            _isUpdating = true;
            try
            {
                InitialCapitalSlider.Value = Math.Clamp(sender.Value, InitialCapitalSlider.Minimum, InitialCapitalSlider.Maximum);
                RecalculateSimulation();
            }
            finally
            {
                _isUpdating = false;
            }
        }

        #endregion

        #region 快捷预设场景 (Presets)

        private void PresetConservative_Click(object sender, RoutedEventArgs e)
        {
            SetValues(monthly: 500, rate: 4.0, years: 10, initial: 0);
        }

        private void PresetBalanced_Click(object sender, RoutedEventArgs e)
        {
            SetValues(monthly: 1000, rate: 8.0, years: 15, initial: 5000);
        }

        private void PresetAggressive_Click(object sender, RoutedEventArgs e)
        {
            SetValues(monthly: 2000, rate: 12.0, years: 20, initial: 10000);
        }

        private void ResetButton_Click(object sender, RoutedEventArgs e)
        {
            SetValues(monthly: 1000, rate: 8.0, years: 10, initial: 0);
        }

        private void SetValues(double monthly, double rate, int years, double initial)
        {
            _isUpdating = true;
            try
            {
                MonthlyAmountSlider.Value = monthly;
                MonthlyAmountNumberBox.Value = monthly;

                AnnualRateSlider.Value = rate;
                AnnualRateNumberBox.Value = rate;

                YearsSlider.Value = years;
                YearsNumberBox.Value = years;

                InitialCapitalSlider.Value = initial;
                InitialCapitalNumberBox.Value = initial;

                RecalculateSimulation();
            }
            finally
            {
                _isUpdating = false;
            }
        }

        #endregion

        #region 核心计算与图表更新 (Calculation & Rendering)

        private void RecalculateSimulation()
        {
            if (MonthlyAmountSlider == null || AnnualRateSlider == null || YearsSlider == null || InitialCapitalSlider == null)
            {
                return;
            }

            double monthlyContribution = MonthlyAmountSlider.Value;
            double annualRatePercent = AnnualRateSlider.Value;
            int years = (int)YearsSlider.Value;
            double initialCapital = InitialCapitalSlider.Value;

            // 1. 更新顶部数值标签
            if (MonthlyAmountDisplay != null) MonthlyAmountDisplay.Text = $"RM {monthlyContribution:N0}";
            if (AnnualRateDisplay != null) AnnualRateDisplay.Text = $"{annualRatePercent:F1}%";
            if (YearsDisplay != null) YearsDisplay.Text = $"{years} 年 ({years * 12} 个月)";
            if (InitialCapitalDisplay != null) InitialCapitalDisplay.Text = $"RM {initialCapital:N0}";

            // 2. 逐月推演定投复利公式 (月初定投模式: 月利息计入本期投入)
            // 月利率
            double monthlyRate = (annualRatePercent / 100.0) / 12.0;

            double currentCapital = initialCapital;
            double currentPortfolioValue = initialCapital;

            List<string> xLabels = new List<string> { "起始" };
            List<double> principalPoints = new List<double> { currentCapital };
            List<double> valuePoints = new List<double> { currentPortfolioValue };
            List<double> returnPoints = new List<double> { 0 };

            ObservableCollection<DcaYearlyItem> yearlyBreakdown = new ObservableCollection<DcaYearlyItem>();

            for (int y = 1; y <= years; y++)
            {
                for (int m = 1; m <= 12; m++)
                {
                    // 月初存入定投额
                    currentCapital += monthlyContribution;
                    currentPortfolioValue = (currentPortfolioValue + monthlyContribution) * (1.0 + monthlyRate);
                }

                double yearProfit = currentPortfolioValue - currentCapital;
                double yearProfitRate = currentCapital > 0 ? (yearProfit / currentCapital) * 100.0 : 0.0;

                xLabels.Add($"第 {y} 年");
                principalPoints.Add(Math.Round(currentCapital, 2));
                valuePoints.Add(Math.Round(currentPortfolioValue, 2));
                returnPoints.Add(Math.Round(Math.Max(0, yearProfit), 2));

                yearlyBreakdown.Add(new DcaYearlyItem
                {
                    Year = y,
                    Principal = currentCapital,
                    Returns = yearProfit,
                    TotalValue = currentPortfolioValue,
                    ProfitRate = yearProfitRate
                });
            }

            double finalPrincipal = currentCapital;
            double finalEndingValue = currentPortfolioValue;
            double finalReturns = finalEndingValue - finalPrincipal;
            double finalProfitRate = finalPrincipal > 0 ? (finalReturns / finalPrincipal) * 100.0 : 0.0;
            double profitRatio = finalEndingValue > 0 ? (finalReturns / finalEndingValue) : 0.0;
            double principalRatio = finalEndingValue > 0 ? (finalPrincipal / finalEndingValue) : 0.0;

            // 3. 更新指标卡片 (Metrics Cards)
            if (TotalPrincipalTextBlock != null)
                TotalPrincipalTextBlock.Text = $"RM {finalPrincipal:N2}";

            if (MonthlyDetailSubTextBlock != null)
                MonthlyDetailSubTextBlock.Text = initialCapital > 0
                    ? $"含启动金 RM {initialCapital:N0} + 每月 RM {monthlyContribution:N0}"
                    : $"每月定投 RM {monthlyContribution:N0} × {years * 12} 期";

            if (TotalReturnTextBlock != null)
                TotalReturnTextBlock.Text = $"{(finalReturns >= 0 ? "+" : "")}RM {finalReturns:N2}";

            if (ReturnRateBadgeTextBlock != null)
                ReturnRateBadgeTextBlock.Text = $"{(finalProfitRate >= 0 ? "+" : "")}{finalProfitRate:F1}%";

            if (EndingValueTextBlock != null)
                EndingValueTextBlock.Text = $"RM {finalEndingValue:N2}";

            if (MultiplierTextBlock != null)
            {
                double multiplier = finalPrincipal > 0 ? (finalEndingValue / finalPrincipal) : 1.0;
                MultiplierTextBlock.Text = $"约为本金的 {multiplier:F2} 倍";
            }

            if (ProfitRatioTextBlock != null)
                ProfitRatioTextBlock.Text = $"{profitRatio:P1}";

            if (PrincipalRatioSubTextBlock != null)
                PrincipalRatioSubTextBlock.Text = $"本金占比 {principalRatio:P1}";

            // 4. 更新明细表格 (Yearly Breakdown List)
            if (YearlyBreakdownListView != null)
            {
                YearlyBreakdownListView.ItemsSource = yearlyBreakdown;
            }

            // 5. 更新图表 (Cartesian Chart)
            RenderGrowthChart(xLabels, principalPoints, valuePoints, returnPoints);

            // 6. 更新饼图 (Pie Chart)
            RenderPieChart(finalPrincipal, Math.Max(0, finalReturns));
        }

        private void RenderGrowthChart(List<string> labels, List<double> principalValues, List<double> totalValues, List<double> returnValues)
        {
            if (DcaGrowthChart == null) return;

            bool showDataLabels = ShowDataLabelsToggleButton?.IsChecked == true;
            bool isDark = this.ActualTheme == ElementTheme.Dark;
            SKColor textPaintColor = isDark ? SKColor.Parse("#D0D0D0") : SKColor.Parse("#303030");

            int chartType = ChartTypeComboBox?.SelectedIndex ?? 0;

            if (chartType == 1) // 堆叠柱状图 (Stacked Column)
            {
                DcaGrowthChart.Series = new ISeries[]
                {
                    new StackedColumnSeries<double>
                    {
                        Name = "总投入本金 (Total Principal)",
                        Values = principalValues,
                        Fill = new SolidColorPaint(SKColor.Parse("#7F8A8886")),
                        Stroke = new SolidColorPaint(SKColor.Parse("#8A8886")) { StrokeThickness = 1.5f },
                        DataLabelsPaint = showDataLabels ? new SolidColorPaint(textPaintColor) : null,
                        DataLabelsSize = 10,
                        DataLabelsFormatter = p => $"RM {p.Coordinate.PrimaryValue:N0}",
                        YToolTipLabelFormatter = p => $"本金: RM {p.Coordinate.PrimaryValue:N2}"
                    },
                    new StackedColumnSeries<double>
                    {
                        Name = "累计投资收益 (Total Returns)",
                        Values = returnValues,
                        Fill = new SolidColorPaint(SKColor.Parse("#7F107C41")),
                        Stroke = new SolidColorPaint(SKColor.Parse("#107C41")) { StrokeThickness = 1.5f },
                        DataLabelsPaint = showDataLabels ? new SolidColorPaint(textPaintColor) : null,
                        DataLabelsSize = 10,
                        DataLabelsFormatter = p => $"RM {p.Coordinate.PrimaryValue:N0}",
                        YToolTipLabelFormatter = p => $"收益: RM {p.Coordinate.PrimaryValue:N2}"
                    }
                };
            }
            else // 折线图 (Line Chart)
            {
                DcaGrowthChart.Series = new ISeries[]
                {
                    new LineSeries<double>
                    {
                        Name = "期末总资产 (Total Portfolio)",
                        Values = totalValues,
                        Stroke = new SolidColorPaint(SKColor.Parse("#0078D4")) { StrokeThickness = 3.5f },
                        Fill = new SolidColorPaint(SKColor.Parse("#1A0078D4")),
                        GeometrySize = 7,
                        LineSmoothness = 0.35,
                        DataLabelsPaint = showDataLabels ? new SolidColorPaint(textPaintColor) : null,
                        DataLabelsSize = 10,
                        DataLabelsPosition = DataLabelsPosition.Top,
                        DataLabelsFormatter = p => $"RM {p.Coordinate.PrimaryValue:N0}",
                        YToolTipLabelFormatter = p => $"总资产: RM {p.Coordinate.PrimaryValue:N2}"
                    },
                    new LineSeries<double>
                    {
                        Name = "总投入本金 (Total Principal)",
                        Values = principalValues,
                        Stroke = new SolidColorPaint(SKColor.Parse("#8A8886")) { StrokeThickness = 2.5f },
                        Fill = null,
                        GeometrySize = 5,
                        LineSmoothness = 0,
                        DataLabelsPaint = null,
                        YToolTipLabelFormatter = p => $"本金: RM {p.Coordinate.PrimaryValue:N2}"
                    },
                    new LineSeries<double>
                    {
                        Name = "累计投资收益 (Total Returns)",
                        Values = returnValues,
                        Stroke = new SolidColorPaint(SKColor.Parse("#107C41")) { StrokeThickness = 2.5f },
                        Fill = new SolidColorPaint(SKColor.Parse("#10107C41")),
                        GeometrySize = 5,
                        LineSmoothness = 0.35,
                        DataLabelsPaint = null,
                        YToolTipLabelFormatter = p => $"收益: RM {p.Coordinate.PrimaryValue:N2}"
                    }
                };
            }

            DcaGrowthChart.XAxes = new Axis[]
            {
                new Axis
                {
                    Labels = labels,
                    LabelsPaint = new SolidColorPaint(SKColors.Gray),
                    TextSize = 11
                }
            };

            DcaGrowthChart.YAxes = new Axis[]
            {
                new Axis
                {
                    Labeler = value => "RM " + value.ToString("N0", CultureInfo.InvariantCulture),
                    LabelsPaint = new SolidColorPaint(SKColors.Gray),
                    TextSize = 11
                }
            };
        }

        private void RenderPieChart(double principal, double returns)
        {
            if (CompositionPieChart == null) return;

            CompositionPieChart.Series = new ISeries[]
            {
                new PieSeries<double>
                {
                    Name = "投入本金",
                    Values = new double[] { principal },
                    Fill = new SolidColorPaint(SKColor.Parse("#0078D4")),
                    DataLabelsPaint = new SolidColorPaint(SKColors.White),
                    DataLabelsSize = 11,
                    DataLabelsPosition = PolarLabelsPosition.Middle,
                    DataLabelsFormatter = point => $"{point.Coordinate.PrimaryValue / (principal + returns):P1}"
                },
                new PieSeries<double>
                {
                    Name = "投资收益",
                    Values = new double[] { returns },
                    Fill = new SolidColorPaint(SKColor.Parse("#107C41")),
                    DataLabelsPaint = new SolidColorPaint(SKColors.White),
                    DataLabelsSize = 11,
                    DataLabelsPosition = PolarLabelsPosition.Middle,
                    DataLabelsFormatter = point => $"{point.Coordinate.PrimaryValue / (principal + returns):P1}"
                }
            };
        }

        private void ShowDataLabelsToggleButton_Click(object sender, RoutedEventArgs e)
        {
            RecalculateSimulation();
        }

        private void ChartTypeComboBox_SelectionChanged(object sender, SelectionChangedEventArgs e)
        {
            RecalculateSimulation();
        }

        #endregion
    }
}
