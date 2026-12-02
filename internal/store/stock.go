package store

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"
)

var (
	ErrStockNotFound  = errors.New("未找到指定的股票持仓记录")
	ErrEmptyStockName = errors.New("股票名称和股票代码不能同时为空")
)

// StockItem is the canonical representation of a stock holding inside an asset's content array.
type StockItem struct {
	Name              string  `json:"name"`
	Symbol            string  `json:"symbol"`
	StockType         string  `json:"stockType"`
	Units             float64 `json:"units"`
	AvgPrice          float64 `json:"avgPrice"`
	CurrentPrice      float64 `json:"currentPrice"`
	DividendYield     float64 `json:"dividendYield"`
	AccumulatedProfit float64 `json:"accumulatedProfit"`
	Currency          string  `json:"currency"`
	Remark            string  `json:"remark"`
}

// flexFloat unmarshals either JSON numbers or numeric strings (defensive parity with C# TryParse).
type flexFloat float64

func (f *flexFloat) UnmarshalJSON(data []byte) error {
	trimmed := bytes.TrimSpace(data)
	if len(trimmed) == 0 || string(trimmed) == "null" {
		*f = 0
		return nil
	}
	var num float64
	if err := json.Unmarshal(trimmed, &num); err == nil {
		if math.IsNaN(num) || math.IsInf(num, 0) {
			num = 0
		}
		*f = flexFloat(num)
		return nil
	}
	var str string
	if err := json.Unmarshal(trimmed, &str); err == nil {
		parsed, err := strconv.ParseFloat(strings.TrimSpace(str), 64)
		if err == nil && !math.IsNaN(parsed) && !math.IsInf(parsed, 0) {
			*f = flexFloat(parsed)
			return nil
		}
	}
	*f = 0
	return nil
}

type rawStockFileRecord struct {
	Name                string     `json:"name"`
	Symbol              string     `json:"symbol"`
	StockType           string     `json:"stockType"`
	Sector              string     `json:"sector,omitempty"`
	Units               flexFloat  `json:"units"`
	AvgPrice            flexFloat  `json:"avgPrice"`
	CurrentPrice        flexFloat  `json:"currentPrice"`
	DividendYield       flexFloat  `json:"dividendYield"`
	AccumulatedProfit   *flexFloat `json:"accumulatedProfit,omitempty"`
	AccumulatedDividend *flexFloat `json:"accumulatedDividend,omitempty"`
	Currency            string     `json:"currency"`
	Remark              string     `json:"remark"`
}

func parseStockItemsFromContent(content json.RawMessage, defaultCurrency string) []StockItem {
	trimmed := bytes.TrimSpace(content)
	if len(trimmed) == 0 || string(trimmed) == "null" {
		return []StockItem{}
	}

	var rawItems []rawStockFileRecord
	if err := json.Unmarshal(trimmed, &rawItems); err != nil {
		return []StockItem{}
	}

	if strings.TrimSpace(defaultCurrency) == "" {
		defaultCurrency = "MYR"
	}

	result := make([]StockItem, 0, len(rawItems))
	for _, r := range rawItems {
		stockType := strings.TrimSpace(r.StockType)
		if stockType == "" {
			stockType = strings.TrimSpace(r.Sector)
		}

		var accProfit float64
		if r.AccumulatedProfit != nil {
			accProfit = float64(*r.AccumulatedProfit)
		} else if r.AccumulatedDividend != nil {
			accProfit = float64(*r.AccumulatedDividend)
		}

		curr := strings.TrimSpace(r.Currency)
		if curr == "" {
			curr = defaultCurrency
		}

		result = append(result, StockItem{
			Name:              strings.TrimSpace(r.Name),
			Symbol:            strings.TrimSpace(r.Symbol),
			StockType:         stockType,
			Units:             float64(r.Units),
			AvgPrice:          float64(r.AvgPrice),
			CurrentPrice:      float64(r.CurrentPrice),
			DividendYield:     float64(r.DividendYield),
			AccumulatedProfit: accProfit,
			Currency:          curr,
			Remark:            strings.TrimSpace(r.Remark),
		})
	}
	return result
}

func sanitizeFloat(v float64) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return 0
	}
	return v
}

func normalizeStockInput(input StockItem, defaultCurrency string) (StockItem, error) {
	input.Name = strings.TrimSpace(input.Name)
	input.Symbol = strings.TrimSpace(input.Symbol)
	if input.Name == "" && input.Symbol == "" {
		return input, ErrEmptyStockName
	}
	input.StockType = strings.TrimSpace(input.StockType)
	input.Currency = strings.TrimSpace(input.Currency)
	if input.Currency == "" {
		if strings.TrimSpace(defaultCurrency) != "" {
			input.Currency = strings.TrimSpace(defaultCurrency)
		} else {
			input.Currency = "MYR"
		}
	}
	input.Remark = strings.TrimSpace(input.Remark)
	input.Units = sanitizeFloat(input.Units)
	input.AvgPrice = sanitizeFloat(input.AvgPrice)
	input.CurrentPrice = sanitizeFloat(input.CurrentPrice)
	input.DividendYield = sanitizeFloat(input.DividendYield)
	input.AccumulatedProfit = sanitizeFloat(input.AccumulatedProfit)
	return input, nil
}

