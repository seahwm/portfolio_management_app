package store

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestStockTypeCRUDAndLosslessPreservation(t *testing.T) {
	tmpDir := t.TempDir()
	dataPath := filepath.Join(tmpDir, "data", "data.json")
	if err := os.MkdirAll(filepath.Dir(dataPath), 0o755); err != nil {
		t.Fatalf("mkdir failed: %v", err)
	}

	seedJSON := `{
  "assetType": [
    {
      "name": "银行存款",
      "isValOnly": true
    }
  ],
  "data": [
    {
      "date": "2026-09-01",
      "usdRate": 4.2500,
      "assets": []
    }
  ],
  "stockMapping": [
    {
      "symbol": "VOO",
      "alias": "标普500",
      "stockType": "ETF"
    }
  ],
  "stockType": [
    "美股",
    "ETF"
  ]
}
`
	if err := os.WriteFile(dataPath, []byte(seedJSON), 0o644); err != nil {
		t.Fatalf("write seed failed: %v", err)
	}

	ds := NewDataStore(dataPath)

	// 1. Read initial list
	got, err := ds.GetStockTypes()
	if err != nil {
		t.Fatalf("GetStockTypes failed: %v", err)
	}
	want := []string{"美股", "ETF"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("GetStockTypes = %v, want %v", got, want)
	}

	// 2. Add new type & check duplicate/empty rejection
	if _, err := ds.AddStockType("   "); err != ErrEmptyStockType {
		t.Fatalf("expected ErrEmptyStockType, got %v", err)
	}
	if _, err := ds.AddStockType("美股"); err != ErrDuplicateStockType {
		t.Fatalf("expected ErrDuplicateStockType, got %v", err)
	}
	got, err = ds.AddStockType("  马股  ")
	if err != nil {
		t.Fatalf("AddStockType failed: %v", err)
	}
	want = []string{"美股", "ETF", "马股"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("after AddStockType = %v, want %v", got, want)
	}

	// 3. Update existing type & check duplicate rejection
	if _, err := ds.UpdateStockType("马股", "美股"); err != ErrDuplicateStockType {
		t.Fatalf("expected ErrDuplicateStockType on rename conflict, got %v", err)
	}
	got, err = ds.UpdateStockType("马股", "高股息")
	if err != nil {
		t.Fatalf("UpdateStockType failed: %v", err)
	}
	want = []string{"美股", "ETF", "高股息"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("after UpdateStockType = %v, want %v", got, want)
	}

	// 4. Delete type
	got, err = ds.DeleteStockType("ETF")
	if err != nil {
		t.Fatalf("DeleteStockType failed: %v", err)
	}
	want = []string{"美股", "高股息"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("after DeleteStockType = %v, want %v", got, want)
	}

	// 5. Verify untouched sections and Chinese UTF-8 encoding (no HTML/unicode escaping)
	savedBytes, err := os.ReadFile(dataPath)
	if err != nil {
		t.Fatalf("read saved data.json failed: %v", err)
	}
	savedText := string(savedBytes)
	for _, mustContain := range []string{`"银行存款"`, `"usdRate": 4.2500`, `"标普500"`, `"高股息"`} {
		if !strings.Contains(savedText, mustContain) {
			t.Fatalf("expected saved data.json to preserve %s, got:\n%s", mustContain, savedText)
		}
	}
}

func TestStockTypeEmptyOrMissingFile(t *testing.T) {
	tmpDir := t.TempDir()
	dataPath := filepath.Join(tmpDir, "data", "data.json")
	ds := NewDataStore(dataPath)

	got, err := ds.GetStockTypes()
	if err != nil {
		t.Fatalf("GetStockTypes on missing file failed: %v", err)
	}
	if len(got) != 0 {
		t.Fatalf("expected empty slice, got %v", got)
	}

	got, err = ds.AddStockType("债券")
	if err != nil {
		t.Fatalf("AddStockType on new file failed: %v", err)
	}
	if !reflect.DeepEqual(got, []string{"债券"}) {
		t.Fatalf("got %v, want [债券]", got)
	}
}
