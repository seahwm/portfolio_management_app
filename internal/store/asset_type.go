package store

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

var (
	ErrEmptyAssetType     = errors.New("资产类型名称不能为空")
	ErrDuplicateAssetType = errors.New("该资产类型已存在")
	ErrAssetTypeNotFound  = errors.New("未找到要操作的资产类型")
	ErrReadOnlyAssetType  = errors.New("此资产类型为系统内置记录（只读），无法修改或删除")
)

// AssetType matches the JSON schema of items in data.json["assetType"].
type AssetType struct {
	Name         string `json:"name"`
	IsValOnly    bool   `json:"isValOnly"`
	IsRetirement bool   `json:"isRetirement"`
	IsParent     bool   `json:"isParent"`
	IsDebt       bool   `json:"isDebt"`
	SysRec       bool   `json:"sysRec,omitempty"`
}

func (s *DataStore) parseAssetTypes(root map[string]json.RawMessage) ([]AssetType, error) {
	raw, ok := root["assetType"]
	if !ok || len(bytes.TrimSpace(raw)) == 0 || string(bytes.TrimSpace(raw)) == "null" {
		return []AssetType{}, nil
	}

	var rawItems []AssetType
	if err := json.Unmarshal(raw, &rawItems); err != nil {
		return nil, fmt.Errorf("解析 assetType 字段失败: %w", err)
	}

	result := make([]AssetType, 0, len(rawItems))
	for _, item := range rawItems {
		item.Name = strings.TrimSpace(item.Name)
		if item.Name == "" {
			continue
		}
		result = append(result, item)
	}
	return result, nil
}

func encodeRawJSON(v any) (json.RawMessage, error) {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		return nil, err
	}
	return json.RawMessage(bytes.TrimSpace(buf.Bytes())), nil
}

func (s *DataStore) saveAssetTypesLocked(root map[string]json.RawMessage, assetTypes []AssetType) error {
	if assetTypes == nil {
		assetTypes = []AssetType{}
	}
	encoded, err := encodeRawJSON(assetTypes)
	if err != nil {
		return fmt.Errorf("编码 assetType 失败: %w", err)
	}
	root["assetType"] = encoded
	return s.writeRootLocked(root)
}

// renameAssetTypeInSnapshotsLocked updates matching asset["type"] fields across
// root["data"] while keeping all other snapshot/asset JSON fields byte-for-byte intact.
func renameAssetTypeInSnapshotsLocked(root map[string]json.RawMessage, oldName, newName string) error {
	rawData, ok := root["data"]
	if !ok || len(bytes.TrimSpace(rawData)) == 0 || string(bytes.TrimSpace(rawData)) == "null" {
		return nil
	}

	var snapshots []map[string]json.RawMessage
	if err := json.Unmarshal(rawData, &snapshots); err != nil {
		return fmt.Errorf("解析 data 字段失败: %w", err)
	}

	newTypeJSON, err := encodeRawJSON(newName)
	if err != nil {
		return err
	}

	anyChanged := false
	for i, snap := range snapshots {
		rawAssets, hasAssets := snap["assets"]
		if !hasAssets || len(bytes.TrimSpace(rawAssets)) == 0 || string(bytes.TrimSpace(rawAssets)) == "null" {
			continue
		}
		var assets []map[string]json.RawMessage
		if err := json.Unmarshal(rawAssets, &assets); err != nil {
			return fmt.Errorf("解析快照 assets 字段失败: %w", err)
		}

		snapChanged := false
		for j, asset := range assets {
			rawType, hasType := asset["type"]
			if !hasType {
				continue
			}
			var typeName string
			if err := json.Unmarshal(rawType, &typeName); err != nil {
				continue
			}
			if typeName == oldName {
				assets[j]["type"] = newTypeJSON
				snapChanged = true
				anyChanged = true
			}
		}

		if snapChanged {
			encodedAssets, err := encodeRawJSON(assets)
			if err != nil {
				return err
			}
			snapshots[i]["assets"] = encodedAssets
		}
	}

	if anyChanged {
		encodedData, err := encodeRawJSON(snapshots)
		if err != nil {
			return err
		}
		root["data"] = encodedData
	}
	return nil
}

