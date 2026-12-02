package store

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"math/big"
	"sort"
	"strconv"
	"strings"
	"time"
)

var (
	ErrInvalidDate      = errors.New("日期格式无效，请使用 YYYY-MM-DD 格式")
	ErrInvalidUsdRate   = errors.New("美元汇率不能为负数")
	ErrDuplicateDate    = errors.New("该日期的资产快照已存在")
	ErrSnapshotNotFound = errors.New("未找到指定的资产快照")
	ErrAssetNotFound    = errors.New("未找到指定的资产记录")
	ErrEmptyAssetName   = errors.New("资产名称不能为空")
)

// SnapshotSummaryMetrics holds the MYR-converted KPI summary for a snapshot.
type SnapshotSummaryMetrics struct {
	TotalWorth      float64 `json:"totalWorth"`
	TotalLiability  float64 `json:"totalLiability"`
	TotalNetWorth   float64 `json:"totalNetWorth"`
	StockAssets     float64 `json:"stockAssets"`
	StockReturn     float64 `json:"stockReturn"`
	StockProfitRate float64 `json:"stockProfitRate"`
}

// AssetItem is the frontend-facing DTO for a single asset within a snapshot.
type AssetItem struct {
	Name       string      `json:"name"`
	Type       string      `json:"type"`
	Cost       float64     `json:"cost"`
	Value      float64     `json:"value"`
	Currency   string      `json:"currency"`
	Remark     string      `json:"remark"`
	RemarkOnly bool        `json:"remarkOnly"`
	StockCount int         `json:"stockCount"`
	Stocks     []StockItem `json:"stocks"`
}

// AssetInput is the payload accepted when adding or updating a snapshot asset.
type AssetInput struct {
	Name       string  `json:"name"`
	Type       string  `json:"type"`
	Cost       float64 `json:"cost"`
	Value      float64 `json:"value"`
	Currency   string  `json:"currency"`
	Remark     string  `json:"remark"`
	RemarkOnly bool    `json:"remarkOnly"`
}

// SnapshotItem is the frontend-facing DTO for a snapshot record and its computed KPIs.
type SnapshotItem struct {
	Date    string                 `json:"date"`
	UsdRate float64                `json:"usdRate"`
	Assets  []AssetItem            `json:"assets"`
	Summary SnapshotSummaryMetrics `json:"summary"`
}

// rawAssetRecord mirrors data.json["data"][*]["assets"][*] while preserving
// layer-3 stock holdings ("content") byte-for-byte via json.RawMessage.
type rawAssetRecord struct {
	Name       string          `json:"name"`
	AssetName  string          `json:"assetName,omitempty"`
	Value      float64         `json:"value"`
	Currency   string          `json:"currency"`
	Cost       float64         `json:"cost"`
	Type       string          `json:"type"`
	Remark     string          `json:"remark"`
	RemarkOnly bool            `json:"remarkOnly,omitempty"`
	Content    json.RawMessage `json:"content,omitempty"`
}

type rawSnapshotRecord struct {
	Date    string           `json:"date"`
	UsdRate float64          `json:"usdRate"`
	Assets  []rawAssetRecord `json:"assets"`
}

func ratFromFloat(v float64) *big.Rat {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return new(big.Rat)
	}
	s := strconv.FormatFloat(v, 'f', -1, 64)
	r, ok := new(big.Rat).SetString(s)
	if !ok {
		return new(big.Rat)
	}
	return r
}

func ratToFloat2(r *big.Rat) float64 {
	f, _ := r.Float64()
	if math.IsNaN(f) || math.IsInf(f, 0) {
		return 0
	}
	return math.Round(f*100) / 100
}

func convertToMyrRat(amount float64, currency string, usdRate float64) *big.Rat {
	amt := ratFromFloat(amount)
	if strings.EqualFold(strings.TrimSpace(currency), "USD") {
		rate := usdRate
		if rate <= 0 {
			rate = 1
		}
		return new(big.Rat).Mul(amt, ratFromFloat(rate))
	}
	return amt
}

