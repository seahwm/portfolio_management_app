using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using System;
using System.Linq;
using System.Threading.Tasks;
using winui_portfolio.Services;

namespace winui_portfolio.Views
{
    public sealed partial class StockMappingAdd : Page, IDirtyCheckable
    {
        public StockMappingAdd()
        {
            InitializeComponent();
            stockTypeComboBox.ItemsSource = ApplicationDataService.StockTypes;
        }

        private void AddButton_Click(object sender, RoutedEventArgs e)
        {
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

            bool exists = ApplicationDataService.StockMappings.Any(
                m => string.Equals(m.Symbol, symbol, StringComparison.OrdinalIgnoreCase));
            if (exists)
            {
                ErrorInfoBar.Title = "股票代码已存在";
                ErrorInfoBar.Message = $"股票代码 \"{symbol}\" 已有映射记录，请在左侧列表中选择编辑。";
                ErrorInfoBar.IsOpen = true;
                return;
            }

            ApplicationDataService.StockMappings.Add(new Models.StockMapping
            {
                Symbol = symbol,
                Alias = alias,
                StockType = stockType
            });
            ApplicationDataService.SaveStockMapping();

            this.Frame.Content = null;
        }

        public Task<bool> IsDirtyAsync()
        {
            bool hasInput = !string.IsNullOrWhiteSpace(symbolInput.Text) ||
                            !string.IsNullOrWhiteSpace(aliasInput.Text) ||
                            stockTypeComboBox.SelectedItem != null;
            return Task.FromResult(hasInput);
        }
    }
}

