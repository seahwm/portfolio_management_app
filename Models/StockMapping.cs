using System;
using System.ComponentModel;
using System.Runtime.CompilerServices;

namespace winui_portfolio.Models
{
    public class StockMapping : INotifyPropertyChanged
    {
        private string _symbol = string.Empty;
        private string _alias = string.Empty;
        private string _stockType = string.Empty;

        public string Symbol
        {
            get => _symbol;
            set
            {
                if (_symbol != value)
                {
                    _symbol = value;
                    OnPropertyChanged();
                }
            }
        }

        public string Alias
        {
            get => _alias;
            set
            {
                if (_alias != value)
                {
                    _alias = value;
                    OnPropertyChanged();
                }
            }
        }

        public string StockType
        {
            get => _stockType;
            set
            {
                if (_stockType != value)
                {
                    _stockType = value;
                    OnPropertyChanged();
                }
            }
        }

        public StockMapping()
        {
        }

        public event PropertyChangedEventHandler? PropertyChanged;

        private void OnPropertyChanged([CallerMemberName] string? propertyName = null)
        {
            PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(propertyName));
        }
    }
}

