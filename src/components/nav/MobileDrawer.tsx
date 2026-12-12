"use client";

import { useEffect } from 'react';
import { signInWithGoogle } from '../../lib/googleSignIn';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Eye, EyeOff, X, Trash2, Settings, Cloud, LogOut, CalendarRange } from 'lucide-react';
import { useEscape } from '../../hooks/useEscape';
import { signOutAndClear } from '../../lib/signOutAndClear';
import { NAV_LINKS, isNavActive } from '../navLinks';
import { GoogleIcon } from '../icons/GoogleIcon';
import { BrandLogo } from '../BrandLogo';
import { SignInConsentNote } from '../SignInConsentNote';

interface MobileDrawerProps {
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  showValues: boolean;
  onToggleValues: () => void;
  onRequestClear: () => void;
}

/** 手機右側滑出的導覽側欄(含遮罩);開啟時鎖定 body 捲動 */
export function MobileDrawer({ mobileOpen, setMobileOpen, showValues, onToggleValues, onRequestClear }: MobileDrawerProps) {
  const pathname = usePathname();
  useEscape(() => setMobileOpen(false), mobileOpen);
  const { data: session, status: sessionStatus } = useSession();
  const isGoogleLinked = sessionStatus === 'authenticated' && !!session;

  // 鎖定 body scroll
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const linkClass = (href: string) =>
    `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
      isNavActive(pathname, href) ? 'bg-indigo-50 text-indigo-700' : 'text-gray-700 hover:bg-gray-100'
    }`;

  return (
    <>
    {/* 手機側欄遮罩 */}
    {mobileOpen && (
      <div
        className="fixed inset-0 z-40 bg-black/40 md:hidden"
        onClick={() => setMobileOpen(false)}
      />
    )}

    {/* 手機側欄 */}
    <div
      className={`fixed top-0 right-0 h-full w-72 bg-white z-50 shadow-2xl transform transition-transform duration-300 ease-in-out md:hidden flex flex-col ${mobileOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      // 收起時只是移到畫面外:設為 inert,避免 Tab 鍵與螢幕閱讀器仍能選到裡面的按鈕
      inert={!mobileOpen}
    >
      {/* 側欄 header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <BrandLogo className="w-7 h-7" />
          <span className="font-bold text-gray-900">資產羅盤</span>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"
          aria-label="關閉選單"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 導覽連結 */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_LINKS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} className={linkClass(href)}>
            <Icon className="w-5 h-5 flex-shrink-0" />
            {label}
          </Link>
        ))}
      </nav>

      {/* 底部 */}
      <div className="px-5 py-4 border-t border-gray-100 space-y-1">
        {isGoogleLinked && (
          <div className="px-4 py-2 mb-1">
            <div className="flex items-center gap-1 text-xs text-emerald-600">
              <Cloud className="w-3 h-3" />雲端同步中
            </div>
            <div className="text-sm text-gray-600 truncate mt-0.5">{session.user?.email}</div>
          </div>
        )}
        <Link
          href="/settings"
          onClick={() => setMobileOpen(false)}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors"
        >
          <Settings className="w-5 h-5" />
          設定
        </Link>
        <Link
          href="/review"
          onClick={() => setMobileOpen(false)}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors"
        >
          <CalendarRange className="w-5 h-5" />
          年度回顧
        </Link>
        <button
          onClick={() => { onToggleValues(); setMobileOpen(false); }}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors"
        >
          {showValues ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          {showValues ? '隱藏所有金額' : '顯示所有金額'}
        </button>
        <button
          onClick={() => { setMobileOpen(false); onRequestClear(); }}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors"
        >
          <Trash2 className="w-5 h-5" />
          清除所有資料
        </button>
        {isGoogleLinked ? (
          <button
            onClick={() => { setMobileOpen(false); void signOutAndClear(); }}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            登出
          </button>
        ) : (
          <>
            <button
              onClick={() => { setMobileOpen(false); signInWithGoogle(); }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-indigo-600 hover:bg-indigo-50 transition-colors"
            >
              <GoogleIcon className="w-5 h-5" />
              登入 Google 帳號
            </button>
            <SignInConsentNote className="px-4" />
          </>
        )}
      </div>
    </div>
    </>
  );
}
