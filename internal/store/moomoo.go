package store

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const (
	defaultMoomooBaseURL = "http://127.0.0.1:22222"
	moomooCurrencyMYR    = 8
)

var moomooHTTPClient = &http.Client{
	Timeout: 15 * time.Second,
}

func roundToDigits(v float64, digits int) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return 0
	}
	scale := math.Pow(10, float64(digits))
	return math.Round(v*scale) / scale
}

func mapMoomooCurrency(code int) string {
	switch code {
	case 1:
		return "HKD"
	case 2:
		return "USD"
	case 3:
		return "CNH"
	case 4:
		return "JPY"
	case 5:
		return "SGD"
	case 6:
		return "AUD"
	case 7:
		return "CAD"
	case 8:
		return "MYR"
	case 9:
		return "NZD"
	default:
		return "MYR"
	}
}

func mapString(m map[string]any, fallback string, keys ...string) string {
	for _, k := range keys {
		raw, ok := m[k]
		if !ok || raw == nil {
			continue
		}
		var s string
		switch v := raw.(type) {
		case string:
			s = strings.TrimSpace(v)
		case json.Number:
			s = strings.TrimSpace(v.String())
		default:
			s = strings.TrimSpace(fmt.Sprintf("%v", v))
		}
		if s != "" {
			return s
		}
	}
	return fallback
}

func mapInt(m map[string]any, key string, fallback int) int {
	raw, ok := m[key]
	if !ok || raw == nil {
		return fallback
	}
	switch v := raw.(type) {
	case json.Number:
		if i, err := v.Int64(); err == nil {
			return int(i)
		}
		if f, err := v.Float64(); err == nil {
			return int(f)
		}
	case float64:
		return int(v)
	case int:
		return v
	case string:
		if i, err := strconv.Atoi(strings.TrimSpace(v)); err == nil {
			return i
		}
	}
	return fallback
}

func mapInt64(m map[string]any, key string, fallback int64) int64 {
	raw, ok := m[key]
	if !ok || raw == nil {
		return fallback
	}
	switch v := raw.(type) {
	case json.Number:
		if i, err := v.Int64(); err == nil {
			return i
		}
		if f, err := v.Float64(); err == nil {
			return int64(f)
		}
	case float64:
		return int64(v)
	case int64:
		return v
	case string:
		if i, err := strconv.ParseInt(strings.TrimSpace(v), 10, 64); err == nil {
			return i
		}
	}
	return fallback
}

func mapFloat(m map[string]any, keys ...string) float64 {
	for _, k := range keys {
		raw, ok := m[k]
		if !ok || raw == nil {
			continue
		}
		switch v := raw.(type) {
		case json.Number:
			if f, err := v.Float64(); err == nil && !math.IsNaN(f) && !math.IsInf(f, 0) {
				return f
			}
		case float64:
			if !math.IsNaN(v) && !math.IsInf(v, 0) {
				return v
			}
		case string:
			if f, err := strconv.ParseFloat(strings.TrimSpace(v), 64); err == nil && !math.IsNaN(f) && !math.IsInf(f, 0) {
				return f
			}
		}
	}
	return 0
}

func postMoomooJSON(baseURL, endpoint string, body any) (map[string]any, error) {
	payload, err := json.Marshal(body)
	if err != nil {
		return nil, fmt.Errorf("编码 Moomoo 请求失败: %w", err)
	}

	req, err := http.NewRequest(http.MethodPost, strings.TrimRight(baseURL, "/")+endpoint, bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := moomooHTTPClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取 Moomoo 响应失败: %w", err)
	}

	var root map[string]any
	dec := json.NewDecoder(bytes.NewReader(respBytes))
	dec.UseNumber()
	if err := dec.Decode(&root); err != nil || root == nil {
		return nil, fmt.Errorf("Moomoo API (%s) 返回了无效响应", endpoint)
	}

	retType := mapInt(root, "ret_type", -1)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 || retType != 0 {
		retMsg := mapString(root, fmt.Sprintf("HTTP %d", resp.StatusCode), "ret_msg")
		return nil, fmt.Errorf("Moomoo API (%s) 错误: %s", endpoint, retMsg)
	}
	return root, nil
}

