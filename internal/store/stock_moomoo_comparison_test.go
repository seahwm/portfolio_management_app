package store

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestAssetStockCRUD(t *testing.T) {
	tmpDir := t.TempDir()
	dataPath := filepath.Join(tmpDir, "data", "data.json")
	if err := os.MkdirAll(filepath.Dir(dataPath), 0o755); err != nil {
		t.Fatalf("mkdir failed: %v", err)
	}

	seedJSON := `{
  "assetType": [{ "name": "股票", "isValOnly": false, "isRetirement": false, "isParent": false, "isDebt": false, "sysRec": true }],
  "data": [
    {
      "date": "2026-10-01",
      "usdRate": 4.2,
      "assets": [
        {
          "name": "IBKR",
          "value": 5000,
          "cost": 4000,
          "currency": "USD",
          "type": "股票",
          "content": [
            {
              "name": "VOO",
              "symbol": "VOO",
              "sector": "ETF",
              "units": 2.5,
              "avgPrice": 450,
              "currentPrice": 500,
              "dividendYield": 1.3,
              "accumulatedDividend": 45.5,
              "currency": "USD",
              "remark": "核心"
            }
          ]
        }
      ]
    }
  ]
}`
	if err := os.WriteFile(dataPath, []byte(seedJSON), 0o644); err != nil {
		t.Fatalf("write seed failed: %v", err)
	}

	ds := NewDataStore(dataPath)
	snaps, err := ds.GetSnapshots()
	if err != nil {
		t.Fatalf("GetSnapshots failed: %v", err)
	}
	if len(snaps[0].Assets[0].Stocks) != 1 || snaps[0].Assets[0].Stocks[0].StockType != "ETF" || snaps[0].Assets[0].Stocks[0].AccumulatedProfit != 45.5 {
		t.Fatalf("legacy field fallback failed: %+v", snaps[0].Assets[0].Stocks)
	}

	// Add stock
	snaps, err = ds.AddAssetStock("2026-10-01", 0, StockItem{
		Name:              "Apple",
		Symbol:            "AAPL",
		StockType:         "美股",
		Units:             10,
		AvgPrice:          180,
		CurrentPrice:      210,
		DividendYield:     0.5,
		AccumulatedProfit: 20,
		Currency:          "USD",
		Remark:            "科技",
	})
	if err != nil || len(snaps[0].Assets[0].Stocks) != 2 {
		t.Fatalf("AddAssetStock failed: err=%v stocks=%+v", err, snaps[0].Assets[0].Stocks)
	}

	// Update stock
	snaps, err = ds.UpdateAssetStock("2026-10-01", 0, 1, StockItem{
		Name:              "Apple Inc",
		Symbol:            "AAPL",
		StockType:         "美股",
		Units:             12,
		AvgPrice:          185,
		CurrentPrice:      220,
		DividendYield:     0.5,
		AccumulatedProfit: 30,
		Currency:          "USD",
		Remark:            "加仓",
	})
	if err != nil || snaps[0].Assets[0].Stocks[1].Units != 12 || snaps[0].Assets[0].Stocks[1].Name != "Apple Inc" {
		t.Fatalf("UpdateAssetStock failed: err=%v stock=%+v", err, snaps[0].Assets[0].Stocks)
	}

	// Delete stock
	snaps, err = ds.DeleteAssetStock("2026-10-01", 0, 0)
	if err != nil || len(snaps[0].Assets[0].Stocks) != 1 || snaps[0].Assets[0].Stocks[0].Symbol != "AAPL" {
		t.Fatalf("DeleteAssetStock failed: err=%v stocks=%+v", err, snaps[0].Assets[0].Stocks)
	}
}

func TestImportMoomooAssetWithMockServer(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/trade/accounts":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ret_type": 0,
				"s2c": map[string]any{
					"acc_list": []map[string]any{
						{
							"acc_id":               123456,
							"trd_env":              1,
							"acc_type":             2,
							"trd_market_auth_list": []int{111, 2},
						},
					},
				},
			})
		case "/api/trade/funds":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ret_type": 0,
				"s2c": map[string]any{
					"funds": map[string]any{
						"total_assets": 25678.905,
					},
				},
			})
		case "/api/positions":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ret_type": 0,
				"s2c": map[string]any{
					"position_list": []map[string]any{
						{
							"code":               "US.AAPL",
							"name":               "Apple Raw",
							"qty":                5.5,
							"average_cost_price": 180.12345,
							"price":              210.56789,
							"realized_pl":        12.345,
							"currency":           2, // USD
						},
						{
							"code":     "MY.1155",
							"name":     "MAYBANK",
							"qty":      0, // should be skipped
							"price":    10,
							"currency": 8,
						},
					},
				},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	dataPath := filepath.Join(tmpDir, "data", "data.json")
	if err := os.MkdirAll(filepath.Dir(dataPath), 0o755); err != nil {
		t.Fatalf("mkdir failed: %v", err)
	}
	seedJSON := `{
  "assetType": [{ "name": "股票", "isValOnly": false, "isRetirement": false, "isParent": false, "isDebt": false, "sysRec": true }],
  "stockMapping": [{ "symbol": "us.aapl", "alias": "苹果", "stockType": "美股科技" }],
  "data": [{ "date": "2026-11-01", "usdRate": 4.2, "assets": [] }]
}`
	if err := os.WriteFile(dataPath, []byte(seedJSON), 0o644); err != nil {
		t.Fatalf("write seed failed: %v", err)
	}

	ds := NewDataStore(dataPath)
	snaps, err := ds.importMoomooAssetWithBaseURL("2026-11-01", srv.URL)
	if err != nil {
		t.Fatalf("importMoomooAssetWithBaseURL failed: %v", err)
	}
	if len(snaps[0].Assets) != 1 {
		t.Fatalf("expected 1 imported asset, got %d", len(snaps[0].Assets))
	}
	asset := snaps[0].Assets[0]
	if asset.Name != "Moomoo 股票" || asset.Value != 25678.91 || asset.Currency != "MYR" || asset.Type != "股票" {
		t.Fatalf("unexpected moomoo asset: %+v", asset)
	}
	if len(asset.Stocks) != 1 {
		t.Fatalf("expected 1 active position (qty>0), got %d", len(asset.Stocks))
	}
	st := asset.Stocks[0]
	if st.Symbol != "US.AAPL" || st.Name != "苹果" || st.StockType != "美股科技" || st.Currency != "USD" || st.Units != 5.5 || st.AccumulatedProfit != 12.35 {
		t.Fatalf("unexpected mapped stock: %+v", st)
	}
}

