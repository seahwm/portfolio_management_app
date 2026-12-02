package store

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestAssetTypeCRUDSystemProtectionAndCascade(t *testing.T) {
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
    }
  ],
  "data": [
    {
      "date": "2026-09-01",
      "usdRate": 4.2500,
      "assets": [
        {
          "name": "Maybank",
          "value": 12345.67,
          "cost": 12345.67,
          "currency": "MYR",
          "type": "银行存款",
          "remark": "活期"
        }
      ]
    }
  ],
  "stockType": ["美股", "ETF"]
}
`
	if err := os.WriteFile(dataPath, []byte(seedJSON), 0o644); err != nil {
		t.Fatalf("write seed failed: %v", err)
	}

	ds := NewDataStore(dataPath)

	// 1. Read initial list
	items, err := ds.GetAssetTypes()
	if err != nil {
		t.Fatalf("GetAssetTypes failed: %v", err)
	}
	if len(items) != 2 || !items[0].SysRec || items[1].SysRec {
		t.Fatalf("unexpected initial items: %+v", items)
	}

	// 2. System record cannot be updated or deleted
	if _, err := ds.UpdateAssetType("股票", AssetType{Name: "股票改"}); err != ErrReadOnlyAssetType {
		t.Fatalf("expected ErrReadOnlyAssetType on update, got %v", err)
	}
	if _, err := ds.DeleteAssetType("股票"); err != ErrReadOnlyAssetType {
		t.Fatalf("expected ErrReadOnlyAssetType on delete, got %v", err)
	}

	// 3. Add custom asset type & verify validation
	if _, err := ds.AddAssetType(AssetType{Name: "  "}); err != ErrEmptyAssetType {
		t.Fatalf("expected ErrEmptyAssetType, got %v", err)
	}
	if _, err := ds.AddAssetType(AssetType{Name: "银行存款"}); err != ErrDuplicateAssetType {
		t.Fatalf("expected ErrDuplicateAssetType, got %v", err)
	}
	items, err = ds.AddAssetType(AssetType{
		Name:         "  房贷  ",
		IsDebt:       true,
		IsValOnly:    true,
		IsRetirement: false,
		IsParent:     false,
		SysRec:       true, // should be stripped for user-added records
	})
	if err != nil {
		t.Fatalf("AddAssetType failed: %v", err)
	}
	if len(items) != 3 || items[2].Name != "房贷" || !items[2].IsDebt || items[2].SysRec {
		t.Fatalf("unexpected added item: %+v", items)
	}

	// 4. Rename referenced asset type and verify cascade into data[*].assets[*].type
	items, err = ds.UpdateAssetType("银行存款", AssetType{
		Name:      "现金存款",
		IsValOnly: true,
		IsParent:  true,
	})
	if err != nil {
		t.Fatalf("UpdateAssetType failed: %v", err)
	}
	if items[1].Name != "现金存款" || !items[1].IsParent {
		t.Fatalf("unexpected updated item: %+v", items[1])
	}

	// Verify referenced asset type cannot be deleted
	if _, err := ds.DeleteAssetType("现金存款"); err == nil || !strings.Contains(err.Error(), "引用") {
		t.Fatalf("expected reference protection error, got %v", err)
	}

	// Verify unreferenced custom type CAN be deleted
	items, err = ds.DeleteAssetType("房贷")
	if err != nil {
		t.Fatalf("DeleteAssetType failed: %v", err)
	}
	if len(items) != 2 {
		t.Fatalf("expected 2 items after delete, got %d", len(items))
	}

	// Verify saved JSON cascaded asset type name while preserving other values & sysRec omitempty
	savedBytes, err := os.ReadFile(dataPath)
	if err != nil {
		t.Fatalf("read saved data.json failed: %v", err)
	}
	savedText := string(savedBytes)
	for _, mustContain := range []string{
		`"type": "现金存款"`,
		`"usdRate": 4.2500`,
		`"value": 12345.67`,
		`"stockType"`,
		`"sysRec": true`,
	} {
		if !strings.Contains(savedText, mustContain) {
			t.Fatalf("expected saved JSON to contain %s, got:\n%s", mustContain, savedText)
		}
	}
	if strings.Contains(savedText, `"sysRec": false`) {
		t.Fatalf("expected sysRec:false to be omitted, got:\n%s", savedText)
	}
}