func computeSnapshotSummary(snap rawSnapshotRecord, assetTypeMap map[string]AssetType) SnapshotSummaryMetrics {
	totalWorth := new(big.Rat)
	totalLiability := new(big.Rat)
	stockValue := new(big.Rat)
	stockCost := new(big.Rat)

	for _, asset := range snap.Assets {
		if asset.RemarkOnly {
			continue
		}
		at, hasType := assetTypeMap[asset.Type]
		valMyr := convertToMyrRat(asset.Value, asset.Currency, snap.UsdRate)

		if hasType && at.IsDebt {
			totalLiability.Add(totalLiability, valMyr)
		} else {
			totalWorth.Add(totalWorth, valMyr)
		}

		if asset.Type == "股票" {
			stockValue.Add(stockValue, valMyr)
			costMyr := convertToMyrRat(asset.Cost, asset.Currency, snap.UsdRate)
			stockCost.Add(stockCost, costMyr)
		}
	}

	totalNetWorth := new(big.Rat).Sub(totalWorth, totalLiability)
	stockReturn := new(big.Rat).Sub(stockValue, stockCost)

	var stockProfitRate float64
	if stockCost.Sign() > 0 {
		ratio := new(big.Rat).Quo(stockReturn, stockCost)
		ratio.Mul(ratio, big.NewRat(100, 1))
		stockProfitRate = ratToFloat2(ratio)
	}

	return SnapshotSummaryMetrics{
		TotalWorth:      ratToFloat2(totalWorth),
		TotalLiability:  ratToFloat2(totalLiability),
		TotalNetWorth:   ratToFloat2(totalNetWorth),
		StockAssets:     ratToFloat2(stockValue),
		StockReturn:     ratToFloat2(stockReturn),
		StockProfitRate: stockProfitRate,
	}
}

func countRawStocks(content json.RawMessage) int {
	trimmed := bytes.TrimSpace(content)
	if len(trimmed) == 0 || string(trimmed) == "null" {
		return 0
	}
	var items []json.RawMessage
	if err := json.Unmarshal(trimmed, &items); err != nil {
		return 0
	}
	return len(items)
}

func normalizeRawContent(content json.RawMessage) json.RawMessage {
	trimmed := bytes.TrimSpace(content)
	if len(trimmed) == 0 || string(trimmed) == "null" || string(trimmed) == "[]" {
		return nil
	}
	return trimmed
}

func (s *DataStore) parseRawSnapshots(root map[string]json.RawMessage) ([]rawSnapshotRecord, error) {
	raw, ok := root["data"]
	if !ok || len(bytes.TrimSpace(raw)) == 0 || string(bytes.TrimSpace(raw)) == "null" {
		return []rawSnapshotRecord{}, nil
	}

	var snapshots []rawSnapshotRecord
	if err := json.Unmarshal(raw, &snapshots); err != nil {
		return nil, fmt.Errorf("解析 data 字段失败: %w", err)
	}

	for i := range snapshots {
		if snapshots[i].Assets == nil {
			snapshots[i].Assets = []rawAssetRecord{}
		}
		for j := range snapshots[i].Assets {
			a := &snapshots[i].Assets[j]
			if strings.TrimSpace(a.Name) == "" && strings.TrimSpace(a.AssetName) != "" {
				a.Name = a.AssetName
			}
			a.AssetName = ""
			a.Content = normalizeRawContent(a.Content)
		}
	}

	sortSnapshotsDesc(snapshots)
	return snapshots, nil
}

func sortSnapshotsDesc(snapshots []rawSnapshotRecord) {
	sort.SliceStable(snapshots, func(i, j int) bool {
		return snapshots[i].Date > snapshots[j].Date
	})
}

func (s *DataStore) buildSnapshotDTOs(root map[string]json.RawMessage, snapshots []rawSnapshotRecord) ([]SnapshotItem, error) {
	assetTypes, err := s.parseAssetTypes(root)
	if err != nil {
		return nil, err
	}
	assetTypeMap := make(map[string]AssetType, len(assetTypes))
	for _, at := range assetTypes {
		assetTypeMap[at.Name] = at
	}

	result := make([]SnapshotItem, 0, len(snapshots))
	for _, snap := range snapshots {
		assets := make([]AssetItem, 0, len(snap.Assets))
		for _, a := range snap.Assets {
			name := a.Name
			if strings.TrimSpace(name) == "" {
				name = "未命名"
			}
			currency := a.Currency
			if strings.TrimSpace(currency) == "" {
				currency = "MYR"
			}
			stocks := parseStockItemsFromContent(a.Content, currency)
			assets = append(assets, AssetItem{
				Name:       name,
				Type:       a.Type,
				Cost:       a.Cost,
				Value:      a.Value,
				Currency:   currency,
				Remark:     a.Remark,
				RemarkOnly: a.RemarkOnly,
				StockCount: len(stocks),
				Stocks:     stocks,
			})
		}

		result = append(result, SnapshotItem{
			Date:    snap.Date,
			UsdRate: snap.UsdRate,
			Assets:  assets,
			Summary: computeSnapshotSummary(snap, assetTypeMap),
		})
	}
	return result, nil
}