func TestCompareSnapshotsAttributionAndDiff(t *testing.T) {
	tmpDir := t.TempDir()
	dataPath := filepath.Join(tmpDir, "data", "data.json")
	if err := os.MkdirAll(filepath.Dir(dataPath), 0o755); err != nil {
		t.Fatalf("mkdir failed: %v", err)
	}
	seedJSON := `{
  "assetType": [
    { "name": "股票", "isValOnly": false, "isRetirement": false, "isParent": false, "isDebt": false, "sysRec": true },
    { "name": "现金", "isValOnly": true, "isRetirement": false, "isParent": false, "isDebt": false },
    { "name": "房贷", "isValOnly": true, "isRetirement": false, "isParent": false, "isDebt": true }
  ],
  "data": [
    {
      "date": "2026-08-01",
      "usdRate": 4.0,
      "assets": [
        {
          "name": "券商",
          "value": 1200,
          "cost": 1000,
          "currency": "USD",
          "type": "股票",
          "content": [
            { "symbol": "VOO", "name": "VOO", "units": 2, "avgPrice": 400, "currentPrice": 500, "currency": "USD" },
            { "symbol": "OLD", "name": "OldCo", "units": 10, "avgPrice": 10, "currentPrice": 12, "currency": "MYR" }
          ]
        },
        { "name": "储蓄", "value": 5000, "cost": 0, "currency": "MYR", "type": "现金" },
        { "name": "房贷", "value": 2000, "cost": 0, "currency": "MYR", "type": "房贷" }
      ]
    },
    {
      "date": "2026-09-01",
      "usdRate": 4.0,
      "assets": [
        {
          "name": "券商",
          "value": 2000,
          "cost": 1500,
          "currency": "USD",
          "type": "股票",
          "content": [
            { "symbol": "VOO", "name": "VOO", "units": 3, "avgPrice": 420, "currentPrice": 550, "currency": "USD" },
            { "symbol": "NEW", "name": "NewCo", "units": 5, "avgPrice": 100, "currentPrice": 110, "currency": "MYR" }
          ]
        },
        { "name": "储蓄", "value": 6000, "cost": 0, "currency": "MYR", "type": "现金" },
        { "name": "房贷", "value": 1500, "cost": 0, "currency": "MYR", "type": "房贷" }
      ]
    }
  ]
}`
	if err := os.WriteFile(dataPath, []byte(seedJSON), 0o644); err != nil {
		t.Fatalf("write seed failed: %v", err)
	}

	ds := NewDataStore(dataPath)
	res, err := ds.CompareSnapshots("2026-08-01", "2026-09-01")
	if err != nil {
		t.Fatalf("CompareSnapshots failed: %v", err)
	}
	if res.DaysSpan != 31 {
		t.Fatalf("expected DaysSpan=31, got %d", res.DaysSpan)
	}
	// Base stock val=4800, cost=4000, profit=800; Target stock val=8000, cost=6000, profit=2000
	// => ValueDelta=3200, CostDelta=2000, ProfitDelta=1200
	if res.Attribution.ValueDelta != 3200 || res.Attribution.CostDelta != 2000 || res.Attribution.ProfitDelta != 1200 {
		t.Fatalf("unexpected attribution: %+v", res.Attribution)
	}
	if res.Attribution.Tone != "positive" || !strings.Contains(res.Attribution.Summary, "3,200.00") {
		t.Fatalf("unexpected attribution summary: %+v", res.Attribution)
	}
	if len(res.StockDeltas) != 3 {
		t.Fatalf("expected 3 stock diff rows (NEW, OLD, VOO), got %d", len(res.StockDeltas))
	}
	// Sorted alphabetically: NEW (新买入), OLD (已清仓), VOO (加仓)
	if !strings.HasPrefix(res.StockDeltas[0].UnitsStatus, "新买入") ||
		!strings.HasPrefix(res.StockDeltas[1].UnitsStatus, "已清仓") ||
		!strings.HasPrefix(res.StockDeltas[2].UnitsStatus, "加仓") {
		t.Fatalf("unexpected stock statuses: %+v", res.StockDeltas)
	}
	if len(res.CategoryDeltas) != 3 || len(res.ChartBars) != 7 {
		t.Fatalf("unexpected category/chart lengths: cats=%d bars=%d", len(res.CategoryDeltas), len(res.ChartBars))
	}
}
