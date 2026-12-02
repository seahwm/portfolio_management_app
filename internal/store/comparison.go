package store

import (
	"fmt"
	"math"
	"math/big"
	"sort"
	"strconv"
	"strings"
	"time"
)

// MetricComparison represents one KPI card comparing base vs target snapshot.
type MetricComparison struct {
	Base         float64 `json:"base"`
	Target       float64 `json:"target"`
	Delta        float64 `json:"delta"`
	Ratio        float64 `json:"ratio"`
	IsPercentage bool    `json:"isPercentage"`
	IsDebt       bool    `json:"isDebt"`
}

// StockAttribution holds the stock return vs capital contribution breakdown.
type StockAttribution struct {
	BaseValue   float64 `json:"baseValue"`
	TargetValue float64 `json:"targetValue"`
	ValueDelta  float64 `json:"valueDelta"`
	BaseCost    float64 `json:"baseCost"`
	TargetCost  float64 `json:"targetCost"`
	CostDelta   float64 `json:"costDelta"`
	BaseProfit  float64 `json:"baseProfit"`
	TargetProfit float64 `json:"targetProfit"`
	ProfitDelta float64 `json:"profitDelta"`
	BaseRate    float64 `json:"baseRate"`
	TargetRate  float64 `json:"targetRate"`
	RateDelta   float64 `json:"rateDelta"`
	Summary     string  `json:"summary"`
	Tone        string  `json:"tone"` // "positive" | "warning" | "neutral"
}

// ComparisonChartBar represents one grouped bar pair in the side-by-side chart.
type ComparisonChartBar struct {
	Label  string  `json:"label"`
	Base   float64 `json:"base"`
	Target float64 `json:"target"`
}

// StockDeltaItem represents one row in the stock-by-stock holdings diff table.
type StockDeltaItem struct {
	DisplayName        string  `json:"displayName"`
	Symbol             string  `json:"symbol"`
	Currency           string  `json:"currency"`
	BaseUnits          float64 `json:"baseUnits"`
	TargetUnits        float64 `json:"targetUnits"`
	UnitsDelta         float64 `json:"unitsDelta"`
	UnitsStatus        string  `json:"unitsStatus"`
	UnitsTone          string  `json:"unitsTone"` // "positive" | "negative" | "neutral"
	HasBase            bool    `json:"hasBase"`
	HasTarget          bool    `json:"hasTarget"`
	BaseAvgPrice       float64 `json:"baseAvgPrice"`
	TargetAvgPrice     float64 `json:"targetAvgPrice"`
	AvgPriceDelta      float64 `json:"avgPriceDelta"`
	BaseCurrentPrice   float64 `json:"baseCurrentPrice"`
	TargetCurrentPrice float64 `json:"targetCurrentPrice"`
	PriceDelta         float64 `json:"priceDelta"`
	PriceRate          float64 `json:"priceRate"`
	BaseMarketValue    float64 `json:"baseMarketValue"`
	TargetMarketValue  float64 `json:"targetMarketValue"`
	MarketValueDelta   float64 `json:"marketValueDelta"`
	TargetProfit       float64 `json:"targetProfit"`
	TargetProfitRate   float64 `json:"targetProfitRate"`
}

// CategoryDeltaItem represents one row in the asset category breakdown table.
type CategoryDeltaItem struct {
	CategoryName string  `json:"categoryName"`
	BaseValue    float64 `json:"baseValue"`
	TargetValue  float64 `json:"targetValue"`
	DeltaValue   float64 `json:"deltaValue"`
	DeltaRatio   float64 `json:"deltaRatio"`
	IsNew        bool    `json:"isNew"`
}

