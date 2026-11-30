using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Linq;
using winui_portfolio.Services;

namespace winui_portfolio.Views
{
    public sealed partial class StockMapping : Page
    {
        public ObservableCollection<Models.StockMapping> stockMappings { get; set; } =
            new ObservableCollection<Models.StockMapping>();

        private bool _reselect = false;

        public StockMapping()
        {
            InitializeComponent();
            stockMappings = ApplicationDataService.StockMappings;
        }

        private async void stockMappingList_SelectionChanged(object sender, SelectionChangedEventArgs e)
        {
            if (_reselect)
            {
                _reselect = false;
                return;
            }

            if (stockMappingList.SelectedItem == null)
            {
                return;
            }

            if (DetailFrame.Content is IDirtyCheckable dirtyCheckable)
            {
                var isDirty = await dirtyCheckable.IsDirtyAsync();
                if (isDirty)
                {
                    var result = await DialogService.Confirm(this.XamlRoot, "未保存", "还有没有保存的内容", "继续", "取消");
                    if (result)
                    {
                        DetailFrame.Navigate(typeof(StockMappingDetail), stockMappingList.SelectedItem);
                    }
                    else
                    {
                        if (e.RemovedItems.Count > 0)
                        {
                            _reselect = true;
                            stockMappingList.SelectedItem = e.RemovedItems[0];
                        }
                    }
                }
                else
                {
                    DetailFrame.Navigate(typeof(StockMappingDetail), stockMappingList.SelectedItem);
                }
            }
            else
            {
                DetailFrame.Navigate(typeof(StockMappingDetail), stockMappingList.SelectedItem);
            }
        }

        private async void SyncStockMappings_Click(object sender, RoutedEventArgs e)
        {
            var existingSymbols = new HashSet<string>(
                ApplicationDataService.StockMappings
                    .Select(m => m.Symbol.Trim())
                    .Where(s => !string.IsNullOrWhiteSpace(s)),
                StringComparer.OrdinalIgnoreCase);

            int addedCount = 0;
            foreach (var snapshot in ApplicationDataService.Snapshots)
            {
                foreach (var asset in snapshot.Assets)
                {
                    foreach (var stock in asset.Stocks)
                    {
                        string symbol = stock.Symbol?.Trim() ?? string.Empty;
                        if (string.IsNullOrWhiteSpace(symbol) || !existingSymbols.Add(symbol))
                        {
                            continue;
                        }

                        string name = stock.Name?.Trim() ?? string.Empty;
                        string stockType = stock.StockType?.Trim() ?? string.Empty;

                        ApplicationDataService.StockMappings.Add(new Models.StockMapping
                        {
                            Symbol = symbol,
                            Alias = string.IsNullOrWhiteSpace(name) ? symbol : name,
                            StockType = stockType
                        });
                        addedCount++;
                    }
                }
            }

            if (addedCount > 0)
            {
                ApplicationDataService.SaveStockMapping();
            }

            var dialog = new ContentDialog
            {
                Title = "同步完成",
                Content = addedCount > 0
                    ? $"已从现有股票持仓中新增 {addedCount} 条股票映射。"
                    : "所有现有股票持仓均已有映射记录，无需新增。",
                CloseButtonText = "确定",
                XamlRoot = this.XamlRoot
            };
            await dialog.ShowAsync();
        }

        private async void AddStockMapping_Click(object sender, RoutedEventArgs e)
        {
            if (DetailFrame.Content is IDirtyCheckable dirtyCheckable)
            {
                var isDirty = await dirtyCheckable.IsDirtyAsync();
                if (isDirty)
                {
                    var result = await DialogService.Confirm(this.XamlRoot, "未保存", "还有没有保存的内容", "继续", "取消");
                    if (result)
                    {
                        stockMappingList.SelectedItem = null;
                        DetailFrame.Navigate(typeof(StockMappingAdd));
                    }
                }
                else
                {
                    stockMappingList.SelectedItem = null;
                    DetailFrame.Navigate(typeof(StockMappingAdd));
                }
            }
            else
            {
                stockMappingList.SelectedItem = null;
                DetailFrame.Navigate(typeof(StockMappingAdd));
            }
        }
    }
}