func (s *DataStore) saveRawSnapshotsLocked(root map[string]json.RawMessage, snapshots []rawSnapshotRecord) error {
	if snapshots == nil {
		snapshots = []rawSnapshotRecord{}
	}
	sortSnapshotsDesc(snapshots)

	encoded, err := encodeRawJSON(snapshots)
	if err != nil {
		return fmt.Errorf("编码 data 字段失败: %w", err)
	}
	root["data"] = encoded
	return s.writeRootLocked(root)
}

func validateSnapshotDate(dateStr string) (string, error) {
	trimmed := strings.TrimSpace(dateStr)
	if _, err := time.Parse("2006-01-02", trimmed); err != nil {
		return "", ErrInvalidDate
	}
	return trimmed, nil
}

func validateUsdRate(rate float64) error {
	if math.IsNaN(rate) || math.IsInf(rate, 0) || rate < 0 {
		return ErrInvalidUsdRate
	}
	return nil
}

func findSnapshotIndex(snapshots []rawSnapshotRecord, date string) int {
	for i, snap := range snapshots {
		if snap.Date == date {
			return i
		}
	}
	return -1
}

func normalizeAssetInput(input AssetInput, assetTypeMap map[string]AssetType) (AssetInput, error) {
	input.Name = strings.TrimSpace(input.Name)
	if input.Name == "" {
		return input, ErrEmptyAssetName
	}
	input.Type = strings.TrimSpace(input.Type)
	input.Currency = strings.TrimSpace(input.Currency)
	if input.Currency == "" {
		input.Currency = "MYR"
	}
	input.Remark = strings.TrimSpace(input.Remark)

	if math.IsNaN(input.Cost) || math.IsInf(input.Cost, 0) {
		input.Cost = 0
	}
	if math.IsNaN(input.Value) || math.IsInf(input.Value, 0) {
		input.Value = 0
	}

	if at, ok := assetTypeMap[input.Type]; ok && (at.IsValOnly || at.IsDebt) {
		input.Cost = 0
	}
	return input, nil
}

// GetSnapshots returns all snapshots sorted descending by date along with computed summaries.
func (s *DataStore) GetSnapshots() ([]SnapshotItem, error) {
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
	return s.buildSnapshotDTOs(root, snapshots)
}

// AddSnapshot creates a new snapshot for the given date and USD exchange rate.
func (s *DataStore) AddSnapshot(date string, usdRate float64) ([]SnapshotItem, error) {
	validDate, err := validateSnapshotDate(date)
	if err != nil {
		return nil, err
	}
	if err := validateUsdRate(usdRate); err != nil {
		return nil, err
	}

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
	if findSnapshotIndex(snapshots, validDate) >= 0 {
		return nil, ErrDuplicateDate
	}

	snapshots = append(snapshots, rawSnapshotRecord{
		Date:    validDate,
		UsdRate: usdRate,
		Assets:  []rawAssetRecord{},
	})

	if err := s.saveRawSnapshotsLocked(root, snapshots); err != nil {
		return nil, err
	}
	return s.buildSnapshotDTOs(root, snapshots)
}

// UpdateSnapshotMeta updates a snapshot's date and USD exchange rate while preserving all assets.
func (s *DataStore) UpdateSnapshotMeta(oldDate, newDate string, usdRate float64) ([]SnapshotItem, error) {
	validNewDate, err := validateSnapshotDate(newDate)
	if err != nil {
		return nil, err
	}
	if err := validateUsdRate(usdRate); err != nil {
		return nil, err
	}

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

	idx := findSnapshotIndex(snapshots, strings.TrimSpace(oldDate))
	if idx < 0 {
		return nil, ErrSnapshotNotFound
	}
	if validNewDate != snapshots[idx].Date && findSnapshotIndex(snapshots, validNewDate) >= 0 {
		return nil, ErrDuplicateDate
	}

	snapshots[idx].Date = validNewDate
	snapshots[idx].UsdRate = usdRate

	if err := s.saveRawSnapshotsLocked(root, snapshots); err != nil {
		return nil, err
	}
	return s.buildSnapshotDTOs(root, snapshots)
}

