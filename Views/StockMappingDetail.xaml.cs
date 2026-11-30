using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Navigation;
using System;
using System.Linq;
using System.Threading.Tasks;
using winui_portfolio.Services;

namespace winui_portfolio.Views
{
    public sealed partial class StockMappingDetail : Page, IDirtyCheckable
    {
        private Models.StockMapping? _mapping;

        public StockMappingDetail()
        {
            InitializeComponent();
        }

        protected override void OnNavigatedTo(NavigationEventArgs e)
        {
            _mapping = e.Parameter as Models.StockMapping;
            stockTypeComboBox.ItemsSource = ApplicationDataService.StockTypes;
            ErrorInfoBar.IsOpen = false;

            if (_mapping != null)
            {
                symbolInput.Text = _mapping.Symbol;
                aliasInput.Text = _mapping.Alias;
                stockTypeComboBox.SelectedItem = ApplicationDataService.StockTypes.Contains(_mapping.StockType)
                    ? _mapping.StockType
                    : null;

                symbolInput.IsEnabled = true;
                aliasInput.IsEnabled = true;
                stockTypeComboBox.IsEnabled = true;
                SaveButton.IsEnabled = true;
                DeleteButton.IsEnabled = true;
            }
            else
            {
                symbolInput.Text = string.Empty;
                aliasInput.Text = string.Empty;
                stockTypeComboBox.SelectedItem = null;

                symbolInput.IsEnabled = false;
                aliasInput.IsEnabled = false;
                stockTypeComboBox.IsEnabled = false;
                SaveButton.IsEnabled = false;
                DeleteButton.IsEnabled = false;
            }
        }

        private void SaveButton_Click(object sender, RoutedEventArgs e)
        {
            if (_mapping == null)
            {
                return;
            }

            string symbol = symbolInput.Text?.Trim() ?? string.Empty;
            string alias = aliasInput.Text?.Trim() ?? string.Empty;
            string stockType = stockTypeComboBox.SelectedItem as string ?? string.Empty;

            if (string.IsNullOrWhiteSpace(symbol) || string.IsNullOrWhiteSpace(alias))
            {
                ErrorInfoBar.Title = "输入不完整";
                ErrorInfoBar.Message = "请填写股票代码和程序记录别名。";
                ErrorInfoBar.IsOpen = true;
                return;
            }

            bool duplicate = ApplicationDataService.StockMappings.Any(
                m => !ReferenceEquals(m, _mapping) &&
                     string.Equals(m.Symbol, symbol, StringComparison.OrdinalIgnoreCase));
            if (duplicate)
            {
                ErrorInfoBar.Title = "股票代码已存在";
                ErrorInfoBar.Message = $"股票代码 \"{symbol}\" 已被其他映射记录使用。";
                ErrorInfoBar.IsOpen = true;
                return;
            }

            ErrorInfoBar.IsOpen = false;
            _mapping.Symbol = symbol;
            _mapping.Alias = alias;
            _mapping.StockType = stockType;
            ApplicationDataService.SaveStockMapping();
        }

        private async void DeleteButton_Click(object sender, RoutedEventArgs e)
        {
            if (_mapping == null)
            {
                return;
            }

            if (await DialogService.Confirm(this.XamlRoot, "删除股票映射", $"确定要删除 \"{_mapping.Symbol} ({_mapping.Alias})\" 吗？", "确定", "取消"))
            {
                ApplicationDataService.StockMappings.Remove(_mapping);
                ApplicationDataService.SaveStockMapping();
                this.Frame.Content = null;
            }
        }

        public Task<bool> IsDirtyAsync()
        {
            if (_mapping == null)
            {
                return Task.FromResult(false);
            }

            string currentSymbol = symbolInput.Text?.Trim() ?? string.Empty;
            string currentAlias = aliasInput.Text?.Trim() ?? string.Empty;
            string currentStockType = stockTypeComboBox.SelectedItem as string ?? string.Empty;

            bool isDirty = _mapping.Symbol != currentSymbol ||
                           _mapping.Alias != currentAlias ||
                           _mapping.StockType != currentStockType;
            return Task.FromResult(isDirty);
        }
    }
}

