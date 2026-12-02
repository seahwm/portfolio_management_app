package store

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSnapshotCRUDMetricsAndLosslessStockContent(t *testing.T) {
	tmpDir := t.TempDir()
	dataPath := filepath.Join(tmpDir, "data", "data.json")
	if err := os.MkdirAll(filepath.Dir(dataPath), 0o755); err != nil {
		t.Fatalf("mkdir failed: %v", err)
	}

	seedJSON := `{
  "assetType": [
    {
      "name": "股票",
      "isValOnly": false,
      "isRetirement": false,
      "isParent": false,
      "isDebt": false,
      "sysRec": true
    },
    {
      "name": "银行存款",
      "isValOnly": true,
      "isRetirement": false,
      "isParent": false,
      "isDebt": false
    },
    {
      "name": "房贷",
      "isValOnly": true,
      "isRetirement": false,
      "isParent": false,
      "isDebt": true
    }
  ],
  "stockType": ["美股", "ETF"],
  "data": [
    {
      "date": "2026-08-01",
      "usdRate": 4.0,
      "assets": [
        {
          "name": "IBKR",
          "value": 1500,
          "cost": 1000,
          "currency": "USD",
          "type": "股票",
          "remark": "美股账户",
          "content": [
            {
              "symbol": "VOO",
              "name": "Vanguard S&P 500 ETF",
              "stockType": "ETF",
              "units": 3.0,
              "avgPrice": 400.0,
              "currentPrice": 500.0,
              "dividendYield": 1.35,
              "accumulatedProfit": 50.0,
              "currency": "USD",
              "remark": "核心持仓"
            }
          ]
        },
        {
          "name": "活期储蓄",
          "value": 10000,
          "cost": 0,
          "currency": "MYR",
          "type": "银行存款",
          "remark": ""
        },
        {
          "name": "房屋贷款",
          "value": 2000,
          "cost": 0,
          "currency": "MYR",
          "type": "房贷",
          "remark": ""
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

	// 1. Read snapshots and verify summary KPIs:
	// IBKR = 1500 USD * 4.0 = 6000 MYR (cost = 4000 MYR)
	// Savings = 10000 MYR => TotalWorth = 16000 MYR
	// Debt = 2000 MYR => TotalNetWorth = 14000 MYR
	// StockReturn = 6000 - 4000 = 2000 MYR, StockProfitRate = 50.00%
	snaps, err := ds.GetSnapshots()
	if err != nil {
		t.Fatalf("GetSnapshots failed: %v", err)
	}
	if len(snaps) != 1 {
		t.Fatalf("expected 1 snapshot, got %d", len(snaps))
	}
	s := snaps[0].Summary
	if s.TotalWorth != 16000 || s.TotalLiability != 2000 || s.TotalNetWorth != 14000 || s.StockReturn != 2000 || s.StockProfitRate != 50 {
		t.Fatalf("unexpected summary: %+v", s)
	}
	if snaps[0].Assets[0].StockCount != 1 {
		t.Fatalf("expected stockCount=1, got %d", snaps[0].Assets[0].StockCount)
	}

	// 2. Add a newer snapshot -> must sort descending
	if _, err := ds.AddSnapshot("2026-08-01", 4.1); err != ErrDuplicateDate {
		t.Fatalf("expected ErrDuplicateDate, got %v", err)
	}
	snaps, err = ds.AddSnapshot("2026-09-15", 4.25)
	if err != nil {
		t.Fatalf("AddSnapshot failed: %v", err)
	}
	if len(snaps) != 2 || snaps[0].Date != "2026-09-15" || snaps[1].Date != "2026-08-01" {
		t.Fatalf("unexpected snapshot order: %+v", snaps)
	}

	// 3. Add ValOnly asset with non-zero cost -> cost must be forced to 0
	snaps, err = ds.AddSnapshotAsset("2026-09-15", AssetInput{
		Name:     "Maybank",
		Type:     "银行存款",
		Cost:     999,
		Value:    5000,
		Currency: "MYR",
		Remark:   "备用金",
	})
	if err != nil {
		t.Fatalf("AddSnapshotAsset failed: %v", err)
	}
	if len(snaps[0].Assets) != 1 || snaps[0].Assets[0].Cost != 0 || snaps[0].Assets[0].Value != 5000 {
		t.Fatalf("unexpected added asset: %+v", snaps[0].Assets)
	}

	// 4. Update stock asset on 2026-08-01 -> nested content (VOO) MUST remain intact!
	snaps, err = ds.UpdateSnapshotAsset("2026-08-01", 0, AssetInput{
		Name:     "IBKR 主账户",
		Type:     "股票",
		Cost:     1000,
		Value:    1600,
		Currency: "USD",
		Remark:   "已更新备注",
	})
	if err != nil {
		t.Fatalf("UpdateSnapshotAsset failed: %v", err)
	}
	if snaps[1].Assets[0].StockCount != 1 || snaps[1].Assets[0].Name != "IBKR 主账户" {
		t.Fatalf("expected stockCount preserved, got %+v", snaps[1].Assets[0])
	}

	savedBytes, err := os.ReadFile(dataPath)
	if err != nil {
		t.Fatalf("read saved data.json failed: %v", err)
	}
	savedText := string(savedBytes)
	for _, mustContain := range []string{`"VOO"`, `"Vanguard S&P 500 ETF"`, `"核心持仓"`, `"IBKR 主账户"`} {
		if !strings.Contains(savedText, mustContain) {
			t.Fatalf("expected saved data.json to preserve %s, got:\n%s", mustContain, savedText)
		}
	}

	// 5. Update snapshot meta (date + usdRate) and delete asset & snapshot
	snaps, err = ds.UpdateSnapshotMeta("2026-09-15", "2026-09-20", 4.30)
	if err != nil {
		t.Fatalf("UpdateSnapshotMeta failed: %v", err)
	}
	if snaps[0].Date != "2026-09-20" || snaps[0].UsdRate != 4.30 {
		t.Fatalf("unexpected updated snapshot meta: %+v", snaps[0])
	}

	snaps, err = ds.DeleteSnapshotAsset("2026-09-20", 0)
	if err != nil {
		t.Fatalf("DeleteSnapshotAsset failed: %v", err)
	}
	if len(snaps[0].Assets) != 0 {
		t.Fatalf("expected 0 assets after delete, got %d", len(snaps[0].Assets))
	}

	snaps, err = ds.DeleteSnapshot("2026-09-20")
	if err != nil {
		t.Fatalf("DeleteSnapshot failed: %v", err)
	}
	if len(snaps) != 1 || snaps[0].Date != "2026-08-01" {
		t.Fatalf("expected 1 snapshot remaining, got %+v", snaps)
	}
}

func TestRemarkOnlyExcludedFromAllCalculations(t *testing.T) {
	tmpDir := t.TempDir()
	dataPath := filepath.Join(tmpDir, "data", "data.json")
	if err := os.MkdirAll(filepath.Dir(dataPath), 0o755); err != nil {
		t.Fatalf("mkdir failed: %v", err)
	}

	seedJSON := `{
  "assetType": [
    { "name": "股票", "isValOnly": false, "isRetirement": false, "isParent": false, "isDebt": false, "sysRec": true },
    { "name": "银行存款", "isValOnly": true, "isRetirement": false, "isParent": false, "isDebt": false }
  ],
  "data": [
    {
      "date": "2026-11-30",
      "usdRate": 4.0,
      "assets": [
        { "name": "活期储蓄", "value": 10000, "cost": 0, "currency": "MYR", "type": "银行存款", "remark": "" }
      ]
    }
  ]
}`
	if err := os.WriteFile(dataPath, []byte(seedJSON), 0o644); err != nil {
		t.Fatalf("write seed failed: %v", err)
	}

	ds := NewDataStore(dataPath)
	snaps, err := ds.AddSnapshotAsset("2026-11-30", AssetInput{
		Name:       "旧券商账户",
		Type:       "股票",
		Cost:       5000,
		Value:      8000,
		Currency:   "MYR",
		Remark:     "已全数转去 Moomoo，仅留档记录",
		RemarkOnly: true,
	})
	if err != nil {
		t.Fatalf("AddSnapshotAsset failed: %v", err)
	}

	if len(snaps[0].Assets) != 2 || !snaps[0].Assets[1].RemarkOnly {
		t.Fatalf("expected RemarkOnly=true saved, got %+v", snaps[0].Assets)
	}
	// Summary must ONLY count 活期储蓄 (10000), ignoring the 8000 RemarkOnly asset
	if snaps[0].Summary.TotalWorth != 10000 || snaps[0].Summary.TotalNetWorth != 10000 || snaps[0].Summary.StockAssets != 0 {
		t.Fatalf("RemarkOnly asset leaked into snapshot summary: %+v", snaps[0].Summary)
	}

	// Dashboard must also ignore it
	dash, err := ds.GetDashboardData()
	if err != nil {
		t.Fatalf("GetDashboardData failed: %v", err)
	}
	if dash.Metrics.TotalAssets != 10000 || dash.Metrics.NetWorth != 10000 || dash.Metrics.StockAssets != 0 {
		t.Fatalf("RemarkOnly asset leaked into dashboard metrics: %+v", dash.Metrics)
	}

	// Comparison must also ignore it in metrics and category breakdown
	cmp, err := ds.CompareSnapshots("2026-11-30", "2026-11-30")
	if err != nil {
		t.Fatalf("CompareSnapshots failed: %v", err)
	}
	if cmp.TotalAssets.Target != 10000 || len(cmp.CategoryDeltas) != 1 || cmp.CategoryDeltas[0].CategoryName != "银行存款" {
		t.Fatalf("RemarkOnly asset leaked into comparison: %+v", cmp)
	}
}
