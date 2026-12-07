"use client";

import { useRef, useState } from 'react';
import { Download, Upload, AlertTriangle } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { ImportModal } from './ImportModal';
import { useBackup } from '../hooks/useBackup';
import { ConfirmDialog } from './ConfirmDialog';
import { isBackupLike } from '../lib/backup';

export function DataManager() {
  const { exportBackup, importBackup } = useBackup();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  // 待確認的備份內容:匯入會覆蓋所有資料,先確認再套用
  const [pendingBackup, setPendingBackup] = useState<Record<string, unknown> | null>(null);

  const handleExport = () => {
    void exportBackup().then(() => toast('資料已匯出'));
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data: unknown = JSON.parse(ev.target?.result as string);
        if (!isBackupLike(data)) {
          toast('無效的備份檔案', 'error');
          return;
        }
        setPendingBackup(data);
      } catch {
        toast('匯入失敗：檔案格式不正確', 'error');
      } finally {
        if (fileRef.current) fileRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const confirmImport = async () => {
    const data = pendingBackup;
    setPendingBackup(null);
    if (!data) return;
    setImporting(true);
    try {
      const { hasCloudFailure } = await importBackup(data);
      if (hasCloudFailure) toast('資料已匯入，但雲端同步的部分失敗，請稍後再試', 'error');
      else toast('資料匯入成功');
    } catch {
      toast('匯入備份失敗，請稍後再試', 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <>
      {pendingBackup && (
        <ConfirmDialog
          message="匯入備份將覆蓋目前所有資料（資產、負債、股票、貸款、收支等），此操作無法還原。確定要繼續嗎？"
          onConfirm={() => { void confirmImport(); }}
          onCancel={() => setPendingBackup(null)}
        />
      )}
      <div className="flex items-center gap-2">
        <button
          onClick={handleExport}
          title="匯出資料"
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">匯出</span>
        </button>
        <button
          onClick={() => fileRef.current?.click()}
          title="JSON 備份匯入"
          disabled={importing}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">備份匯入</span>
        </button>
        <button
          onClick={() => setShowImportModal(true)}
          title="CSV / Excel 批量匯入"
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-lg hover:bg-indigo-100 transition-colors"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">匯入</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json"
          onChange={handleImport}
          className="hidden"
        />
      </div>
      {showImportModal && <ImportModal onClose={() => setShowImportModal(false)} />}
    </>
  );
}