func encodeStocksToRawContent(stocks []StockItem) (json.RawMessage, error) {
	if len(stocks) == 0 {
		return nil, nil
	}
	return encodeRawJSON(stocks)
}

// AddAssetStock appends a new stock holding to the specified asset inside a snapshot.
func (s *DataStore) AddAssetStock(snapshotDate string, assetIndex int, input StockItem) ([]SnapshotItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	snapshots, err := s.parseRawSnapshots(root)
	if err != nil {
		return nil, err
	}
	snapIdx := findSnapshotIndex(snapshots, strings.TrimSpace(snapshotDate))
	if snapIdx < 0 {
		return nil, ErrSnapshotNotFound
	}
	if assetIndex < 0 || assetIndex >= len(snapshots[snapIdx].Assets) {
		return nil, ErrAssetNotFound
	}

	asset := &snapshots[snapIdx].Assets[assetIndex]
	clean, err := normalizeStockInput(input, asset.Currency)
	if err != nil {
		return nil, err
	}

	stocks := parseStockItemsFromContent(asset.Content, asset.Currency)
	stocks = append(stocks, clean)

	rawContent, err := encodeStocksToRawContent(stocks)
	if err != nil {
		return nil, fmt.Errorf("编码股票持仓失败: %w", err)
	}
	asset.Content = rawContent

	if err := s.saveRawSnapshotsLocked(root, snapshots); err != nil {
		return nil, err
	}
	return s.buildSnapshotDTOs(root, snapshots)
}

// UpdateAssetStock updates a single stock holding at stockIndex inside the target asset.
func (s *DataStore) UpdateAssetStock(snapshotDate string, assetIndex, stockIndex int, input StockItem) ([]SnapshotItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	snapshots, err := s.parseRawSnapshots(root)
	if err != nil {
		return nil, err
	}
	snapIdx := findSnapshotIndex(snapshots, strings.TrimSpace(snapshotDate))
	if snapIdx < 0 {
		return nil, ErrSnapshotNotFound
	}
	if assetIndex < 0 || assetIndex >= len(snapshots[snapIdx].Assets) {
		return nil, ErrAssetNotFound
	}

	asset := &snapshots[snapIdx].Assets[assetIndex]
	stocks := parseStockItemsFromContent(asset.Content, asset.Currency)
	if stockIndex < 0 || stockIndex >= len(stocks) {
		return nil, ErrStockNotFound
	}

	clean, err := normalizeStockInput(input, asset.Currency)
	if err != nil {
		return nil, err
	}
	stocks[stockIndex] = clean

	rawContent, err := encodeStocksToRawContent(stocks)
	if err != nil {
		return nil, fmt.Errorf("编码股票持仓失败: %w", err)
	}
	asset.Content = rawContent

	if err := s.saveRawSnapshotsLocked(root, snapshots); err != nil {
		return nil, err
	}
	return s.buildSnapshotDTOs(root, snapshots)
}

// DeleteAssetStock removes a stock holding at stockIndex from the target asset.
func (s *DataStore) DeleteAssetStock(snapshotDate string, assetIndex, stockIndex int) ([]SnapshotItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	snapshots, err := s.parseRawSnapshots(root)
	if err != nil {
		return nil, err
	}
	snapIdx := findSnapshotIndex(snapshots, strings.TrimSpace(snapshotDate))
	if snapIdx < 0 {
		return nil, ErrSnapshotNotFound
	}
	if assetIndex < 0 || assetIndex >= len(snapshots[snapIdx].Assets) {
		return nil, ErrAssetNotFound
	}

	asset := &snapshots[snapIdx].Assets[assetIndex]
	stocks := parseStockItemsFromContent(asset.Content, asset.Currency)
	if stockIndex < 0 || stockIndex >= len(stocks) {
		return nil, ErrStockNotFound
	}

	stocks = append(stocks[:stockIndex], stocks[stockIndex+1:]...)
	rawContent, err := encodeStocksToRawContent(stocks)
	if err != nil {
		return nil, fmt.Errorf("编码股票持仓失败: %w", err)
	}
	asset.Content = rawContent

	if err := s.saveRawSnapshotsLocked(root, snapshots); err != nil {
		return nil, err
	}
	return s.buildSnapshotDTOs(root, snapshots)
}
