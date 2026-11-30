using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using winui_portfolio.Models;

namespace winui_portfolio.Services
{
    public static class MoomooService
    {
        private static readonly HttpClient _httpClient = new HttpClient
        {
            Timeout = TimeSpan.FromSeconds(15)
        };

        private const string BaseUrl = "http://127.0.0.1:22222";
        private const int CurrencyMyr = 8;

        public static async Task<Asset> FetchMoomooAssetAsync()
        {
            // 1. 获取真实交易账户
            var accResp = await PostJsonAsync("/api/trade/accounts", new JsonObject
            {
                ["trd_category"] = 1,
                ["need_general_sec_account"] = true
            });

            JsonArray? accList = accResp["s2c"]?["acc_list"] as JsonArray;
            if (accList == null || accList.Count == 0)
            {
                throw new InvalidOperationException("未找到可用的 Moomoo 交易账户。");
            }

            JsonNode? targetAcc = accList
                .FirstOrDefault(a => GetInt(a, "trd_env") == 1 && GetInt(a, "acc_type") == 2)
                ?? accList.FirstOrDefault(a => GetInt(a, "trd_env") == 1)
                ?? accList[0];

            if (targetAcc == null)
            {
                throw new InvalidOperationException("无法解析 Moomoo 交易账户信息。");
            }

            long accId = GetLong(targetAcc, "acc_id");
            int trdEnv = GetInt(targetAcc, "trd_env", 1);
            int trdMarket = 111;
            if (targetAcc["trd_market_auth_list"] is JsonArray markets && markets.Count > 0)
            {
                bool hasMy = markets.Any(m => m != null && int.TryParse(m.ToString(), out int v) && v == 111);
                if (!hasMy && int.TryParse(markets[0]?.ToString(), out int firstMarket))
                {
                    trdMarket = firstMarket;
                }
            }

            JsonObject header = new JsonObject
            {
                ["trd_env"] = trdEnv,
                ["acc_id"] = accId,
                ["trd_market"] = trdMarket
            };

            // 2. 获取账户资金 (MYR, currency = 8)
            var fundsResp = await PostJsonAsync("/api/trade/funds", new JsonObject
            {
                ["header"] = header.DeepClone(),
                ["refresh_cache"] = true,
                ["currency"] = CurrencyMyr
            });

            JsonNode? funds = fundsResp["s2c"]?["funds"];
            decimal totalAssets = funds != null ? Math.Round(GetDecimal(funds, "total_assets"), 2) : 0m;

            // 3. 获取账户持仓列表
            var posResp = await PostJsonAsync("/api/positions", new JsonObject
            {
                ["header"] = header.DeepClone(),
                ["refresh_cache"] = true
            });

            var stockAssetType = ApplicationDataService.AssetTypes
                .FirstOrDefault(t => string.Equals(t.Name, "股票", StringComparison.OrdinalIgnoreCase));

            var asset = new Asset
            {
                Name = "Moomoo 股票",
                Value = totalAssets,
                Cost = 0m,
                Currency = "MYR",
                AssetType = stockAssetType,
                Remark = string.Empty
            };

            if (posResp["s2c"]?["position_list"] is JsonArray positions)
            {
                var mappingBySymbol = ApplicationDataService.StockMappings
                    .Where(m => !string.IsNullOrWhiteSpace(m.Symbol))
                    .GroupBy(m => m.Symbol.Trim(), StringComparer.OrdinalIgnoreCase)
                    .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

                foreach (var posNode in positions)
                {
                    if (posNode == null) continue;

                    string symbol = GetString(posNode, string.Empty, "code", "symbol");
                    string rawName = GetString(posNode, string.Empty, "name", "stock_name");
                    decimal units = GetDecimal(posNode, "qty", "units");
                    if (units <= 0) continue;

                    decimal avgPrice = Math.Round(GetDecimal(posNode, "average_cost_price", "cost_price", "avg_price"), 4);
                    decimal currentPrice = Math.Round(GetDecimal(posNode, "price", "current_price"), 4);
                    decimal realized = Math.Round(GetDecimal(posNode, "realized_pl", "pl_val"), 2);
                    string currency = MapCurrency(GetInt(posNode, "currency", CurrencyMyr));

                    string displayName = string.IsNullOrWhiteSpace(rawName) ? symbol : rawName;
                    string stockType = string.Empty;

                    if (!string.IsNullOrWhiteSpace(symbol) && mappingBySymbol.TryGetValue(symbol, out var mapping))
                    {
                        if (!string.IsNullOrWhiteSpace(mapping.Alias))
                        {
                            displayName = mapping.Alias;
                        }
                        stockType = mapping.StockType;
                    }

                    asset.Stocks.Add(new Stock
                    {
                        Symbol = symbol,
                        Name = displayName,
                        StockType = stockType,
                        Units = units,
                        AvgPrice = avgPrice,
                        CurrentPrice = currentPrice,
                        DividendYield = 0m,
                        AccumulatedProfit = realized,
                        Currency = currency
                    });
                }
            }

            return asset;
        }

        private static async Task<JsonNode> PostJsonAsync(string endpoint, JsonObject body)
        {
            string url = BaseUrl + endpoint;
            using var content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
            HttpResponseMessage response = await _httpClient.PostAsync(url, content);
            string json = await response.Content.ReadAsStringAsync();

            JsonNode? root = JsonNode.Parse(json);
            if (root == null)
            {
                throw new InvalidOperationException($"Moomoo API ({endpoint}) 返回了空响应。");
            }

            int retType = GetInt(root, "ret_type", -1);
            if (!response.IsSuccessStatusCode || retType != 0)
            {
                string retMsg = GetString(root, $"HTTP {(int)response.StatusCode}", "ret_msg");
                throw new InvalidOperationException($"Moomoo API ({endpoint}) 错误: {retMsg}");
            }

            return root;
        }

        private static string MapCurrency(int currencyCode) => currencyCode switch
        {
            1 => "HKD",
            2 => "USD",
            3 => "CNH",
            4 => "JPY",
            5 => "SGD",
            6 => "AUD",
            7 => "CAD",
            8 => "MYR",
            9 => "NZD",
            _ => "MYR"
        };

        private static string GetString(JsonNode? node, string defaultValue, params string[] keys)
        {
            if (node == null) return defaultValue;
            foreach (string key in keys)
            {
                JsonNode? child = node[key];
                if (child != null)
                {
                    string val = child.ToString().Trim();
                    if (!string.IsNullOrEmpty(val))
                    {
                        return val;
                    }
                }
            }
            return defaultValue;
        }

        private static int GetInt(JsonNode? node, string key, int defaultValue = 0)
        {
            JsonNode? child = node?[key];
            return child != null && int.TryParse(child.ToString(), NumberStyles.Any, CultureInfo.InvariantCulture, out int val)
                ? val
                : defaultValue;
        }

        private static long GetLong(JsonNode? node, string key, long defaultValue = 0)
        {
            JsonNode? child = node?[key];
            return child != null && long.TryParse(child.ToString(), NumberStyles.Any, CultureInfo.InvariantCulture, out long val)
                ? val
                : defaultValue;
        }

        private static decimal GetDecimal(JsonNode? node, params string[] keys)
        {
            if (node == null) return 0m;
            foreach (string key in keys)
            {
                JsonNode? child = node[key];
                if (child != null && decimal.TryParse(child.ToString(), NumberStyles.Any, CultureInfo.InvariantCulture, out decimal val))
                {
                    return val;
                }
            }
            return 0m;
        }
    }
}