// countAssetTypeReferencesLocked returns how many asset entries across all snapshots reference the given type name.
func countAssetTypeReferencesLocked(root map[string]json.RawMessage, name string) (int, error) {
	rawData, ok := root["data"]
	if !ok || len(bytes.TrimSpace(rawData)) == 0 || string(bytes.TrimSpace(rawData)) == "null" {
		return 0, nil
	}

	var snapshots []struct {
		Assets []struct {
			Type string `json:"type"`
		} `json:"assets"`
	}
	if err := json.Unmarshal(rawData, &snapshots); err != nil {
		return 0, fmt.Errorf("检查快照资产引用失败: %w", err)
	}

	count := 0
	for _, snap := range snapshots {
		for _, asset := range snap.Assets {
			if asset.Type == name {
				count++
			}
		}
	}
	return count, nil
}

// GetAssetTypes returns all configured asset types from data.json.
func (s *DataStore) GetAssetTypes() ([]AssetType, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	return s.parseAssetTypes(root)
}

// AddAssetType validates and appends a new custom (non-system) asset type.
func (s *DataStore) AddAssetType(input AssetType) ([]AssetType, error) {
	input.Name = strings.TrimSpace(input.Name)
	if input.Name == "" {
		return nil, ErrEmptyAssetType
	}
	// Newly added user records are never system read-only records.
	input.SysRec = false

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

	for _, existing := range assetTypes {
		if existing.Name == input.Name {
			return nil, ErrDuplicateAssetType
		}
	}

	assetTypes = append(assetTypes, input)
	if err := s.saveAssetTypesLocked(root, assetTypes); err != nil {
		return nil, err
	}
	return assetTypes, nil
}

// UpdateAssetType updates a non-system asset type and cascades name changes into snapshot assets.
func (s *DataStore) UpdateAssetType(oldName string, updated AssetType) ([]AssetType, error) {
	trimmedOld := strings.TrimSpace(oldName)
	updated.Name = strings.TrimSpace(updated.Name)
	if updated.Name == "" {
		return nil, ErrEmptyAssetType
	}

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

	targetIdx := -1
	for i, existing := range assetTypes {
		if existing.Name == trimmedOld {
			targetIdx = i
		} else if existing.Name == updated.Name {
			return nil, ErrDuplicateAssetType
		}
	}
	if targetIdx < 0 {
		return nil, ErrAssetTypeNotFound
	}
	if assetTypes[targetIdx].SysRec {
		return nil, ErrReadOnlyAssetType
	}

	updated.SysRec = false
	assetTypes[targetIdx] = updated

	if trimmedOld != updated.Name {
		if err := renameAssetTypeInSnapshotsLocked(root, trimmedOld, updated.Name); err != nil {
			return nil, err
		}
	}

	if err := s.saveAssetTypesLocked(root, assetTypes); err != nil {
		return nil, err
	}
	return assetTypes, nil
}

// DeleteAssetType removes a non-system, unreferenced asset type from data.json.
func (s *DataStore) DeleteAssetType(name string) ([]AssetType, error) {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return nil, ErrAssetTypeNotFound
	}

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

	targetIdx := -1
	for i, existing := range assetTypes {
		if existing.Name == trimmed {
			targetIdx = i
			break
		}
	}
	if targetIdx < 0 {
		return nil, ErrAssetTypeNotFound
	}
	if assetTypes[targetIdx].SysRec {
		return nil, ErrReadOnlyAssetType
	}

	refCount, err := countAssetTypeReferencesLocked(root, trimmed)
	if err != nil {
		return nil, err
	}
	if refCount > 0 {
		return nil, fmt.Errorf("无法删除：该资产类型正被历史快照中的 %d 条资产记录引用", refCount)
	}

	assetTypes = append(assetTypes[:targetIdx], assetTypes[targetIdx+1:]...)
	if err := s.saveAssetTypesLocked(root, assetTypes); err != nil {
		return nil, err
	}
	return assetTypes, nil
}
