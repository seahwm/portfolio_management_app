package store

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"math/big"
	"sort"
	"strings"
)

// DashboardMetrics holds the 8 headline KPI values derived from the latest snapshot.
type DashboardMetrics struct {
	LatestDate                         string  `json:"latestDate"`
	LatestUsdRate                      float64 `json:"latestUsdRate"`
	TotalAssets                        float64 `json:"totalAssets"`
	TotalDebt                          float64 `json:"totalDebt"`
	NetWorth                           float64 `json:"netWorth"`
	StockAssets                        float64 `json:"stockAssets"`
	StockAssetsRatio                   float64 `json:"stockAssetsRatio"`
	StockReturn                        float64 `json:"stockReturn"`
	StockProfitRate                    float64 `json:"stockProfitRate"`
	LiquidityWithoutDebt               float64 `json:"liquidityWithoutDebt"`
	LiquidityWithoutParentsWithoutDebt float64 `json:"liquidityWithoutParentsWithoutDebt"`
	RetirementAsset                    float64 `json:"retirementAsset"`
}

// DashboardTrendPoint holds all 6 trend series metrics for a single snapshot date.
type DashboardTrendPoint struct {
	Date                               string  `json:"date"`
	NetWorth                           float64 `json:"netWorth"`
	StockAssets                        float64 `json:"stockAssets"`
	LiquidityWithoutParentsWithoutDebt float64 `json:"liquidityWithoutParentsWithoutDebt"`
	StockReturnRate                    float64 `json:"stockReturnRate"`
	StockReturn                        float64 `json:"stockReturn"`
	ParentalInvestment                 float64 `json:"parentalInvestment"`
	ParentalInvestmentReturnRate       float64 `json:"parentalInvestmentReturnRate"`
	ParentalInvestmentReturn           float64 `json:"parentalInvestmentReturn"`
}

// AllocationSlice represents one segment of a portfolio allocation pie chart.
type AllocationSlice struct {
	Name  string  `json:"name"`
	Value float64 `json:"value"`
	Share float64 `json:"share"`
}

// DashboardData is the complete payload returned to the Dashboard frontend page.
type DashboardData struct {
	HasData           bool                  `json:"hasData"`
	SnapshotCount     int                   `json:"snapshotCount"`
	Metrics           DashboardMetrics      `json:"metrics"`
	Trends            []DashboardTrendPoint `json:"trends"`
	TotalStockValue   float64               `json:"totalStockValue"`
	MarketAllocation  []AllocationSlice     `json:"marketAllocation"`
	StyleAllocation   []AllocationSlice     `json:"styleAllocation"`
	HoldingAllocation []AllocationSlice     `json:"holdingAllocation"`
}

type rawStockRecord struct {
	Name         string  `json:"name"`
	Symbol       string  `json:"symbol"`
	StockType    string  `json:"stockType"`
	Sector       string  `json:"sector"`
	Units        float64 `json:"units"`
	CurrentPrice float64 `json:"currentPrice"`
	Currency     string  `json:"currency"`
}

type fullSnapshotMetrics struct {
	totalAssets                        *big.Rat
	totalDebt                          *big.Rat
	netWorth                           *big.Rat
	stockAssets                        *big.Rat
	stockCost                          *big.Rat
	stockReturn                        *big.Rat
	stockProfitRate                    float64
	liquidityWithoutDebt               *big.Rat
	liquidityWithoutParentsWithoutDebt *big.Rat
	retirementAsset                    *big.Rat
	parentalInvestment                 *big.Rat
	parentalCost                       *big.Rat
	parentalReturn                     *big.Rat
	parentalProfitRate                 float64
}

