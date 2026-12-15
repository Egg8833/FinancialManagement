"use client";

import { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { useAssetContext } from '../context/AssetContext';
import { useCashFlowContext } from '../context/CashFlowContext';
import { useStockContext } from '../context/StockContext';
import { useEscape } from '../hooks/useEscape';
import { useToast } from '../context/ToastContext';
import {
  validRowsOf, mergeImportedStocks, appendImportedAssets, splitImportedCashflow, addFixedToMonth,
  type ImportType, type ParsedStock, type ParsedAsset, type ParsedCashflow, type ParseResult,
} from '../lib/importParse';
import { secondaryButton } from './ui/Field';
import { Step1TypeSelect, Step2Upload, Step3Preview, type AnyParseResult } from './import/ImportSteps';

export function ImportModal({ onClose }: { onClose: () => void }) {
  const { setStockItems } = useStockContext();
  const { cashflowTemplate, setCashflowTemplate, setMonthlyRecords, setAnnualEntries, currentMonthKey } = useCashFlowContext();
  const { assets, replaceAssets } = useAssetContext();
  const { toast } = useToast();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [importType, setImportType] = useState<ImportType | null>(null);
  const [parseResult, setParseResult] = useState<AnyParseResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEscape(onClose, !saving);

  const genId = () => `csv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const handleConfirm = async () => {
    if (!parseResult || !importType || saving) return;

    if (importType === 'stocks') {
      const validRows = validRowsOf(parseResult as ParseResult<ParsedStock>);
      setStockItems(prev => mergeImportedStocks(prev, validRows, genId));
      toast(`已匯入 ${validRows.length} 筆股票`);
    } else if (importType === 'assets') {
      const validRows = validRowsOf(parseResult as ParseResult<ParsedAsset>);
      // 存檔成功才顯示「已匯入」;失敗時視窗留著,可以再按一次
      setSaving(true);
      try {
        await replaceAssets(appendImportedAssets(assets, validRows, genId));
      } catch {
        toast('匯入儲存失敗，請稍後再試', 'error');
        setSaving(false);
        return;
      }
      toast(`已匯入 ${validRows.length} 筆資產`);
    } else {
      const validRows = validRowsOf(parseResult as ParseResult<ParsedCashflow>);
      const { fixed, oneTime } = splitImportedCashflow(validRows, importType);
      if (fixed.length > 0) {
        setCashflowTemplate(prev => ({ ...prev, [importType]: [...prev[importType], ...fixed.map(r => ({ ...r, id: genId() }))] }));
        setMonthlyRecords(prev => addFixedToMonth(prev, currentMonthKey, cashflowTemplate, importType, fixed, genId));
      }
      if (oneTime.length > 0) setAnnualEntries(prev => [...prev, ...oneTime.map(e => ({ ...e, id: genId() }))]);
      const parts = [fixed.length && `每月固定 ${fixed.length} 筆`, oneTime.length && `單月 ${oneTime.length} 筆`].filter(Boolean);
      toast(`已匯入 ${validRows.length} 筆${importType === 'income' ? '收入' : '支出'}（${parts.join('、')}）`);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div role="dialog" aria-modal="true" aria-label="匯入 CSV / Excel" className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-base font-bold text-gray-900">匯入 CSV / Excel</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              步驟 {step} / 3 — {step === 1 ? '選擇類型' : step === 2 ? '上傳檔案' : '確認匯入'}
            </p>
          </div>
          <button aria-label="關閉" title="關閉" onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          {step === 1 && (
            <Step1TypeSelect
              selected={importType}
              onSelect={t => {
                setImportType(t);
                setParseResult(null);
                setParseError(null);
                setStep(2);
              }}
            />
          )}
          {step === 2 && importType && (
            <>
              {parseError && (
                <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  {parseError}
                </div>
              )}
              <Step2Upload
                importType={importType}
                onParsed={r => { setParseResult(r); setParseError(null); setStep(3); }}
                onError={msg => setParseError(msg)}
              />
            </>
          )}
          {step === 3 && importType && parseResult && (
            <Step3Preview importType={importType} result={parseResult} onConfirm={() => { void handleConfirm(); }} />
          )}
        </div>

        {/* Back nav */}
        {step > 1 && (
          <div className="px-6 pb-5">
            <button
              onClick={() => setStep(prev => (prev - 1) as 1 | 2 | 3)}
              className={secondaryButton}
            >
              ← 上一步
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
