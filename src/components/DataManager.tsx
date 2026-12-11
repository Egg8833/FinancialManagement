"use client";

import { useEffect, useRef, useState } from 'react';
import { Download, Upload, RotateCcw, Mail, ChevronDown, Database } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { ImportModal } from './ImportModal';
import { useBackup } from '../hooks/useBackup';
import { ConfirmDialog } from './ConfirmDialog';
import { isBackupLike } from '../lib/backup';
import { EmailReportSender } from './EmailReportSender';

/** 頂部「資料」選單:下載備份、還原備份、匯入 CSV/Excel、寄送報表 */
export function DataManager() {
  const { exportBackup, importBackup, ready } = useBackup();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  // 待確認的備份內容:匯入會覆蓋所有資料,先確認再套用
  const [pendingBackup, setPendingBackup] = useState<Record<string, unknown> | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const pick = (fn: () => void) => () => { setMenuOpen(false); fn(); };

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
      <div className="relative" ref={menuRef}>
        <button
          onClick={() => setMenuOpen(o => !o)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          disabled={importing}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
        >
          <Database className="w-3.5 h-3.5" />
          資料
          <ChevronDown className="w-3 h-3" />
        </button>
        {menuOpen && (
          <div role="menu" className="absolute right-0 mt-1 w-60 bg-white border border-gray-200 rounded-xl shadow-lg py-1 z-40">
            <MenuItem icon={<Download className="w-4 h-4" />} label="下載備份" hint={ready ? '把所有資料存成 JSON 檔' : LOADING_HINT} disabled={!ready} onClick={pick(handleExport)} />
            <MenuItem icon={<RotateCcw className="w-4 h-4" />} label="從備份還原" hint={ready ? '會覆蓋目前所有資料' : LOADING_HINT} disabled={!ready} onClick={pick(() => fileRef.current?.click())} />
            <MenuItem icon={<Upload className="w-4 h-4" />} label="匯入 CSV / Excel" hint={ready ? '批次新增資產、股票、收支' : LOADING_HINT} disabled={!ready} onClick={pick(() => setShowImportModal(true))} />
            <div className="border-t border-gray-100 my-1" />
            <MenuItem icon={<Mail className="w-4 h-4" />} label="寄送資產報表" hint="寄到登入帳號的 Email" onClick={pick(() => setShowReport(true))} />
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".json"
          onChange={handleImport}
          className="hidden"
        />
      </div>
      {showReport && <EmailReportSender onClose={() => setShowReport(false)} />}
      {showImportModal && <ImportModal onClose={() => setShowImportModal(false)} />}
    </>
  );
}

const LOADING_HINT = '雲端資料載入中，請稍候';

function MenuItem({ icon, label, hint, onClick, disabled }: { icon: React.ReactNode; label: string; hint: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button role="menuitem" onClick={onClick} disabled={disabled} className="w-full flex items-start gap-2.5 px-4 py-2 text-left hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
      <span className="mt-0.5 text-gray-500">{icon}</span>
      <span>
        <span className="block text-sm text-gray-800">{label}</span>
        <span className="block text-[11px] text-gray-400">{hint}</span>
      </span>
    </button>
  );
}
