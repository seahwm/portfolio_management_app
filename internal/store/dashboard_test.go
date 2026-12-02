package store

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDashboardAggregation(t *testing.T) {
	tmpDir := t.TempDir()
	dataPath := filepath.Join(tmpDir, "data", "data.json")
	if err := os.MkdirAll(filepath.Dir(dataPath), 0o755); err != nil {
		t.Fatalf("mkdir failed: %v", err)
	}

	seedJSON := `{
  "assetType": [
    { "name": "股票", "isValOnly": false, "isRetirement": false, "isParent": false, "isDebt": false, "sysRec": true },
    { "name": "现金", "isValOnly": true, "isRetirement": false, "isParent": false, "isDebt": false },
    { "name": "父母投资", "isValOnly": false, "isRetirement": false, "isParent": true, "isDebt": false },
    { "name": "公积金", "isValOnly": true, "isRetirement": true, "isParent": false, "isDebt": false },
    { "name": "房贷", "isValOnly": true, "isRetirement": false, "isParent": false, "isDebt": true }
  ],
  "data": [
    {
      "date": "2026-01-01",
      "usdRate": 4.0,
      "assets": [
        { "name": "现金账户", "value": 10000, "cost": 0, "currency": "MYR", "type": "现金" },
        { "name": "父母基金", "value": 5500, "cost": 5000, "currency": "MYR", "type": "父母投资" }
      ]
    },
    {
      "date": "2026-06-01",
      "usdRate": 4.0,
      "assets": [
        {
          "name": "券商",
          "value": 2500,
          "cost": 2000,
          "currency": "USD",
          "type": "股票",
          "content": [
            { "name": "VOO", "symbol": "VOO", "stockType": "ETF", "units": 2, "currentPrice": 1000, "currency": "USD" },
            { "name": "Maybank", "symbol": "1155", "stockType": "高股息", "units": 200, "currentPrice": 10, "currency": "MYR" }
          ]
        },
        { "name": "活期", "value": 5000, "cost": 0, "currency": "MYR", "type": "现金" },
        { "name": "父母账户", "value": 6000, "cost": 5000, "currency": "MYR", "type": "父母投资" },
        { "name": "EPF", "value": 20000, "cost": 0, "currency": "MYR", "type": "公积金" },
        { "name": "贷款", "value": 3000, "cost": 0, "currency": "MYR", "type": "房贷" }
      ]
    }
  ]
}
`
	if err := os.WriteFile(dataPath, []byte(seedJSON), 0o644); err != nil {
		t.Fatalf("write seed failed: %v", err)
	}

	ds := NewDataStore(dataPath)
	data, err := ds.GetDashboardData()
	if err != nil {
		t.Fatalf("GetDashboardData failed: %v", err)
	}

	if !data.HasData || data.SnapshotCount != 2 {
		t.Fatalf("expected HasData=true, SnapshotCount=2, got %+v", data)
	}

	// Latest snapshot (2026-06-01):
	// Stock = 2500 USD * 4 = 10000 (cost = 8000 => return = 2000, rate = 25%)
	// Cash = 5000, Parental = 6000 (cost 5000 => return 1000, rate 20%), EPF = 20000
	// TotalAssets = 10000 + 5000 + 6000 + 20000 = 41000
	// TotalDebt = 3000 => NetWorth = 38000
	// LiquidityWithoutDebt = 10000 + 5000 + 6000 - 3000 = 18000
	// LiquidityWithoutParentsWithoutDebt = 10000 + 5000 - 3000 = 12000
	// RetirementAsset = 20000
	m := data.Metrics
	if m.LatestDate != "2026-06-01" ||
		m.TotalAssets != 41000 ||
		m.TotalDebt != 3000 ||
		m.NetWorth != 38000 ||
		m.StockAssets != 10000 ||
		m.StockReturn != 2000 ||
		m.StockProfitRate != 25 ||
		m.LiquidityWithoutDebt != 18000 ||
		m.LiquidityWithoutParentsWithoutDebt != 12000 ||
		m.RetirementAsset != 20000 {
		t.Fatalf("unexpected metrics: %+v", m)
	}

	// Trends must be chronological ascending: 2026-01-01 then 2026-06-01
	if len(data.Trends) != 2 || data.Trends[0].Date != "2026-01-01" || data.Trends[1].Date != "2026-06-01" {
		t.Fatalf("unexpected trend order: %+v", data.Trends)
	}
	if data.Trends[1].ParentalInvestment != 6000 || data.Trends[1].ParentalInvestmentReturnRate != 20 {
		t.Fatalf("unexpected parental trend: %+v", data.Trends[1])
	}

	// Stock allocations on latest snapshot:
	// VOO = 2 * 1000 USD * 4 = 8000 MYR (80.0%)
	// Maybank = 200 * 10 MYR = 2000 MYR (20.0%)
	// TotalStockValue = 10000 MYR
	if data.TotalStockValue != 10000 {
		t.Fatalf("expected TotalStockValue=10000, got %v", data.TotalStockValue)
	}
	if len(data.MarketAllocation) != 2 || data.MarketAllocation[0].Name != "美股 (USD)" || data.MarketAllocation[0].Share != 80 {
		t.Fatalf("unexpected MarketAllocation: %+v", data.MarketAllocation)
	}
	if len(data.StyleAllocation) != 2 || data.StyleAllocation[0].Name != "ETF" || data.StyleAllocation[1].Name != "高股息" {
		t.Fatalf("unexpected StyleAllocation: %+v", data.StyleAllocation)
	}
	if len(data.HoldingAllocation) != 2 || data.HoldingAllocation[0].Name != "VOO" || data.HoldingAllocation[1].Name != "Maybank" {
		t.Fatalf("unexpected HoldingAllocation: %+v", data.HoldingAllocation)
	}
}
