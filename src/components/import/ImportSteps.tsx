"use client";

import { useState, useCallback, useRef } from 'react';
import { Upload, Download, AlertTriangle, CheckCircle } from 'lucide-react';
import {
  parseStocks, parseAssets, parseCashflow, CSV_TEMPLATES,
  type ImportType, type ParsedStock, type ParsedAsset, type ParsedCashflow,
  type ValidRow, type ParsedRow, type ParseResult,
} from '../../lib/importParse';
import { useAssetContext } from '../../context/AssetContext';

export type AnyParseResult = ParseResult<ParsedStock> | ParseResult<ParsedAsset> | ParseResult<ParsedCashflow>;

// ─── File reader ──────────────────────────────────────────────────────────────

// xlsx 套件很大(~400KB),只在使用者真的選了檔案時才載入
async function readFileAsRows(file: File): Promise<string[][]> {
  const XLSX = await import('xlsx');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: '' });
        resolve(rows as string[][]);
      } catch {
        reject(new Error('無法解析檔案，請確認格式為 CSV 或 xlsx'));
      }
    };
    reader.onerror = () => reject(new Error('檔案讀取失敗'));
    reader.readAsArrayBuffer(file);
  });
}

// ─── Template download ─────────────────────────────────────────────────────────

function downloadTemplate(type: ImportType) {
  const blob = new Blob(['﻿' + CSV_TEMPLATES[type]], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `compass-template-${type}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Step 1: Type selection ────────────────────────────────────────────────────

const TYPE_OPTIONS: { value: ImportType; label: string; desc: string }[] = [
  { value: 'stocks',  label: '股票庫存', desc: '代號、股數、平均成本' },
  { value: 'assets',  label: '資產項目', desc: '類別、名稱、金額' },
  { value: 'income',  label: '收入項目', desc: '名稱、金額、類別' },
  { value: 'expense', label: '支出項目', desc: '名稱、金額、類別、預算' },
];

export function Step1TypeSelect({
  selected,
  onSelect,
}: {
  selected: ImportType | null;
  onSelect: (t: ImportType) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">選擇要匯入的資料類型：</p>
      <div className="grid grid-cols-2 gap-3">
        {TYPE_OPTIONS.map(opt => (
          <button
            key={opt.value}
            onClick={() => onSelect(opt.value)}
            className={`rounded-xl border p-4 text-left transition-all ${
              selected === opt.value
                ? 'border-indigo-500 bg-indigo-50'
                : 'border-gray-200 hover:border-indigo-300'
            }`}
          >
            <p className={`text-sm font-bold ${selected === opt.value ? 'text-indigo-700' : 'text-gray-800'}`}>
              {opt.label}
            </p>
            <p className="text-xs text-gray-400 mt-0.5">{opt.desc}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Step 2: File upload ───────────────────────────────────────────────────────

export function Step2Upload({
  importType,
  onParsed,
  onError,
}: {
  importType: ImportType;
  onParsed: (result: ParseResult<ParsedStock> | ParseResult<ParsedAsset> | ParseResult<ParsedCashflow>) => void;
  onError: (msg: string) => void;
}) {
  const { assets } = useAssetContext();
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    setParsing(true);
    try {
      const rows = await readFileAsRows(file);
      if (rows.length < 2) {
        onError('檔案沒有資料行（只有標題或空白）');
        return;
      }
      let result: ParseResult<ParsedStock> | ParseResult<ParsedAsset> | ParseResult<ParsedCashflow>;
      if (importType === 'stocks') {
        result = parseStocks(rows);
      } else if (importType === 'assets') {
        result = parseAssets(rows, assets);
      } else {
        result = parseCashflow(rows, importType);
      }
      onParsed(result);
    } catch (e) {
      onError(e instanceof Error ? e.message : '解析失敗');
    } finally {
      setParsing(false);
    }
  }, [importType, assets, onParsed, onError]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">上傳 CSV 或 Excel (.xlsx) 檔案</p>
        <button
          onClick={() => downloadTemplate(importType)}
          className="flex items-center gap-1 text-xs text-indigo-600 hover:underline"
        >
          <Download className="w-3 h-3" />
          下載模板
        </button>
      </div>
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
          dragging ? 'border-indigo-400 bg-indigo-50' : 'border-gray-200 hover:border-indigo-300'
        }`}
      >
        {parsing ? (
          <p className="text-sm text-gray-400">解析中...</p>
        ) : (
          <>
            <Upload className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-600">拖曳檔案至此，或點擊選擇</p>
            <p className="text-xs text-gray-400 mt-1">支援 .csv 和 .xlsx 格式</p>
          </>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx"
        className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }}
      />
    </div>
  );
}