// SnapshotComparisonResult is the full payload for the SnapshotComparison page.
type SnapshotComparisonResult struct {
	BaseDate                           string               `json:"baseDate"`
	TargetDate                         string               `json:"targetDate"`
	BaseUsdRate                        float64              `json:"baseUsdRate"`
	TargetUsdRate                      float64              `json:"targetUsdRate"`
	DaysSpan                           int                  `json:"daysSpan"`
	NetWorth                           MetricComparison     `json:"netWorth"`
	TotalAssets                        MetricComparison     `json:"totalAssets"`
	TotalDebt                          MetricComparison     `json:"totalDebt"`
	StockProfitRate                    MetricComparison     `json:"stockProfitRate"`
	StockAssets                        MetricComparison     `json:"stockAssets"`
	StockReturns                       MetricComparison     `json:"stockReturns"`
	LiquidityWithoutDebt               MetricComparison     `json:"liquidityWithoutDebt"`
	LiquidityWithoutParentsWithoutDebt MetricComparison     `json:"liquidityWithoutParentsWithoutDebt"`
	Retirement                         MetricComparison     `json:"retirement"`
	ParentalAssets                     MetricComparison     `json:"parentalAssets"`
	ParentalReturns                    MetricComparison     `json:"parentalReturns"`
	ParentalRate                       MetricComparison     `json:"parentalRate"`
	Attribution                        StockAttribution     `json:"attribution"`
	ChartBars                          []ComparisonChartBar `json:"chartBars"`
	StockDeltas                        []StockDeltaItem     `json:"stockDeltas"`
	CategoryDeltas                     []CategoryDeltaItem  `json:"categoryDeltas"`
}

func buildMoneyComparison(baseRat, targetRat *big.Rat, isDebt bool) MetricComparison {
	deltaRat := new(big.Rat).Sub(targetRat, baseRat)
	var ratio float64
	if baseRat.Sign() != 0 {
		absBase := new(big.Rat).Abs(baseRat)
		r := new(big.Rat).Quo(deltaRat, absBase)
		r.Mul(r, big.NewRat(100, 1))
		f, _ := r.Float64()
		if !math.IsNaN(f) && !math.IsInf(f, 0) {
			ratio = math.Round(f*10) / 10
		}
	}
	return MetricComparison{
		Base:         ratToFloat2(baseRat),
		Target:       ratToFloat2(targetRat),
		Delta:        ratToFloat2(deltaRat),
		Ratio:        ratio,
		IsPercentage: false,
		IsDebt:       isDebt,
	}
}

func buildRateComparison(baseRate, targetRate float64) MetricComparison {
	delta := math.Round((targetRate-baseRate)*100) / 100
	return MetricComparison{
		Base:         baseRate,
		Target:       targetRate,
		Delta:        delta,
		Ratio:        delta,
		IsPercentage: true,
		IsDebt:       false,
	}
}

func formatSignedRM(v float64) string {
	sign := "+RM "
	if v < 0 {
		sign = "-RM "
	}
	return sign + formatMoneyCommas(math.Abs(v))
}

func formatMoneyCommas(v float64) string {
	s := fmt.Sprintf("%.2f", v)
	parts := strings.Split(s, ".")
	intPart := parts[0]
	n := len(intPart)
	if n <= 3 {
		return s
	}
	var b strings.Builder
	rem := n % 3
	if rem > 0 {
		b.WriteString(intPart[:rem])
		if n > rem {
			b.WriteByte(',')
		}
	}
	for i := rem; i < n; i += 3 {
		if i > rem {
			b.WriteByte(',')
		}
		b.WriteString(intPart[i : i+3])
	}
	b.WriteByte('.')
	b.WriteString(parts[1])
	return b.String()
}

func formatUnitsCompact(u float64) string {
	s := strconv.FormatFloat(roundToDigits(u, 6), 'f', -1, 64)
	return s
}

func collectAllStocksMap(snap rawSnapshotRecord) map[string]StockItem {
	result := make(map[string]StockItem)
	for _, asset := range snap.Assets {
		if asset.RemarkOnly {
			continue
		}
		stocks := parseStockItemsFromContent(asset.Content, asset.Currency)
		for _, st := range stocks {
			key := strings.TrimSpace(st.Symbol)
			if key == "" {
				key = strings.TrimSpace(st.Name)
			}
			if key == "" {
				continue
			}
			if _, exists := result[key]; !exists {
				result[key] = st
			}
		}
	}
	return result
}