func computeFullSnapshotMetrics(snap rawSnapshotRecord, assetTypeMap map[string]AssetType) fullSnapshotMetrics {
	m := fullSnapshotMetrics{
		totalAssets:                        new(big.Rat),
		totalDebt:                          new(big.Rat),
		stockAssets:                        new(big.Rat),
		stockCost:                          new(big.Rat),
		liquidityWithoutDebt:               new(big.Rat),
		liquidityWithoutParentsWithoutDebt: new(big.Rat),
		retirementAsset:                    new(big.Rat),
		parentalInvestment:                 new(big.Rat),
		parentalCost:                       new(big.Rat),
	}

	for _, asset := range snap.Assets {
		if asset.RemarkOnly {
			continue
		}
		at, hasType := assetTypeMap[asset.Type]
		valMyr := convertToMyrRat(asset.Value, asset.Currency, snap.UsdRate)

		if hasType && at.IsDebt {
			m.totalDebt.Add(m.totalDebt, valMyr)
		} else {
			m.totalAssets.Add(m.totalAssets, valMyr)
		}

		if hasType && asset.Type == "股票" {
			m.stockAssets.Add(m.stockAssets, valMyr)
			costMyr := convertToMyrRat(asset.Cost, asset.Currency, snap.UsdRate)
			m.stockCost.Add(m.stockCost, costMyr)
		}

		if hasType && !at.IsRetirement {
			signedVal := valMyr
			if at.IsDebt {
				signedVal = new(big.Rat).Neg(valMyr)
			}
			m.liquidityWithoutDebt.Add(m.liquidityWithoutDebt, signedVal)
			if !at.IsParent {
				m.liquidityWithoutParentsWithoutDebt.Add(m.liquidityWithoutParentsWithoutDebt, signedVal)
			}
		}

		if hasType && !at.IsRetirement && at.IsParent {
			m.parentalInvestment.Add(m.parentalInvestment, valMyr)
			costMyr := convertToMyrRat(asset.Cost, asset.Currency, snap.UsdRate)
			m.parentalCost.Add(m.parentalCost, costMyr)
		}

		if hasType && at.IsRetirement {
			m.retirementAsset.Add(m.retirementAsset, valMyr)
		}
	}

	m.netWorth = new(big.Rat).Sub(m.totalAssets, m.totalDebt)
	m.stockReturn = new(big.Rat).Sub(m.stockAssets, m.stockCost)
	m.parentalReturn = new(big.Rat).Sub(m.parentalInvestment, m.parentalCost)

	if m.stockCost.Sign() > 0 {
		ratio := new(big.Rat).Quo(m.stockReturn, m.stockCost)
		ratio.Mul(ratio, big.NewRat(100, 1))
		m.stockProfitRate = ratToFloat2(ratio)
	}
	if m.parentalCost.Sign() > 0 {
		ratio := new(big.Rat).Quo(m.parentalReturn, m.parentalCost)
		ratio.Mul(ratio, big.NewRat(100, 1))
		m.parentalProfitRate = ratToFloat2(ratio)
	}

	return m
}

func marketLabelForCurrency(currency string) string {
	curr := strings.ToUpper(strings.TrimSpace(currency))
	if curr == "" {
		curr = "MYR"
	}
	switch curr {
	case "USD":
		return "美股 (USD)"
	case "MYR":
		return "马股 (MYR)"
	case "HKD":
		return "港股 (HKD)"
	case "CNY", "RMB":
		return "A股 (CNY)"
	case "SGD":
		return "新股 (SGD)"
	default:
		return fmt.Sprintf("%s (其他)", curr)
	}
}

func buildAllocationSlices(agg map[string]*big.Rat, total *big.Rat) []AllocationSlice {
	if len(agg) == 0 || total.Sign() <= 0 {
		return []AllocationSlice{}
	}

	type kv struct {
		name string
		val  *big.Rat
	}
	entries := make([]kv, 0, len(agg))
	for k, v := range agg {
		if v.Sign() > 0 {
			entries = append(entries, kv{name: k, val: v})
		}
	}

	sort.Slice(entries, func(i, j int) bool {
		cmp := entries[i].val.Cmp(entries[j].val)
		if cmp != 0 {
			return cmp > 0
		}
		return entries[i].name < entries[j].name
	})

	slices := make([]AllocationSlice, 0, len(entries))
	for _, entry := range entries {
		shareRat := new(big.Rat).Quo(entry.val, total)
		shareRat.Mul(shareRat, big.NewRat(100, 1))
		shareF, _ := shareRat.Float64()
		if math.IsNaN(shareF) || math.IsInf(shareF, 0) {
			shareF = 0
		}
		slices = append(slices, AllocationSlice{
			Name:  entry.name,
			Value: ratToFloat2(entry.val),
			Share: math.Round(shareF*10) / 10,
		})
	}
	return slices
}

func addRatMap(m map[string]*big.Rat, key string, val *big.Rat) {
	if existing, ok := m[key]; ok {
		existing.Add(existing, val)
	} else {
		m[key] = new(big.Rat).Set(val)
	}
}

func computeStockAllocations(latest rawSnapshotRecord) (float64, []AllocationSlice, []AllocationSlice, []AllocationSlice) {
	marketMap := make(map[string]*big.Rat)
	styleMap := make(map[string]*big.Rat)
	holdingMap := make(map[string]*big.Rat)
	totalVal := new(big.Rat)

	for _, asset := range latest.Assets {
		if asset.RemarkOnly {
			continue
		}
		content := bytes.TrimSpace(asset.Content)
		if len(content) == 0 || string(content) == "null" {
			continue
		}

		isStockAsset := asset.Type == "股票" || strings.Contains(asset.Type, "股票")
		var stocks []rawStockRecord
		if err := json.Unmarshal(content, &stocks); err != nil {
			continue
		}
		if !isStockAsset && len(stocks) == 0 {
			continue
		}

		for _, st := range stocks {
			if st.Units <= 0 || st.CurrentPrice <= 0 {
				continue
			}
			stockVal := new(big.Rat).Mul(ratFromFloat(st.Units), ratFromFloat(st.CurrentPrice))
			curr := strings.TrimSpace(st.Currency)
			if curr == "" {
				curr = strings.TrimSpace(asset.Currency)
			}
			if curr == "" {
				curr = "MYR"
			}

			converted := stockVal
			if strings.EqualFold(curr, "USD") {
				rate := latest.UsdRate
				if rate <= 0 {
					rate = 1
				}
				converted = new(big.Rat).Mul(stockVal, ratFromFloat(rate))
			}

			if converted.Sign() <= 0 {
				continue
			}

			totalVal.Add(totalVal, converted)

			// 1. Market Allocation
			addRatMap(marketMap, marketLabelForCurrency(curr), converted)

			// 2. Style / StockType Allocation (fallback to legacy "sector")
			styleKey := strings.TrimSpace(st.StockType)
			if styleKey == "" {
				styleKey = strings.TrimSpace(st.Sector)
			}
			if styleKey == "" {
				styleKey = "未分类 (Unclassified)"
			}
			addRatMap(styleMap, styleKey, converted)

			// 3. Individual Holding Allocation
			holdingKey := strings.TrimSpace(st.Name)
			if holdingKey == "" {
				holdingKey = strings.TrimSpace(st.Symbol)
			}
			if holdingKey == "" {
				holdingKey = "未知股票"
			}
			addRatMap(holdingMap, holdingKey, converted)
		}
	}

	return ratToFloat2(totalVal),
		buildAllocationSlices(marketMap, totalVal),
		buildAllocationSlices(styleMap, totalVal),
		buildAllocationSlices(holdingMap, totalVal)
}