// ─── Step 3: Preview + confirm ─────────────────────────────────────────────────

const PREVIEW_HEADERS: Record<ImportType, string[]> = {
  stocks:  ['代號', '股數', '平均成本', '平台', '產業'],
  assets:  ['類別', '名稱', '金額'],
  income:  ['名稱', '金額', '類別', '週期性'],
  expense: ['名稱', '金額', '類別', '週期性'],
};

function getRowCells(
  row: ParsedRow<ParsedStock | ParsedAsset | ParsedCashflow>,
  importType: ImportType,
): string[] {
  if (!row.valid) return Object.values(row.data).map(String);
  if (importType === 'stocks') {
    const d = (row as ValidRow<ParsedStock>).data;
    return [d.symbol, String(d.shares), String(d.avgCost), d.platform ?? '—', d.sector ?? '—'];
  }
  if (importType === 'assets') {
    const d = (row as ValidRow<ParsedAsset>).data;
    return [d.categoryTitle, d.item.name, d.item.amount.toLocaleString()];
  }
  const d = (row as ValidRow<ParsedCashflow>).data;
  return [d.name, d.amount.toLocaleString(), d.category, d.isRecurring ? '是' : '否'];
}

export function Step3Preview({
  importType,
  result,
  onConfirm,
}: {
  importType: ImportType;
  result: ParseResult<ParsedStock> | ParseResult<ParsedAsset> | ParseResult<ParsedCashflow>;
  onConfirm: () => void;
}) {
  const DISPLAY_LIMIT = 50;
  const shown = result.rows.slice(0, DISPLAY_LIMIT);

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className={`rounded-xl px-4 py-3 text-sm flex items-center gap-2 ${
        result.invalidCount > 0 ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'
      }`}>
        {result.invalidCount > 0
          ? <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          : <CheckCircle className="w-4 h-4 flex-shrink-0" />}
        共解析 {result.rows.length} 筆
        {result.invalidCount > 0 && (
          <span className="font-bold text-red-600">，{result.invalidCount} 筆有誤</span>
        )}
        ，將匯入 <span className="font-bold ml-1">{result.validCount} 筆</span>有效資料
      </div>

      {/* Table */}
      <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-xl border border-gray-100">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 sticky top-0">
            <tr>
              <th className="px-3 py-2 text-left text-gray-500 font-medium w-8">#</th>
              {PREVIEW_HEADERS[importType].map(h => (
                <th key={h} className="px-3 py-2 text-left text-gray-500 font-medium">{h}</th>
              ))}
              <th className="px-3 py-2 text-left text-gray-500 font-medium">狀態</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {shown.map((row, i) => (
              <tr key={i} className={row.valid ? '' : 'bg-red-50'}>
                <td className="px-3 py-2 text-gray-400">{i + 1}</td>
                {getRowCells(row, importType).map((cell, j) => (
                  <td key={j} className={`px-3 py-2 ${row.valid ? 'text-gray-700' : 'text-red-600'}`}>
                    {cell}
                  </td>
                ))}
                <td className="px-3 py-2">
                  {row.valid
                    ? <span className="text-emerald-600 font-bold">✓</span>
                    : <span className="text-red-500 text-[10px] font-bold" title={row.reason}>
                        ⚠ {row.reason}
                      </span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {result.rows.length > DISPLAY_LIMIT && (
          <p className="text-center text-xs text-gray-400 py-2">
            ...以及 {result.rows.length - DISPLAY_LIMIT} 筆更多
          </p>
        )}
      </div>

      {/* Confirm */}
      <button
        onClick={onConfirm}
        disabled={result.validCount === 0}
        className="w-full py-2.5 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        確認匯入 {result.validCount} 筆有效資料
      </button>
    </div>
  );
}