// DeleteSnapshot removes the snapshot matching the given date.
func (s *DataStore) DeleteSnapshot(date string) ([]SnapshotItem, error) {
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

	idx := findSnapshotIndex(snapshots, strings.TrimSpace(date))
	if idx < 0 {
		return nil, ErrSnapshotNotFound
	}

	snapshots = append(snapshots[:idx], snapshots[idx+1:]...)
	if err := s.saveRawSnapshotsLocked(root, snapshots); err != nil {
		return nil, err
	}
	return s.buildSnapshotDTOs(root, snapshots)
}

// AddSnapshotAsset appends a new asset to the target snapshot.
func (s *DataStore) AddSnapshotAsset(snapshotDate string, input AssetInput) ([]SnapshotItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	assetTypes, err := s.parseAssetTypes(root)
	if err != nil {
		return nil, err
	}
	assetTypeMap := make(map[string]AssetType, len(assetTypes))
	for _, at := range assetTypes {
		assetTypeMap[at.Name] = at
	}

	cleanInput, err := normalizeAssetInput(input, assetTypeMap)
	if err != nil {
		return nil, err
	}

	snapshots, err := s.parseRawSnapshots(root)
	if err != nil {
		return nil, err
	}
	idx := findSnapshotIndex(snapshots, strings.TrimSpace(snapshotDate))
	if idx < 0 {
		return nil, ErrSnapshotNotFound
	}

	snapshots[idx].Assets = append(snapshots[idx].Assets, rawAssetRecord{
		Name:       cleanInput.Name,
		Value:      cleanInput.Value,
		Currency:   cleanInput.Currency,
		Cost:       cleanInput.Cost,
		Type:       cleanInput.Type,
		Remark:     cleanInput.Remark,
		RemarkOnly: cleanInput.RemarkOnly,
	})

	if err := s.saveRawSnapshotsLocked(root, snapshots); err != nil {
		return nil, err
	}
	return s.buildSnapshotDTOs(root, snapshots)
}

// UpdateSnapshotAsset updates an asset at assetIndex while preserving its nested stock holdings ("content").
func (s *DataStore) UpdateSnapshotAsset(snapshotDate string, assetIndex int, input AssetInput) ([]SnapshotItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	assetTypes, err := s.parseAssetTypes(root)
	if err != nil {
		return nil, err
	}
	assetTypeMap := make(map[string]AssetType, len(assetTypes))
	for _, at := range assetTypes {
		assetTypeMap[at.Name] = at
	}

	cleanInput, err := normalizeAssetInput(input, assetTypeMap)
	if err != nil {
		return nil, err
	}

	snapshots, err := s.parseRawSnapshots(root)
	if err != nil {
		return nil, err
	}
	idx := findSnapshotIndex(snapshots, strings.TrimSpace(snapshotDate))
	if idx < 0 {
		return nil, ErrSnapshotNotFound
	}
	if assetIndex < 0 || assetIndex >= len(snapshots[idx].Assets) {
		return nil, ErrAssetNotFound
	}

	// Preserve existing layer-3 stock holdings byte-for-byte.
	existingContent := snapshots[idx].Assets[assetIndex].Content
	snapshots[idx].Assets[assetIndex] = rawAssetRecord{
		Name:       cleanInput.Name,
		Value:      cleanInput.Value,
		Currency:   cleanInput.Currency,
		Cost:       cleanInput.Cost,
		Type:       cleanInput.Type,
		Remark:     cleanInput.Remark,
		RemarkOnly: cleanInput.RemarkOnly,
		Content:    existingContent,
	}

	if err := s.saveRawSnapshotsLocked(root, snapshots); err != nil {
		return nil, err
	}
	return s.buildSnapshotDTOs(root, snapshots)
}

// DeleteSnapshotAsset removes an asset at assetIndex from the target snapshot.
func (s *DataStore) DeleteSnapshotAsset(snapshotDate string, assetIndex int) ([]SnapshotItem, error) {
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
	idx := findSnapshotIndex(snapshots, strings.TrimSpace(snapshotDate))
	if idx < 0 {
		return nil, ErrSnapshotNotFound
	}
	if assetIndex < 0 || assetIndex >= len(snapshots[idx].Assets) {
		return nil, ErrAssetNotFound
	}

	assets := snapshots[idx].Assets
	snapshots[idx].Assets = append(assets[:assetIndex], assets[assetIndex+1:]...)

	if err := s.saveRawSnapshotsLocked(root, snapshots); err != nil {
		return nil, err
	}
	return s.buildSnapshotDTOs(root, snapshots)
}