func fetchMoomooAssetFromURL(baseURL string, stockMappings []StockMapping, stockAssetTypeName string) (rawAssetRecord, error) {
	// 1. Fetch trade accounts
	accResp, err := postMoomooJSON(baseURL, "/api/trade/accounts", map[string]any{
		"trd_category":             1,
		"need_general_sec_account": true,
	})
	if err != nil {
		return rawAssetRecord{}, err
	}

	s2c, _ := accResp["s2c"].(map[string]any)
	rawAccList, _ := s2c["acc_list"].([]any)
	if len(rawAccList) == 0 {
		return rawAssetRecord{}, fmt.Errorf("未找到可用的 Moomoo 交易账户")
	}

	var targetAcc map[string]any
	for _, entry := range rawAccList {
		if m, ok := entry.(map[string]any); ok && mapInt(m, "trd_env", 0) == 1 && mapInt(m, "acc_type", 0) == 2 {
			targetAcc = m
			break
		}
	}
	if targetAcc == nil {
		for _, entry := range rawAccList {
			if m, ok := entry.(map[string]any); ok && mapInt(m, "trd_env", 0) == 1 {
				targetAcc = m
				break
			}
		}
	}
	if targetAcc == nil {
		targetAcc, _ = rawAccList[0].(map[string]any)
	}
	if targetAcc == nil {
		return rawAssetRecord{}, fmt.Errorf("无法解析 Moomoo 交易账户信息")
	}

	accID := mapInt64(targetAcc, "acc_id", 0)
	trdEnv := mapInt(targetAcc, "trd_env", 1)
	trdMarket := 111
	if markets, ok := targetAcc["trd_market_auth_list"].([]any); ok && len(markets) > 0 {
		hasMy := false
		firstMarket := 0
		for idx, rawM := range markets {
			var mv int
			switch v := rawM.(type) {
			case json.Number:
				i, _ := v.Int64()
				mv = int(i)
			case float64:
				mv = int(v)
			case string:
				mv, _ = strconv.Atoi(strings.TrimSpace(v))
			}
			if idx == 0 {
				firstMarket = mv
			}
			if mv == 111 {
				hasMy = true
			}
		}
		if !hasMy && firstMarket != 0 {
			trdMarket = firstMarket
		}
	}

	header := map[string]any{
		"trd_env":    trdEnv,
		"acc_id":     accID,
		"trd_market": trdMarket,
	}

	// 2. Fetch account funds (MYR, currency = 8)
	fundsResp, err := postMoomooJSON(baseURL, "/api/trade/funds", map[string]any{
		"header":        header,
		"refresh_cache": true,
		"currency":      moomooCurrencyMYR,
	})
	if err != nil {
		return rawAssetRecord{}, err
	}

	var totalAssets float64
	if fs2c, ok := fundsResp["s2c"].(map[string]any); ok {
		if funds, ok := fs2c["funds"].(map[string]any); ok {
			totalAssets = roundToDigits(mapFloat(funds, "total_assets"), 2)
		}
	}

	// 3. Fetch stock positions
	posResp, err := postMoomooJSON(baseURL, "/api/positions", map[string]any{
		"header":        header,
		"refresh_cache": true,
	})
	if err != nil {
		return rawAssetRecord{}, err
	}

	mappingBySymbol := make(map[string]StockMapping, len(stockMappings))
	for _, m := range stockMappings {
		key := strings.ToLower(strings.TrimSpace(m.Symbol))
		if key != "" {
			if _, exists := mappingBySymbol[key]; !exists {
				mappingBySymbol[key] = m
			}
		}
	}

	stocks := make([]StockItem, 0)
	if ps2c, ok := posResp["s2c"].(map[string]any); ok {
		if posList, ok := ps2c["position_list"].([]any); ok {
			for _, rawPos := range posList {
				pos, ok := rawPos.(map[string]any)
				if !ok {
					continue
				}
				symbol := mapString(pos, "", "code", "symbol")
				rawName := mapString(pos, "", "name", "stock_name")
				units := mapFloat(pos, "qty", "units")
				if units <= 0 {
					continue
				}

				avgPrice := roundToDigits(mapFloat(pos, "average_cost_price", "cost_price", "avg_price"), 4)
				currentPrice := roundToDigits(mapFloat(pos, "price", "current_price"), 4)
				realized := roundToDigits(mapFloat(pos, "realized_pl", "pl_val"), 2)
				currency := mapMoomooCurrency(mapInt(pos, "currency", moomooCurrencyMYR))

				displayName := rawName
				if displayName == "" {
					displayName = symbol
				}
				stockType := ""
				if symbol != "" {
					if mapping, found := mappingBySymbol[strings.ToLower(symbol)]; found {
						if strings.TrimSpace(mapping.Alias) != "" {
							displayName = strings.TrimSpace(mapping.Alias)
						}
						stockType = strings.TrimSpace(mapping.StockType)
					}
				}

				stocks = append(stocks, StockItem{
					Symbol:            symbol,
					Name:              displayName,
					StockType:         stockType,
					Units:             units,
					AvgPrice:          avgPrice,
					CurrentPrice:      currentPrice,
					DividendYield:     0,
					AccumulatedProfit: realized,
					Currency:          currency,
					Remark:            "",
				})
			}
		}
	}

	rawContent, err := encodeStocksToRawContent(stocks)
	if err != nil {
		return rawAssetRecord{}, err
	}

	return rawAssetRecord{
		Name:     "Moomoo 股票",
		Value:    totalAssets,
		Cost:     0,
		Currency: "MYR",
		Type:     stockAssetTypeName,
		Remark:   "",
		Content:  rawContent,
	}, nil
}

