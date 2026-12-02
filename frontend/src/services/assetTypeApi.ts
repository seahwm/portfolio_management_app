import {
  AddAssetType,
  DeleteAssetType,
  GetAssetTypes,
  UpdateAssetType,
} from "@wailsjs/go/main/App";
import { store } from "@wailsjs/go/models";
import { extractErrorMessage } from "@/services/stockTypeApi";

export interface AssetTypeItem {
  name: string;
  isValOnly: boolean;
  isRetirement: boolean;
  isParent: boolean;
  isDebt: boolean;
  sysRec: boolean;
}

function normalizeAssetType(item: store.AssetType): AssetTypeItem {
  return {
    name: item.name ?? "",
    isValOnly: Boolean(item.isValOnly),
    isRetirement: Boolean(item.isRetirement),
    isParent: Boolean(item.isParent),
    isDebt: Boolean(item.isDebt),
    sysRec: Boolean(item.sysRec),
  };
}

function toWailsModel(item: Omit<AssetTypeItem, "sysRec">): store.AssetType {
  return store.AssetType.createFrom({
    name: item.name,
    isValOnly: item.isValOnly,
    isRetirement: item.isRetirement,
    isParent: item.isParent,
    isDebt: item.isDebt,
    sysRec: false,
  });
}

export { extractErrorMessage };

export const assetTypeApi = {
  async list(): Promise<AssetTypeItem[]> {
    const items = await GetAssetTypes();
    return Array.isArray(items) ? items.map(normalizeAssetType) : [];
  },

  async add(item: Omit<AssetTypeItem, "sysRec">): Promise<AssetTypeItem[]> {
    const items = await AddAssetType(toWailsModel(item));
    return Array.isArray(items) ? items.map(normalizeAssetType) : [];
  },

  async update(
    oldName: string,
    item: Omit<AssetTypeItem, "sysRec">
  ): Promise<AssetTypeItem[]> {
    const items = await UpdateAssetType(oldName, toWailsModel(item));
    return Array.isArray(items) ? items.map(normalizeAssetType) : [];
  },

  async remove(name: string): Promise<AssetTypeItem[]> {
    const items = await DeleteAssetType(name);
    return Array.isArray(items) ? items.map(normalizeAssetType) : [];
  },
};
