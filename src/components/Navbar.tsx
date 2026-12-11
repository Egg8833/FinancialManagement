"use client";

import { useState, useEffect } from 'react';
import { Eye, EyeOff, Menu } from 'lucide-react';
import { NAV_LINKS, OPEN_NAV_EVENT, isNavActive } from './navLinks';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useDataActions } from '../context/AppContext';
import { ConfirmDialog } from './ConfirmDialog';
import { BrandLogo } from './BrandLogo';
import { ThemeToggleButton } from './ThemeToggle';
import { UserMenu } from './nav/UserMenu';
import { MobileDrawer } from './nav/MobileDrawer';

interface NavbarProps {
  showValues: boolean;
  onToggleValues: () => void;
}

export function Navbar({ showValues, onToggleValues }: NavbarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const { clearAllData } = useDataActions();

  // 手機底部列「更多」按鈕
  useEffect(() => {
    const open = () => setMobileOpen(true);
    window.addEventListener(OPEN_NAV_EVENT, open);
    return () => window.removeEventListener(OPEN_NAV_EVENT, open);
  }, []);

  // 路由切換時自動關閉選單
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const navClass = (path: string, variant: 'desktop' | 'icon') => {
    const isActive = isNavActive(pathname, path);
    if (variant === 'desktop') {
      return `flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
        isActive ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
      }`;
    }
    return `flex items-center justify-center p-2 rounded-lg transition-colors ${
      isActive ? 'bg-indigo-50 text-indigo-700' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'
    }`;
  };

  return (
    <>
      <nav className="hidden md:block bg-white border-b border-gray-200 sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center">

            {/* 左：Logo */}
            <div className="flex items-center gap-2.5 shrink-0">
              <BrandLogo className="w-9 h-9" />
              <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-violet-600">
                資產羅盤
              </span>
            </div>

            {/* 中：導覽（佔滿剩餘空間，flex-1 + justify-center） */}
            <div className="flex-1 flex justify-center">
              {/* 平板：icon only，md ~ lg */}
              <div className="hidden md:flex lg:hidden items-center gap-0.5">
                {NAV_LINKS.map(({ href, label, Icon }) => (
                  <Link key={href} href={href} title={label} className={navClass(href, 'icon')}>
                    <Icon className="w-5 h-5" />
                  </Link>
                ))}
              </div>

              {/* 桌機：icon + label，lg+ */}
              <div className="hidden lg:flex items-center gap-0.5">
                {NAV_LINKS.map(({ href, label, Icon }) => (
                  <Link key={href} href={href} className={navClass(href, 'desktop')}>
                    <Icon className="w-4 h-4" />
                    {label}
                  </Link>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggleButton />
              <button
                onClick={onToggleValues}
                className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 rounded-full text-sm font-medium hover:bg-gray-200 transition-colors text-gray-600"
              >
                {showValues ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span className="hidden lg:inline">{showValues ? '隱藏金額' : '顯示金額'}</span>
              </button>


              <UserMenu onRequestClear={() => setShowClearConfirm(true)} />
            </div>

          </div>
        </div>
      </nav>

      {/* 手機頂欄:Logo + 主題/隱私切換 + 選單(桌機導覽列在手機隱藏) */}
      <div className="md:hidden sticky top-0 z-30 bg-white border-b border-gray-200 no-print">
        <div className="flex items-center h-12 px-4">
          <div className="flex items-center gap-2">
            <BrandLogo className="w-7 h-7" />
            <span className="font-bold text-gray-900">資產羅盤</span>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <ThemeToggleButton />
            <button
              onClick={onToggleValues}
              aria-label={showValues ? '隱藏金額' : '顯示金額'}
              className="flex items-center justify-center p-2 bg-gray-100 rounded-full text-gray-600 hover:bg-gray-200 transition-colors"
            >
              {showValues ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setMobileOpen(o => !o)}
              className="p-2 rounded-lg text-gray-600 hover:bg-gray-100 transition-colors"
              aria-label="開啟導覽選單"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      <MobileDrawer
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
        showValues={showValues}
        onToggleValues={onToggleValues}
        onRequestClear={() => setShowClearConfirm(true)}
      />

      {showClearConfirm && (
        <ConfirmDialog
          message="會刪除所有資產、負債、收支、持股與目標，而且無法復原。建議先到「資料 → 下載備份」留一份。"
          confirmLabel="清除所有資料"
          onConfirm={() => { clearAllData(); setShowClearConfirm(false); }}
          onCancel={() => setShowClearConfirm(false)}
        />
      )}
    </>
  );
}