func aggregateCategories(snap rawSnapshotRecord, assetTypeMap map[string]AssetType) map[string]*big.Rat {
	agg := make(map[string]*big.Rat)
	for _, asset := range snap.Assets {
		if asset.RemarkOnly {
			continue
		}
		name := strings.TrimSpace(asset.Type)
		if name == "" {
			name = strings.TrimSpace(asset.Name)
		}
		if name == "" {
			name = "其他未分类"
		}
		val := convertToMyrRat(asset.Value, asset.Currency, snap.UsdRate)
		if at, ok := assetTypeMap[asset.Type]; ok && at.IsDebt {
			val = new(big.Rat).Neg(val)
		}
		addRatMap(agg, name, val)
	}
	return agg
}

// CompareSnapshots computes a full period-over-period comparison between baseDate and targetDate.
func (s *DataStore) CompareSnapshots(baseDate, targetDate string) (SnapshotComparisonResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return SnapshotComparisonResult{}, err
	}
	assetTypes, err := s.parseAssetTypes(root)
	if err != nil {
		return SnapshotComparisonResult{}, err
	}
	assetTypeMap := make(map[string]AssetType, len(assetTypes))
	for _, at := range assetTypes {
		assetTypeMap[at.Name] = at
	}

	snapshots, err := s.parseRawSnapshots(root)
	if err != nil {
		return SnapshotComparisonResult{}, err
	}

	baseIdx := findSnapshotIndex(snapshots, strings.TrimSpace(baseDate))
	if baseIdx < 0 {
		return SnapshotComparisonResult{}, ErrSnapshotNotFound
	}
	targetIdx := findSnapshotIndex(snapshots, strings.TrimSpace(targetDate))
	if targetIdx < 0 {
		return SnapshotComparisonResult{}, ErrSnapshotNotFound
	}

	baseSnap := snapshots[baseIdx]
	targetSnap := snapshots[targetIdx]

	var daysSpan int
	bt, errB := time.Parse("2006-01-02", baseSnap.Date)
	tt, errT := time.Parse("2006-01-02", targetSnap.Date)
	if errB == nil && errT == nil {
		diff := tt.Sub(bt).Hours() / 24
		daysSpan = int(math.Abs(math.Round(diff)))
	}

	bm := computeFullSnapshotMetrics(baseSnap, assetTypeMap)
	tm := computeFullSnapshotMetrics(targetSnap, assetTypeMap)

	// Stock attribution
	valueDeltaRat := new(big.Rat).Sub(tm.stockAssets, bm.stockAssets)
	costDeltaRat := new(big.Rat).Sub(tm.stockCost, bm.stockCost)
	profitDeltaRat := new(big.Rat).Sub(tm.stockReturn, bm.stockReturn)

	valDelta := ratToFloat2(valueDeltaRat)
	costDelta := ratToFloat2(costDeltaRat)
	profitDelta := ratToFloat2(profitDeltaRat)
	rateDelta := math.Round((tm.stockProfitRate-bm.stockProfitRate)*100) / 100

	costStr := formatSignedRM(costDelta)
	profitStr := formatSignedRM(profitDelta)

	var summary string
	tone := "neutral"
	if costDelta > 0 && profitDelta >= 0 {
		tone = "positive"
		summary = fmt.Sprintf(
			"股票市值增加 RM %s。其中本金追加贡献了 %s，市场投资真正带来净盈利 %s。整体股票收益率提升至 %.2f%%（变动 %+.2f%%）。",
			formatMoneyCommas(valDelta), costStr, profitStr, tm.stockProfitRate, rateDelta,
		)
	} else if costDelta > 0 && profitDelta < 0 {
		tone = "warning"
		summary = fmt.Sprintf(
			"股票总值虽有变动，但本期新存入本金 %s，而真实投资收益回撤了 %s。股票综合收益率从 %.2f%% 回落至 %.2f%%（净缩窄 %.2f%%）。",
			costStr, profitStr, bm.stockProfitRate, tm.stockProfitRate, rateDelta,
		)
	} else if costDelta == 0 {
		if profitDelta > 0 {
			tone = "positive"
		} else if profitDelta < 0 {
			tone = "warning"
		}
		summary = fmt.Sprintf(
			"期间无本金追加（本金不变）。股票市值的变动完全由市场涨跌收益驱动，真实净收益变动为 %s，收益率变动 %+.2f%%。",
			profitStr, rateDelta,
		)
	} else {
		if profitDelta > 0 {
			tone = "positive"
		} else if profitDelta < 0 {
			tone = "warning"
		}
		summary = fmt.Sprintf(
			"股票本金减少（或减仓回笼资金）%s，投资纯收益变动 %s，期末股票收益率为 %.2f%%。",
			costStr, profitStr, tm.stockProfitRate,
		)
	}

	attribution := StockAttribution{
		BaseValue:    ratToFloat2(bm.stockAssets),
		TargetValue:  ratToFloat2(tm.stockAssets),
		ValueDelta:   valDelta,
		BaseCost:     ratToFloat2(bm.stockCost),
		TargetCost:   ratToFloat2(tm.stockCost),
		CostDelta:    costDelta,
		BaseProfit:   ratToFloat2(bm.stockReturn),
		TargetProfit: ratToFloat2(tm.stockReturn),
		ProfitDelta:  profitDelta,
		BaseRate:     bm.stockProfitRate,
		TargetRate:   tm.stockProfitRate,
		RateDelta:    rateDelta,
		Summary:      summary,
		Tone:         tone,
	}

	// Side-by-side chart bars
	chartBars := []ComparisonChartBar{
		{Label: "净资产", Base: ratToFloat2(bm.netWorth), Target: ratToFloat2(tm.netWorth)},
		{Label: "总资产", Base: ratToFloat2(bm.totalAssets), Target: ratToFloat2(tm.totalAssets)},
		{Label: "股票资产", Base: ratToFloat2(bm.stockAssets), Target: ratToFloat2(tm.stockAssets)},
		{Label: "股票收益", Base: ratToFloat2(bm.stockReturn), Target: ratToFloat2(tm.stockReturn)},
		{Label: "流动(净现金)", Base: ratToFloat2(bm.liquidityWithoutParentsWithoutDebt), Target: ratToFloat2(tm.liquidityWithoutParentsWithoutDebt)},
		{Label: "退休金", Base: ratToFloat2(bm.retirementAsset), Target: ratToFloat2(tm.retirementAsset)},
		{Label: "总债务", Base: ratToFloat2(bm.totalDebt), Target: ratToFloat2(tm.totalDebt)},
	}

	// Stock-by-stock diff
	baseStocks := collectAllStocksMap(baseSnap)
	targetStocks := collectAllStocksMap(targetSnap)
	keySet := make(map[string]struct{}, len(baseStocks)+len(targetStocks))
	for k := range baseStocks {
		keySet[k] = struct{}{}
	}
	for k := range targetStocks {
		keySet[k] = struct{}{}
	}
	sortedKeys := make([]string, 0, len(keySet))
	for k := range keySet {
		sortedKeys = append(sortedKeys, k)
	}
	sort.Strings(sortedKeys)

	stockDeltas := make([]StockDeltaItem, 0, len(sortedKeys))
	for _, key := range sortedKeys {
		bStock, hasBase := baseStocks[key]
		tStock, hasTarget := targetStocks[key]
		active := tStock
		if !hasTarget {
			active = bStock
		}

		displayName := active.Name
		if displayName == "" {
			displayName = active.Symbol
		}

		bUnits := 0.0
		if hasBase {
			bUnits = bStock.Units
		}
		tUnits := 0.0
		if hasTarget {
			tUnits = tStock.Units
		}
		unitsDelta := roundToDigits(tUnits-bUnits, 6)

		unitsStatus := "仓位不变"
		unitsTone := "neutral"
		if !hasBase && hasTarget {
			unitsStatus = fmt.Sprintf("新买入 +%s", formatUnitsCompact(tUnits))
			unitsTone = "positive"
		} else if hasBase && !hasTarget {
			unitsStatus = fmt.Sprintf("已清仓 (-%s)", formatUnitsCompact(bUnits))
			unitsTone = "negative"
		} else if unitsDelta > 0 {
			unitsStatus = fmt.Sprintf("加仓 +%s", formatUnitsCompact(unitsDelta))
			unitsTone = "positive"
		} else if unitsDelta < 0 {
			unitsStatus = fmt.Sprintf("减仓 %s", formatUnitsCompact(unitsDelta))
			unitsTone = "negative"
		}

		bAvg := 0.0
		if hasBase {
			bAvg = bStock.AvgPrice
		}
		tAvg := 0.0
		if hasTarget {
			tAvg = tStock.AvgPrice
		}
		avgDelta := roundToDigits(tAvg-bAvg, 4)

		bPrice := 0.0
		if hasBase {
			bPrice = bStock.CurrentPrice
		}
		tPrice := 0.0
		if hasTarget {
			tPrice = tStock.CurrentPrice
		}
		priceDelta := roundToDigits(tPrice-bPrice, 4)
		priceRate := 0.0
		if bPrice > 0 {
			priceRate = math.Round((priceDelta/bPrice)*1000) / 10
		}

		bValMyrRat := new(big.Rat)
		if hasBase {
			rawVal := new(big.Rat).Mul(ratFromFloat(bStock.Units), ratFromFloat(bStock.CurrentPrice))
			rawValF, _ := rawVal.Float64()
			bValMyrRat = convertToMyrRat(rawValF, bStock.Currency, baseSnap.UsdRate)
		}
		tValMyrRat := new(big.Rat)
		tProfitMyrRat := new(big.Rat)
		tProfitRate := 0.0
		if hasTarget {
			tValOrig := new(big.Rat).Mul(ratFromFloat(tStock.Units), ratFromFloat(tStock.CurrentPrice))
			tCostOrig := new(big.Rat).Mul(ratFromFloat(tStock.Units), ratFromFloat(tStock.AvgPrice))
			tProfitOrig := new(big.Rat).Sub(tValOrig, tCostOrig)
			tValF, _ := tValOrig.Float64()
			tProfitF, _ := tProfitOrig.Float64()
			tValMyrRat = convertToMyrRat(tValF, tStock.Currency, targetSnap.UsdRate)
			tProfitMyrRat = convertToMyrRat(tProfitF, tStock.Currency, targetSnap.UsdRate)
			if tCostOrig.Sign() > 0 {
				pr := new(big.Rat).Quo(tProfitOrig, tCostOrig)
				pr.Mul(pr, big.NewRat(100, 1))
				pf, _ := pr.Float64()
				if !math.IsNaN(pf) && !math.IsInf(pf, 0) {
					tProfitRate = math.Round(pf*10) / 10
				}
			}
		}

		valDeltaMyrRat := new(big.Rat).Sub(tValMyrRat, bValMyrRat)

		stockDeltas = append(stockDeltas, StockDeltaItem{
			DisplayName:        displayName,
			Symbol:             active.Symbol,
			Currency:           active.Currency,
			BaseUnits:          bUnits,
			TargetUnits:        tUnits,
			UnitsDelta:         unitsDelta,
			UnitsStatus:        unitsStatus,
			UnitsTone:          unitsTone,
			HasBase:            hasBase,
			HasTarget:          hasTarget,
			BaseAvgPrice:       bAvg,
			TargetAvgPrice:     tAvg,
			AvgPriceDelta:      avgDelta,
			BaseCurrentPrice:   bPrice,
			TargetCurrentPrice: tPrice,
			PriceDelta:         priceDelta,
			PriceRate:          priceRate,
			BaseMarketValue:    ratToFloat2(bValMyrRat),
			TargetMarketValue:  ratToFloat2(tValMyrRat),
			MarketValueDelta:   ratToFloat2(valDeltaMyrRat),
			TargetProfit:       ratToFloat2(tProfitMyrRat),
			TargetProfitRate:   tProfitRate,
		})
	}

	// Category breakdown
	baseCats := aggregateCategories(baseSnap, assetTypeMap)
	targetCats := aggregateCategories(targetSnap, assetTypeMap)
	catSet := make(map[string]struct{}, len(baseCats)+len(targetCats))
	for k := range baseCats {
		catSet[k] = struct{}{}
	}
	for k := range targetCats {
		catSet[k] = struct{}{}
	}
	sortedCats := make([]string, 0, len(catSet))
	for k := range catSet {
		sortedCats = append(sortedCats, k)
	}
	sort.Strings(sortedCats)

	categoryDeltas := make([]CategoryDeltaItem, 0, len(sortedCats))
	for _, cat := range sortedCats {
		bRat := baseCats[cat]
		if bRat == nil {
			bRat = new(big.Rat)
		}
		tRat := targetCats[cat]
		if tRat == nil {
			tRat = new(big.Rat)
		}
		dRat := new(big.Rat).Sub(tRat, bRat)

		var ratio float64
		isNew := false
		if bRat.Sign() != 0 {
			absB := new(big.Rat).Abs(bRat)
			r := new(big.Rat).Quo(dRat, absB)
			r.Mul(r, big.NewRat(100, 1))
			f, _ := r.Float64()
			if !math.IsNaN(f) && !math.IsInf(f, 0) {
				ratio = math.Round(f*10) / 10
			}
		} else if tRat.Sign() > 0 {
			isNew = true
		}

		categoryDeltas = append(categoryDeltas, CategoryDeltaItem{
			CategoryName: cat,
			BaseValue:    ratToFloat2(bRat),
			TargetValue:  ratToFloat2(tRat),
			DeltaValue:   ratToFloat2(dRat),
			DeltaRatio:   ratio,
			IsNew:        isNew,
		})
	}

	return SnapshotComparisonResult{
		BaseDate:                           baseSnap.Date,
		TargetDate:                         targetSnap.Date,
		BaseUsdRate:                        baseSnap.UsdRate,
		TargetUsdRate:                      targetSnap.UsdRate,
		DaysSpan:                           daysSpan,
		NetWorth:                           buildMoneyComparison(bm.netWorth, tm.netWorth, false),
		TotalAssets:                        buildMoneyComparison(bm.totalAssets, tm.totalAssets, false),
		TotalDebt:                          buildMoneyComparison(bm.totalDebt, tm.totalDebt, true),
		StockProfitRate:                    buildRateComparison(bm.stockProfitRate, tm.stockProfitRate),
		StockAssets:                        buildMoneyComparison(bm.stockAssets, tm.stockAssets, false),
		StockReturns:                       buildMoneyComparison(bm.stockReturn, tm.stockReturn, false),
		LiquidityWithoutDebt:               buildMoneyComparison(bm.liquidityWithoutDebt, tm.liquidityWithoutDebt, false),
		LiquidityWithoutParentsWithoutDebt: buildMoneyComparison(bm.liquidityWithoutParentsWithoutDebt, tm.liquidityWithoutParentsWithoutDebt, false),
		Retirement:                         buildMoneyComparison(bm.retirementAsset, tm.retirementAsset, false),
		ParentalAssets:                     buildMoneyComparison(bm.parentalInvestment, tm.parentalInvestment, false),
		ParentalReturns:                    buildMoneyComparison(bm.parentalReturn, tm.parentalReturn, false),
		ParentalRate:                       buildRateComparison(bm.parentalProfitRate, tm.parentalProfitRate),
		Attribution:                        attribution,
		ChartBars:                          chartBars,
		StockDeltas:                        stockDeltas,
		CategoryDeltas:                     categoryDeltas,
	}, nil
}
