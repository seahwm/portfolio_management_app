package store

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestStockMappingCRUDAndSync(t *testing.T) {
	tmpDir := t.TempDir()
	dataPath := filepath.Join(tmpDir, "data", "data.json")
	if err := os.MkdirAll(filepath.Dir(dataPath), 0o755); err != nil {
		t.Fatalf("mkdir failed: %v", err)
	}

	seedJSON := `{
  "stockType": ["美股", "ETF", "马股"],
  "stockMapping": [
    { "symbol": "VOO", "alias": "标普500 ETF", "stockType": "ETF" }
  ],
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
            { "symbol": "voo", "name": "Vanguard S&P 500", "stockType": "ETF", "units": 5, "currentPrice": 500, "currency": "USD" },
            { "symbol": "US.AAPL", "name": "Apple Inc", "stockType": "美股", "units": 10, "currentPrice": 200, "currency": "USD" },
            { "symbol": "1155.KL", "name": "", "sector": "马股", "units": 100, "currentPrice": 10, "currency": "MYR" }
          ]
        }
      ]
    }
  ]
}
`
	if err := os.WriteFile(dataPath, []byte(seedJSON), 0o644); err != nil {
		t.Fatalf("write seed failed: %v", err)
	}

	ds := NewDataStore(dataPath)

	// 1. Sync from holdings: "voo" already exists case-insensitively; should add US.AAPL and 1155.KL
	syncRes, err := ds.SyncStockMappings()
	if err != nil {
		t.Fatalf("SyncStockMappings failed: %v", err)
	}
	if syncRes.AddedCount != 2 || len(syncRes.Mappings) != 3 {
		t.Fatalf("expected AddedCount=2, len=3, got %+v", syncRes)
	}
	if syncRes.Mappings[1].Symbol != "US.AAPL" || syncRes.Mappings[1].Alias != "Apple Inc" {
		t.Fatalf("unexpected synced item[1]: %+v", syncRes.Mappings[1])
	}
	if syncRes.Mappings[2].Symbol != "1155.KL" || syncRes.Mappings[2].Alias != "1155.KL" || syncRes.Mappings[2].StockType != "马股" {
		t.Fatalf("unexpected synced item[2]: %+v", syncRes.Mappings[2])
	}

	// Re-sync should add 0
	syncRes2, err := ds.SyncStockMappings()
	if err != nil || syncRes2.AddedCount != 0 {
		t.Fatalf("expected 0 added on second sync, got %+v err=%v", syncRes2, err)
	}

	// 2. Add validation (incomplete & case-insensitive duplicate)
	if _, err := ds.AddStockMapping(StockMapping{Symbol: "MSFT", Alias: ""}); err != ErrIncompleteStockMapping {
		t.Fatalf("expected ErrIncompleteStockMapping, got %v", err)
	}
	if _, err := ds.AddStockMapping(StockMapping{Symbol: "us.aapl", Alias: "Apple Dup"}); err == nil || !strings.Contains(err.Error(), "已有映射记录") {
		t.Fatalf("expected duplicate error, got %v", err)
	}
	items, err := ds.AddStockMapping(StockMapping{Symbol: "US.NVDA", Alias: "英伟达", StockType: "美股"})
	if err != nil || len(items) != 4 {
		t.Fatalf("AddStockMapping failed: len=%d err=%v", len(items), err)
	}

	// 3. Update with duplicate rejection and valid edit
	if _, err := ds.UpdateStockMapping("US.NVDA", StockMapping{Symbol: "voo", Alias: "冲突"}); err == nil || !strings.Contains(err.Error(), "已被其他映射记录使用") {
		t.Fatalf("expected update duplicate error, got %v", err)
	}
	items, err = ds.UpdateStockMapping("US.NVDA", StockMapping{Symbol: "NVDA", Alias: "NVIDIA", StockType: "美股"})
	if err != nil || items[3].Symbol != "NVDA" || items[3].Alias != "NVIDIA" {
		t.Fatalf("UpdateStockMapping failed: %+v err=%v", items, err)
	}

	// 4. Delete
	items, err = ds.DeleteStockMapping("NVDA")
	if err != nil || len(items) != 3 {
		t.Fatalf("DeleteStockMapping failed: len=%d err=%v", len(items), err)
	}
}
