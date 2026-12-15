"use client";

import { useEffect, useRef, useState } from 'react';
import { Download, Upload, RotateCcw, Mail, ChevronDown, Database } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { ImportModal, EmailReportSender } from './lazyDialogs';
import { useEscape } from '../hooks/useEscape';
import { useBackup } from '../hooks/useBackup';
import { ConfirmDialog } from './ConfirmDialog';
import { isBackupLike } from '../lib/backup';
import { useEmailEnabled } from '../hooks/useEmailEnabled';

/** 頂部「資料」選單:下載備份、還原備份、匯入 CSV/Excel、寄送報表(僅 Email 白名單) */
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
  const emailEnabled = useEmailEnabled();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);
  useEscape(() => setMenuOpen(false), menuOpen);

  const pick = (fn: () => void) => () => { setMenuOpen(false); fn(); };

  const handleExport = () => {
    void exportBackup().then(() => toast('備份已下載'));
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data: unknown = JSON.parse(ev.target?.result as string);
        if (!isBackupLike(data)) {
          toast('這個檔案不是備份檔，請選擇從本站下載的 JSON 檔', 'error');
          return;
        }
        setPendingBackup(data);
      } catch {
        toast('這個檔案不是備份檔，請選擇從本站下載的 JSON 檔', 'error');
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
      if (hasCloudFailure) toast('備份已還原，但雲端同步的部分失敗，請稍後再試', 'error');
      else toast('已還原備份');
    } catch {
      toast('還原備份失敗，請稍後再試', 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <>
      {pendingBackup && (
        <ConfirmDialog
          message="會用備份檔的內容覆蓋目前所有資料。為了安全，會先下載一份目前的資料，選錯檔案時可以用它還原。"
          confirmLabel="還原並覆蓋"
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
            {emailEnabled && (
              <>
                <div className="border-t border-gray-100 my-1" />
                <MenuItem icon={<Mail className="w-4 h-4" />} label="寄送資產報表" hint="寄到登入帳號的 Email" onClick={pick(() => setShowReport(true))} />
              </>
            )}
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
      {emailEnabled && showReport && <EmailReportSender onClose={() => setShowReport(false)} />}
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
