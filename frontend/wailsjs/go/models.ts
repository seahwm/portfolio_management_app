export namespace store {
	
	export class AllocationSlice {
	    name: string;
	    value: number;
	    share: number;
	
	    static createFrom(source: any = {}) {
	        return new AllocationSlice(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.value = source["value"];
	        this.share = source["share"];
	    }
	}
	export class AssetInput {
	    name: string;
	    type: string;
	    cost: number;
	    value: number;
	    currency: string;
	    remark: string;
	    remarkOnly: boolean;
	
	    static createFrom(source: any = {}) {
	        return new AssetInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.type = source["type"];
	        this.cost = source["cost"];
	        this.value = source["value"];
	        this.currency = source["currency"];
	        this.remark = source["remark"];
	        this.remarkOnly = source["remarkOnly"];
	    }
	}
	export class StockItem {
	    name: string;
	    symbol: string;
	    stockType: string;
	    units: number;
	    avgPrice: number;
	    currentPrice: number;
	    dividendYield: number;
	    accumulatedProfit: number;
	    currency: string;
	    remark: string;
	
	    static createFrom(source: any = {}) {
	        return new StockItem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.symbol = source["symbol"];
	        this.stockType = source["stockType"];
	        this.units = source["units"];
	        this.avgPrice = source["avgPrice"];
	        this.currentPrice = source["currentPrice"];
	        this.dividendYield = source["dividendYield"];
	        this.accumulatedProfit = source["accumulatedProfit"];
	        this.currency = source["currency"];
	        this.remark = source["remark"];
	    }
	}
	export class AssetItem {
	    name: string;
	    type: string;
	    cost: number;
	    value: number;
	    currency: string;
	    remark: string;
	    remarkOnly: boolean;
	    stockCount: number;
	    stocks: StockItem[];
	
	    static createFrom(source: any = {}) {
	        return new AssetItem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.type = source["type"];
	        this.cost = source["cost"];
	        this.value = source["value"];
	        this.currency = source["currency"];
	        this.remark = source["remark"];
	        this.remarkOnly = source["remarkOnly"];
	        this.stockCount = source["stockCount"];
	        this.stocks = this.convertValues(source["stocks"], StockItem);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class AssetType {
	    name: string;
	    isValOnly: boolean;
	    isRetirement: boolean;
	    isParent: boolean;
	    isDebt: boolean;
	    sysRec?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new AssetType(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.isValOnly = source["isValOnly"];
	        this.isRetirement = source["isRetirement"];
	        this.isParent = source["isParent"];
	        this.isDebt = source["isDebt"];
	        this.sysRec = source["sysRec"];
	    }
	}
	export class CategoryDeltaItem {
	    categoryName: string;
	    baseValue: number;
	    targetValue: number;
	    deltaValue: number;
	    deltaRatio: number;
	    isNew: boolean;
	
	    static createFrom(source: any = {}) {
	        return new CategoryDeltaItem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.categoryName = source["categoryName"];
	        this.baseValue = source["baseValue"];
	        this.targetValue = source["targetValue"];
	        this.deltaValue = source["deltaValue"];
	        this.deltaRatio = source["deltaRatio"];
	        this.isNew = source["isNew"];
	    }
	}
	export class ComparisonChartBar {
	    label: string;
	    base: number;
	    target: number;
	
	    static createFrom(source: any = {}) {
	        return new ComparisonChartBar(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.label = source["label"];
	        this.base = source["base"];
	        this.target = source["target"];
	    }
	}
	export class DashboardTrendPoint {
	    date: string;
	    netWorth: number;
	    stockAssets: number;
	    liquidityWithoutParentsWithoutDebt: number;
	    stockReturnRate: number;
	    stockReturn: number;
	    parentalInvestment: number;
	    parentalInvestmentReturnRate: number;
	    parentalInvestmentReturn: number;
	
	    static createFrom(source: any = {}) {
	        return new DashboardTrendPoint(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.date = source["date"];
	        this.netWorth = source["netWorth"];
	        this.stockAssets = source["stockAssets"];
	        this.liquidityWithoutParentsWithoutDebt = source["liquidityWithoutParentsWithoutDebt"];
	        this.stockReturnRate = source["stockReturnRate"];
	        this.stockReturn = source["stockReturn"];
	        this.parentalInvestment = source["parentalInvestment"];
	        this.parentalInvestmentReturnRate = source["parentalInvestmentReturnRate"];
	        this.parentalInvestmentReturn = source["parentalInvestmentReturn"];
	    }
	}
	export class DashboardMetrics {
	    latestDate: string;
	    latestUsdRate: number;
	    totalAssets: number;
	    totalDebt: number;
	    netWorth: number;
	    stockAssets: number;
	    stockAssetsRatio: number;
	    stockReturn: number;
	    stockProfitRate: number;
	    liquidityWithoutDebt: number;
	    liquidityWithoutParentsWithoutDebt: number;
	    retirementAsset: number;
	
	    static createFrom(source: any = {}) {
	        return new DashboardMetrics(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.latestDate = source["latestDate"];
	        this.latestUsdRate = source["latestUsdRate"];
	        this.totalAssets = source["totalAssets"];
	        this.totalDebt = source["totalDebt"];
	        this.netWorth = source["netWorth"];
	        this.stockAssets = source["stockAssets"];
	        this.stockAssetsRatio = source["stockAssetsRatio"];
	        this.stockReturn = source["stockReturn"];
	        this.stockProfitRate = source["stockProfitRate"];
	        this.liquidityWithoutDebt = source["liquidityWithoutDebt"];
	        this.liquidityWithoutParentsWithoutDebt = source["liquidityWithoutParentsWithoutDebt"];
	        this.retirementAsset = source["retirementAsset"];
	    }
	}
	export class DashboardData {
	    hasData: boolean;
	    snapshotCount: number;
	    metrics: DashboardMetrics;
	    trends: DashboardTrendPoint[];
	    totalStockValue: number;
	    marketAllocation: AllocationSlice[];
	    styleAllocation: AllocationSlice[];
	    holdingAllocation: AllocationSlice[];
	
	    static createFrom(source: any = {}) {
	        return new DashboardData(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.hasData = source["hasData"];
	        this.snapshotCount = source["snapshotCount"];
	        this.metrics = this.convertValues(source["metrics"], DashboardMetrics);
	        this.trends = this.convertValues(source["trends"], DashboardTrendPoint);
	        this.totalStockValue = source["totalStockValue"];
	        this.marketAllocation = this.convertValues(source["marketAllocation"], AllocationSlice);
	        this.styleAllocation = this.convertValues(source["styleAllocation"], AllocationSlice);
	        this.holdingAllocation = this.convertValues(source["holdingAllocation"], AllocationSlice);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	export class MetricComparison {
	    base: number;
	    target: number;
	    delta: number;
	    ratio: number;
	    isPercentage: boolean;
	    isDebt: boolean;
	
	    static createFrom(source: any = {}) {
	        return new MetricComparison(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.base = source["base"];
	        this.target = source["target"];
	        this.delta = source["delta"];
	        this.ratio = source["ratio"];
	        this.isPercentage = source["isPercentage"];
	        this.isDebt = source["isDebt"];
	    }
	}
	export class StockDeltaItem {
	    displayName: string;
	    symbol: string;
	    currency: string;
	    baseUnits: number;
	    targetUnits: number;
	    unitsDelta: number;
	    unitsStatus: string;
	    unitsTone: string;
	    hasBase: boolean;
	    hasTarget: boolean;
	    baseAvgPrice: number;
	    targetAvgPrice: number;
	    avgPriceDelta: number;
	    baseCurrentPrice: number;
	    targetCurrentPrice: number;
	    priceDelta: number;
	    priceRate: number;
	    baseMarketValue: number;
	    targetMarketValue: number;
	    marketValueDelta: number;
	    targetProfit: number;
	    targetProfitRate: number;
	
	    static createFrom(source: any = {}) {
	        return new StockDeltaItem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.displayName = source["displayName"];
	        this.symbol = source["symbol"];
	        this.currency = source["currency"];
	        this.baseUnits = source["baseUnits"];
	        this.targetUnits = source["targetUnits"];
	        this.unitsDelta = source["unitsDelta"];
	        this.unitsStatus = source["unitsStatus"];
	        this.unitsTone = source["unitsTone"];
	        this.hasBase = source["hasBase"];
	        this.hasTarget = source["hasTarget"];
	        this.baseAvgPrice = source["baseAvgPrice"];
	        this.targetAvgPrice = source["targetAvgPrice"];
	        this.avgPriceDelta = source["avgPriceDelta"];
	        this.baseCurrentPrice = source["baseCurrentPrice"];
	        this.targetCurrentPrice = source["targetCurrentPrice"];
	        this.priceDelta = source["priceDelta"];
	        this.priceRate = source["priceRate"];
	        this.baseMarketValue = source["baseMarketValue"];
	        this.targetMarketValue = source["targetMarketValue"];
	        this.marketValueDelta = source["marketValueDelta"];
	        this.targetProfit = source["targetProfit"];
	        this.targetProfitRate = source["targetProfitRate"];
	    }
	}
	export class StockAttribution {
	    baseValue: number;
	    targetValue: number;
	    valueDelta: number;
	    baseCost: number;
	    targetCost: number;
	    costDelta: number;
	    baseProfit: number;
	    targetProfit: number;
	    profitDelta: number;
	    baseRate: number;
	    targetRate: number;
	    rateDelta: number;
	    summary: string;
	    tone: string;
	
	    static createFrom(source: any = {}) {
	        return new StockAttribution(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.baseValue = source["baseValue"];
	        this.targetValue = source["targetValue"];
	        this.valueDelta = source["valueDelta"];
	        this.baseCost = source["baseCost"];
	        this.targetCost = source["targetCost"];
	        this.costDelta = source["costDelta"];
	        this.baseProfit = source["baseProfit"];
	        this.targetProfit = source["targetProfit"];
	        this.profitDelta = source["profitDelta"];
	        this.baseRate = source["baseRate"];
	        this.targetRate = source["targetRate"];
	        this.rateDelta = source["rateDelta"];
	        this.summary = source["summary"];
	        this.tone = source["tone"];
	    }
	}
	export class SnapshotComparisonResult {
	    baseDate: string;
	    targetDate: string;
	    baseUsdRate: number;
	    targetUsdRate: number;
	    daysSpan: number;
	    netWorth: MetricComparison;
	    totalAssets: MetricComparison;
	    totalDebt: MetricComparison;
	    stockProfitRate: MetricComparison;
	    stockAssets: MetricComparison;
	    stockReturns: MetricComparison;
	    liquidityWithoutDebt: MetricComparison;
	    liquidityWithoutParentsWithoutDebt: MetricComparison;
	    retirement: MetricComparison;
	    parentalAssets: MetricComparison;
	    parentalReturns: MetricComparison;
	    parentalRate: MetricComparison;
	    attribution: StockAttribution;
	    chartBars: ComparisonChartBar[];
	    stockDeltas: StockDeltaItem[];
	    categoryDeltas: CategoryDeltaItem[];
	
	    static createFrom(source: any = {}) {
	        return new SnapshotComparisonResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.baseDate = source["baseDate"];
	        this.targetDate = source["targetDate"];
	        this.baseUsdRate = source["baseUsdRate"];
	        this.targetUsdRate = source["targetUsdRate"];
	        this.daysSpan = source["daysSpan"];
	        this.netWorth = this.convertValues(source["netWorth"], MetricComparison);
	        this.totalAssets = this.convertValues(source["totalAssets"], MetricComparison);
	        this.totalDebt = this.convertValues(source["totalDebt"], MetricComparison);
	        this.stockProfitRate = this.convertValues(source["stockProfitRate"], MetricComparison);
	        this.stockAssets = this.convertValues(source["stockAssets"], MetricComparison);
	        this.stockReturns = this.convertValues(source["stockReturns"], MetricComparison);
	        this.liquidityWithoutDebt = this.convertValues(source["liquidityWithoutDebt"], MetricComparison);
	        this.liquidityWithoutParentsWithoutDebt = this.convertValues(source["liquidityWithoutParentsWithoutDebt"], MetricComparison);
	        this.retirement = this.convertValues(source["retirement"], MetricComparison);
	        this.parentalAssets = this.convertValues(source["parentalAssets"], MetricComparison);
	        this.parentalReturns = this.convertValues(source["parentalReturns"], MetricComparison);
	        this.parentalRate = this.convertValues(source["parentalRate"], MetricComparison);
	        this.attribution = this.convertValues(source["attribution"], StockAttribution);
	        this.chartBars = this.convertValues(source["chartBars"], ComparisonChartBar);
	        this.stockDeltas = this.convertValues(source["stockDeltas"], StockDeltaItem);
	        this.categoryDeltas = this.convertValues(source["categoryDeltas"], CategoryDeltaItem);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SnapshotSummaryMetrics {
	    totalWorth: number;
	    totalLiability: number;
	    totalNetWorth: number;
	    stockAssets: number;
	    stockReturn: number;
	    stockProfitRate: number;
	
	    static createFrom(source: any = {}) {
	        return new SnapshotSummaryMetrics(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.totalWorth = source["totalWorth"];
	        this.totalLiability = source["totalLiability"];
	        this.totalNetWorth = source["totalNetWorth"];
	        this.stockAssets = source["stockAssets"];
	        this.stockReturn = source["stockReturn"];
	        this.stockProfitRate = source["stockProfitRate"];
	    }
	}
	export class SnapshotItem {
	    date: string;
	    usdRate: number;
	    assets: AssetItem[];
	    summary: SnapshotSummaryMetrics;
	
	    static createFrom(source: any = {}) {
	        return new SnapshotItem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.date = source["date"];
	        this.usdRate = source["usdRate"];
	        this.assets = this.convertValues(source["assets"], AssetItem);
	        this.summary = this.convertValues(source["summary"], SnapshotSummaryMetrics);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	
	export class StockMapping {
	    symbol: string;
	    alias: string;
	    stockType: string;
	
	    static createFrom(source: any = {}) {
	        return new StockMapping(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.symbol = source["symbol"];
	        this.alias = source["alias"];
	        this.stockType = source["stockType"];
	    }
	}
	export class SyncStockMappingsResult {
	    addedCount: number;
	    mappings: StockMapping[];
	
	    static createFrom(source: any = {}) {
	        return new SyncStockMappingsResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.addedCount = source["addedCount"];
	        this.mappings = this.convertValues(source["mappings"], StockMapping);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

