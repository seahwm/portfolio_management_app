package main

import (
	"context"

	"portfolio/internal/store"
)

// App struct holds application runtime context and bound backend methods.
type App struct {
	ctx   context.Context
	store *store.DataStore
}

// NewApp creates a new App application struct.
func NewApp() *App {
	return &App{
		store: store.NewDataStore(store.DefaultDataPath()),
	}
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods.
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}

// GetAppTitle returns the application display title.
func (a *App) GetAppTitle() string {
	return "资产管理"
}

// GetStockTypes returns all configured stock types from ./data/data.json.
func (a *App) GetStockTypes() ([]string, error) {
	return a.store.GetStockTypes()
}

// AddStockType adds a new stock type and returns the updated list.
func (a *App) AddStockType(name string) ([]string, error) {
	return a.store.AddStockType(name)
}

// UpdateStockType renames an existing stock type and returns the updated list.
func (a *App) UpdateStockType(oldName, newName string) ([]string, error) {
	return a.store.UpdateStockType(oldName, newName)
}

// DeleteStockType removes an existing stock type and returns the updated list.
func (a *App) DeleteStockType(name string) ([]string, error) {
	return a.store.DeleteStockType(name)
}

// GetAssetTypes returns all configured asset types from ./data/data.json.
func (a *App) GetAssetTypes() ([]store.AssetType, error) {
	return a.store.GetAssetTypes()
}

// AddAssetType adds a new asset type and returns the updated list.
func (a *App) AddAssetType(assetType store.AssetType) ([]store.AssetType, error) {
	return a.store.AddAssetType(assetType)
}

// UpdateAssetType updates a non-system asset type and returns the updated list.
func (a *App) UpdateAssetType(oldName string, assetType store.AssetType) ([]store.AssetType, error) {
	return a.store.UpdateAssetType(oldName, assetType)
}

// DeleteAssetType removes a non-system, unreferenced asset type and returns the updated list.
func (a *App) DeleteAssetType(name string) ([]store.AssetType, error) {
	return a.store.DeleteAssetType(name)
}

// GetSnapshots returns all asset snapshots sorted descending by date.
func (a *App) GetSnapshots() ([]store.SnapshotItem, error) {
	return a.store.GetSnapshots()
}

// AddSnapshot creates a new snapshot for the given date and USD exchange rate.
func (a *App) AddSnapshot(date string, usdRate float64) ([]store.SnapshotItem, error) {
	return a.store.AddSnapshot(date, usdRate)
}

// UpdateSnapshotMeta updates a snapshot's date and USD exchange rate.
func (a *App) UpdateSnapshotMeta(oldDate, newDate string, usdRate float64) ([]store.SnapshotItem, error) {
	return a.store.UpdateSnapshotMeta(oldDate, newDate, usdRate)
}

// DeleteSnapshot removes the snapshot matching the given date.
func (a *App) DeleteSnapshot(date string) ([]store.SnapshotItem, error) {
	return a.store.DeleteSnapshot(date)
}

// AddSnapshotAsset adds a new asset entry to the specified snapshot.
func (a *App) AddSnapshotAsset(snapshotDate string, asset store.AssetInput) ([]store.SnapshotItem, error) {
	return a.store.AddSnapshotAsset(snapshotDate, asset)
}

// UpdateSnapshotAsset updates an asset at assetIndex while preserving nested stock holdings.
func (a *App) UpdateSnapshotAsset(snapshotDate string, assetIndex int, asset store.AssetInput) ([]store.SnapshotItem, error) {
	return a.store.UpdateSnapshotAsset(snapshotDate, assetIndex, asset)
}

// DeleteSnapshotAsset removes an asset at assetIndex from the specified snapshot.
func (a *App) DeleteSnapshotAsset(snapshotDate string, assetIndex int) ([]store.SnapshotItem, error) {
	return a.store.DeleteSnapshotAsset(snapshotDate, assetIndex)
}

// GetDashboardData computes portfolio KPIs, historical trend series, and latest stock allocations.
func (a *App) GetDashboardData() (store.DashboardData, error) {
	return a.store.GetDashboardData()
}

// GetStockMappings returns all stock mapping records from ./data/data.json.
func (a *App) GetStockMappings() ([]store.StockMapping, error) {
	return a.store.GetStockMappings()
}

// AddStockMapping adds a new stock mapping entry and returns the updated list.
func (a *App) AddStockMapping(mapping store.StockMapping) ([]store.StockMapping, error) {
	return a.store.AddStockMapping(mapping)
}

// UpdateStockMapping updates an existing stock mapping entry and returns the updated list.
func (a *App) UpdateStockMapping(oldSymbol string, mapping store.StockMapping) ([]store.StockMapping, error) {
	return a.store.UpdateStockMapping(oldSymbol, mapping)
}

// DeleteStockMapping removes a stock mapping entry matching symbol and returns the updated list.
func (a *App) DeleteStockMapping(symbol string) ([]store.StockMapping, error) {
	return a.store.DeleteStockMapping(symbol)
}

// SyncStockMappings imports unmapped stock symbols from existing snapshot holdings.
func (a *App) SyncStockMappings() (store.SyncStockMappingsResult, error) {
	return a.store.SyncStockMappings()
}

// AddAssetStock adds a new stock holding to an asset inside the target snapshot.
func (a *App) AddAssetStock(snapshotDate string, assetIndex int, stock store.StockItem) ([]store.SnapshotItem, error) {
	return a.store.AddAssetStock(snapshotDate, assetIndex, stock)
}

// UpdateAssetStock updates an existing stock holding inside the target snapshot asset.
func (a *App) UpdateAssetStock(snapshotDate string, assetIndex, stockIndex int, stock store.StockItem) ([]store.SnapshotItem, error) {
	return a.store.UpdateAssetStock(snapshotDate, assetIndex, stockIndex, stock)
}

// DeleteAssetStock removes a stock holding from the target snapshot asset.
func (a *App) DeleteAssetStock(snapshotDate string, assetIndex, stockIndex int) ([]store.SnapshotItem, error) {
	return a.store.DeleteAssetStock(snapshotDate, assetIndex, stockIndex)
}

// ImportMoomooAsset fetches account funds and stock holdings from Moomoo OpenD (http://127.0.0.1:22222)
// and appends them as a new asset in the target snapshot.
func (a *App) ImportMoomooAsset(snapshotDate string) ([]store.SnapshotItem, error) {
	return a.store.ImportMoomooAsset(snapshotDate)
}

// CompareSnapshots computes period-over-period comparison metrics, attribution, stock diff, and category deltas.
func (a *App) CompareSnapshots(baseDate, targetDate string) (store.SnapshotComparisonResult, error) {
	return a.store.CompareSnapshots(baseDate, targetDate)
}
