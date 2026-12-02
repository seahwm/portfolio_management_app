package store

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

var (
	ErrIncompleteStockMapping = errors.New("请填写股票代码和程序记录别名")
	ErrStockMappingNotFound   = errors.New("未找到要操作的股票映射记录")
)

// StockMapping matches data.json["stockMapping"][*] entries.
type StockMapping struct {
	Symbol    string `json:"symbol"`
	Alias     string `json:"alias"`
	StockType string `json:"stockType"`
}

// SyncStockMappingsResult reports how many new mappings were added from snapshot holdings.
type SyncStockMappingsResult struct {
	AddedCount int            `json:"addedCount"`
	Mappings   []StockMapping `json:"mappings"`
}

func (s *DataStore) parseStockMappings(root map[string]json.RawMessage) ([]StockMapping, error) {
	raw, ok := root["stockMapping"]
	if !ok || len(bytes.TrimSpace(raw)) == 0 || string(bytes.TrimSpace(raw)) == "null" {
		return []StockMapping{}, nil
	}

	var rawItems []StockMapping
	if err := json.Unmarshal(raw, &rawItems); err != nil {
		return nil, fmt.Errorf("解析 stockMapping 字段失败: %w", err)
	}

	result := make([]StockMapping, 0, len(rawItems))
	for _, item := range rawItems {
		item.Symbol = strings.TrimSpace(item.Symbol)
		item.Alias = strings.TrimSpace(item.Alias)
		item.StockType = strings.TrimSpace(item.StockType)
		if item.Symbol == "" && item.Alias == "" {
			continue
		}
		result = append(result, item)
	}
	return result, nil
}

func (s *DataStore) saveStockMappingsLocked(root map[string]json.RawMessage, mappings []StockMapping) error {
	if mappings == nil {
		mappings = []StockMapping{}
	}
	encoded, err := encodeRawJSON(mappings)
	if err != nil {
		return fmt.Errorf("编码 stockMapping 失败: %w", err)
	}
	root["stockMapping"] = encoded
	return s.writeRootLocked(root)
}

func findStockMappingIndex(mappings []StockMapping, symbol string) int {
	trimmed := strings.TrimSpace(symbol)
	// Prefer exact match first, then case-insensitive match.
	for i, m := range mappings {
		if m.Symbol == trimmed {
			return i
		}
	}
	for i, m := range mappings {
		if strings.EqualFold(m.Symbol, trimmed) {
			return i
		}
	}
	return -1
}

// GetStockMappings returns all stock mapping entries from data.json.
func (s *DataStore) GetStockMappings() ([]StockMapping, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	return s.parseStockMappings(root)
}

// AddStockMapping validates and appends a new stock mapping entry.
func (s *DataStore) AddStockMapping(input StockMapping) ([]StockMapping, error) {
	input.Symbol = strings.TrimSpace(input.Symbol)
	input.Alias = strings.TrimSpace(input.Alias)
	input.StockType = strings.TrimSpace(input.StockType)
	if input.Symbol == "" || input.Alias == "" {
		return nil, ErrIncompleteStockMapping
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	mappings, err := s.parseStockMappings(root)
	if err != nil {
		return nil, err
	}

	for _, existing := range mappings {
		if strings.EqualFold(existing.Symbol, input.Symbol) {
			return nil, fmt.Errorf("股票代码 %q 已有映射记录，请在左侧列表中选择编辑", input.Symbol)
		}
	}

	mappings = append(mappings, input)
	if err := s.saveStockMappingsLocked(root, mappings); err != nil {
		return nil, err
	}
	return mappings, nil
}

// UpdateStockMapping updates an existing stock mapping identified by oldSymbol.
func (s *DataStore) UpdateStockMapping(oldSymbol string, updated StockMapping) ([]StockMapping, error) {
	updated.Symbol = strings.TrimSpace(updated.Symbol)
	updated.Alias = strings.TrimSpace(updated.Alias)
	updated.StockType = strings.TrimSpace(updated.StockType)
	if updated.Symbol == "" || updated.Alias == "" {
		return nil, ErrIncompleteStockMapping
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	mappings, err := s.parseStockMappings(root)
	if err != nil {
		return nil, err
	}

	targetIdx := findStockMappingIndex(mappings, oldSymbol)
	if targetIdx < 0 {
		return nil, ErrStockMappingNotFound
	}

	for i, existing := range mappings {
		if i != targetIdx && strings.EqualFold(existing.Symbol, updated.Symbol) {
			return nil, fmt.Errorf("股票代码 %q 已被其他映射记录使用", updated.Symbol)
		}
	}

	mappings[targetIdx] = updated
	if err := s.saveStockMappingsLocked(root, mappings); err != nil {
		return nil, err
	}
	return mappings, nil
}

// DeleteStockMapping removes an existing stock mapping matching symbol.
func (s *DataStore) DeleteStockMapping(symbol string) ([]StockMapping, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	mappings, err := s.parseStockMappings(root)
	if err != nil {
		return nil, err
	}

	targetIdx := findStockMappingIndex(mappings, symbol)
	if targetIdx < 0 {
		return nil, ErrStockMappingNotFound
	}

	mappings = append(mappings[:targetIdx], mappings[targetIdx+1:]...)
	if err := s.saveStockMappingsLocked(root, mappings); err != nil {
		return nil, err
	}
	return mappings, nil
}

// SyncStockMappings scans all snapshot stock holdings and adds missing symbol mappings.
func (s *DataStore) SyncStockMappings() (SyncStockMappingsResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return SyncStockMappingsResult{}, err
	}
	mappings, err := s.parseStockMappings(root)
	if err != nil {
		return SyncStockMappingsResult{}, err
	}
	snapshots, err := s.parseRawSnapshots(root)
	if err != nil {
		return SyncStockMappingsResult{}, err
	}

	existingSymbols := make(map[string]struct{}, len(mappings))
	for _, m := range mappings {
		key := strings.ToLower(strings.TrimSpace(m.Symbol))
		if key != "" {
			existingSymbols[key] = struct{}{}
		}
	}

	addedCount := 0
	for _, snap := range snapshots {
		for _, asset := range snap.Assets {
			if asset.RemarkOnly {
				continue
			}
			content := bytes.TrimSpace(asset.Content)
			if len(content) == 0 || string(content) == "null" {
				continue
			}
			var stocks []rawStockRecord
			if err := json.Unmarshal(content, &stocks); err != nil {
				continue
			}
			for _, st := range stocks {
				symbol := strings.TrimSpace(st.Symbol)
				if symbol == "" {
					continue
				}
				key := strings.ToLower(symbol)
				if _, exists := existingSymbols[key]; exists {
					continue
				}
				existingSymbols[key] = struct{}{}

				alias := strings.TrimSpace(st.Name)
				if alias == "" {
					alias = symbol
				}
				stockType := strings.TrimSpace(st.StockType)
				if stockType == "" {
					stockType = strings.TrimSpace(st.Sector)
				}

				mappings = append(mappings, StockMapping{
					Symbol:    symbol,
					Alias:     alias,
					StockType: stockType,
				})
				addedCount++
			}
		}
	}

	if addedCount > 0 {
		if err := s.saveStockMappingsLocked(root, mappings); err != nil {
			return SyncStockMappingsResult{}, err
		}
	}

	return SyncStockMappingsResult{
		AddedCount: addedCount,
		Mappings:   mappings,
	}, nil
}
