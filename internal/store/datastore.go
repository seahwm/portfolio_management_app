package store

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

var (
	ErrEmptyStockType     = errors.New("股票类型名称不能为空")
	ErrDuplicateStockType = errors.New("该股票类型已存在")
	ErrStockTypeNotFound  = errors.New("未找到要操作的股票类型")
)

// DataStore manages thread-safe, lossless reading and writing of ./data/data.json.
type DataStore struct {
	mu       sync.Mutex
	filePath string
}

// NewDataStore creates a DataStore pointing to the given JSON file path.
func NewDataStore(filePath string) *DataStore {
	return &DataStore{
		filePath: filePath,
	}
}

// DefaultDataPath returns the default data.json path (./data/data.json).
func DefaultDataPath() string {
	return filepath.Join("data", "data.json")
}

// readRootLocked reads the JSON file into a top-level map of json.RawMessage so
// untouched sections (assetType, stockMapping, data, etc.) remain byte-for-byte intact.
func (s *DataStore) readRootLocked() (map[string]json.RawMessage, error) {
	dir := filepath.Dir(s.filePath)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("创建数据目录失败: %w", err)
	}

	raw, err := os.ReadFile(s.filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return make(map[string]json.RawMessage), nil
		}
		return nil, fmt.Errorf("读取数据文件失败: %w", err)
	}

	trimmed := bytes.TrimSpace(raw)
	// Strip UTF-8 BOM if present (common on Windows).
	trimmed = bytes.TrimPrefix(trimmed, []byte{0xEF, 0xBB, 0xBF})
	if len(trimmed) == 0 {
		return make(map[string]json.RawMessage), nil
	}

	root := make(map[string]json.RawMessage)
	if err := json.Unmarshal(trimmed, &root); err != nil {
		return nil, fmt.Errorf("解析 data.json 失败: %w", err)
	}
	return root, nil
}

// writeRootLocked serializes root with 2-space indentation without HTML escaping
// and atomically replaces the target file.
func (s *DataStore) writeRootLocked(root map[string]json.RawMessage) error {
	dir := filepath.Dir(s.filePath)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("创建数据目录失败: %w", err)
	}

	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	enc.SetIndent("", "  ")
	if err := enc.Encode(root); err != nil {
		return fmt.Errorf("序列化 data.json 失败: %w", err)
	}

	tmpPath := s.filePath + ".tmp"
	if err := os.WriteFile(tmpPath, buf.Bytes(), 0o644); err != nil {
		return fmt.Errorf("写入临时数据文件失败: %w", err)
	}

	if err := os.Rename(tmpPath, s.filePath); err != nil {
		_ = os.Remove(tmpPath)
		return fmt.Errorf("保存数据文件失败: %w", err)
	}
	return nil
}

func (s *DataStore) parseStockTypes(root map[string]json.RawMessage) ([]string, error) {
	raw, ok := root["stockType"]
	if !ok || len(bytes.TrimSpace(raw)) == 0 || string(bytes.TrimSpace(raw)) == "null" {
		return []string{}, nil
	}

	var rawItems []string
	if err := json.Unmarshal(raw, &rawItems); err != nil {
		return nil, fmt.Errorf("解析 stockType 字段失败: %w", err)
	}

	result := make([]string, 0, len(rawItems))
	seen := make(map[string]struct{}, len(rawItems))
	for _, item := range rawItems {
		name := strings.TrimSpace(item)
		if name == "" {
			continue
		}
		if _, exists := seen[name]; exists {
			continue
		}
		seen[name] = struct{}{}
		result = append(result, name)
	}
	return result, nil
}

func (s *DataStore) saveStockTypesLocked(root map[string]json.RawMessage, stockTypes []string) error {
	if stockTypes == nil {
		stockTypes = []string{}
	}
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(stockTypes); err != nil {
		return fmt.Errorf("编码 stockType 失败: %w", err)
	}
	root["stockType"] = json.RawMessage(bytes.TrimSpace(buf.Bytes()))
	return s.writeRootLocked(root)
}

// GetStockTypes returns the list of stock types from data.json.
func (s *DataStore) GetStockTypes() ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	return s.parseStockTypes(root)
}

// AddStockType validates and appends a new stock type, persisting to data.json.
func (s *DataStore) AddStockType(name string) ([]string, error) {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return nil, ErrEmptyStockType
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	stockTypes, err := s.parseStockTypes(root)
	if err != nil {
		return nil, err
	}

	for _, existing := range stockTypes {
		if existing == trimmed {
			return nil, ErrDuplicateStockType
		}
	}

	stockTypes = append(stockTypes, trimmed)
	if err := s.saveStockTypesLocked(root, stockTypes); err != nil {
		return nil, err
	}
	return stockTypes, nil
}

// UpdateStockType renames an existing stock type in place and persists to data.json.
func (s *DataStore) UpdateStockType(oldName, newName string) ([]string, error) {
	trimmedOld := strings.TrimSpace(oldName)
	trimmedNew := strings.TrimSpace(newName)
	if trimmedNew == "" {
		return nil, ErrEmptyStockType
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	stockTypes, err := s.parseStockTypes(root)
	if err != nil {
		return nil, err
	}

	targetIdx := -1
	for i, existing := range stockTypes {
		if existing == trimmedOld {
			targetIdx = i
		} else if existing == trimmedNew {
			return nil, ErrDuplicateStockType
		}
	}
	if targetIdx < 0 {
		return nil, ErrStockTypeNotFound
	}

	stockTypes[targetIdx] = trimmedNew
	if err := s.saveStockTypesLocked(root, stockTypes); err != nil {
		return nil, err
	}
	return stockTypes, nil
}

// DeleteStockType removes an existing stock type and persists to data.json.
func (s *DataStore) DeleteStockType(name string) ([]string, error) {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return nil, ErrStockTypeNotFound
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	root, err := s.readRootLocked()
	if err != nil {
		return nil, err
	}
	stockTypes, err := s.parseStockTypes(root)
	if err != nil {
		return nil, err
	}

	targetIdx := -1
	for i, existing := range stockTypes {
		if existing == trimmed {
			targetIdx = i
			break
		}
	}
	if targetIdx < 0 {
		return nil, ErrStockTypeNotFound
	}

	stockTypes = append(stockTypes[:targetIdx], stockTypes[targetIdx+1:]...)
	if err := s.saveStockTypesLocked(root, stockTypes); err != nil {
		return nil, err
	}
	return stockTypes, nil
}