// GetDashboardData computes headline KPIs, historical trend series, and latest stock allocations.
func (s *DataStore) GetDashboardData() (DashboardData, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return DashboardData{}, err
	}

	assetTypes, err := s.parseAssetTypes(root)
	if err != nil {
		return DashboardData{}, err
	}
	assetTypeMap := make(map[string]AssetType, len(assetTypes))
	for _, at := range assetTypes {
		assetTypeMap[at.Name] = at
	}

	snapshotsDesc, err := s.parseRawSnapshots(root)
	if err != nil {
		return DashboardData{}, err
	}

	if len(snapshotsDesc) == 0 {
		return DashboardData{
			HasData:           false,
			SnapshotCount:     0,
			Trends:            []DashboardTrendPoint{},
			MarketAllocation:  []AllocationSlice{},
			StyleAllocation:   []AllocationSlice{},
			HoldingAllocation: []AllocationSlice{},
		}, nil
	}

	// Build chronological ascending trend series.
	trends := make([]DashboardTrendPoint, 0, len(snapshotsDesc))
	for i := len(snapshotsDesc) - 1; i >= 0; i-- {
		snap := snapshotsDesc[i]
		m := computeFullSnapshotMetrics(snap, assetTypeMap)
		trends = append(trends, DashboardTrendPoint{
			Date:                               snap.Date,
			NetWorth:                           ratToFloat2(m.netWorth),
			StockAssets:                        ratToFloat2(m.stockAssets),
			LiquidityWithoutParentsWithoutDebt: ratToFloat2(m.liquidityWithoutParentsWithoutDebt),
			StockReturnRate:                    m.stockProfitRate,
			StockReturn:                        ratToFloat2(m.stockReturn),
			ParentalInvestment:                 ratToFloat2(m.parentalInvestment),
			ParentalInvestmentReturnRate:       m.parentalProfitRate,
			ParentalInvestmentReturn:           ratToFloat2(m.parentalReturn),
		})
	}

	// Latest snapshot is index 0 (snapshotsDesc is sorted descending).
	latest := snapshotsDesc[0]
	latestMetrics := computeFullSnapshotMetrics(latest, assetTypeMap)

	var stockAssetsRatio float64
	if latestMetrics.totalAssets.Sign() > 0 {
		r := new(big.Rat).Quo(latestMetrics.stockAssets, latestMetrics.totalAssets)
		r.Mul(r, big.NewRat(100, 1))
		f, _ := r.Float64()
		if !math.IsNaN(f) && !math.IsInf(f, 0) {
			stockAssetsRatio = math.Round(f*10) / 10
		}
	}

	totalStockVal, marketAlloc, styleAlloc, holdingAlloc := computeStockAllocations(latest)

	return DashboardData{
		HasData:       true,
		SnapshotCount: len(snapshotsDesc),
		Metrics: DashboardMetrics{
			LatestDate:                         latest.Date,
			LatestUsdRate:                      latest.UsdRate,
			TotalAssets:                        ratToFloat2(latestMetrics.totalAssets),
			TotalDebt:                          ratToFloat2(latestMetrics.totalDebt),
			NetWorth:                           ratToFloat2(latestMetrics.netWorth),
			StockAssets:                        ratToFloat2(latestMetrics.stockAssets),
			StockAssetsRatio:                   stockAssetsRatio,
			StockReturn:                        ratToFloat2(latestMetrics.stockReturn),
			StockProfitRate:                    latestMetrics.stockProfitRate,
			LiquidityWithoutDebt:               ratToFloat2(latestMetrics.liquidityWithoutDebt),
			LiquidityWithoutParentsWithoutDebt: ratToFloat2(latestMetrics.liquidityWithoutParentsWithoutDebt),
			RetirementAsset:                    ratToFloat2(latestMetrics.retirementAsset),
		},
		Trends:            trends,
		TotalStockValue:   totalStockVal,
		MarketAllocation:  marketAlloc,
		StyleAllocation:   styleAlloc,
		HoldingAllocation: holdingAlloc,
	}, nil
}