// ImportMoomooAsset fetches account funds and stock positions from the local Moomoo OpenD HTTP bridge
// and appends them as a new asset in the target snapshot.
func (s *DataStore) ImportMoomooAsset(snapshotDate string) ([]SnapshotItem, error) {
	return s.importMoomooAssetWithBaseURL(snapshotDate, defaultMoomooBaseURL)
}

func (s *DataStore) importMoomooAssetWithBaseURL(snapshotDate, baseURL string) ([]SnapshotItem, error) {
	// Read mappings & asset types before making network calls (do not hold mutex across HTTP).
	s.mu.Lock()
	root, err := s.readRootLocked()
	if err != nil {
		s.mu.Unlock()
		return nil, err
	}
	mappings, err := s.parseStockMappings(root)
	if err != nil {
		s.mu.Unlock()
		return nil, err
	}
	assetTypes, err := s.parseAssetTypes(root)
	if err != nil {
		s.mu.Unlock()
		return nil, err
	}
	s.mu.Unlock()

	stockTypeName := "股票"
	foundStockType := false
	for _, at := range assetTypes {
		if strings.EqualFold(at.Name, "股票") {
			stockTypeName = at.Name
			foundStockType = true
			break
		}
	}
	if !foundStockType {
		stockTypeName = ""
	}

	moomooAsset, err := fetchMoomooAssetFromURL(baseURL, mappings, stockTypeName)
	if err != nil {
		return nil, fmt.Errorf("无法从 %s 导入数据：%w", baseURL, err)
	}

	// Acquire lock to persist atomically into the target snapshot.
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err = s.readRootLocked()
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

	snapshots[snapIdx].Assets = append(snapshots[snapIdx].Assets, moomooAsset)
	if err := s.saveRawSnapshotsLocked(root, snapshots); err != nil {
		return nil, err
	}
	return s.buildSnapshotDTOs(root, snapshots)
}
