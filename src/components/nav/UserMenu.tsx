"use client";

import { useState, useEffect, useRef } from 'react';
import { signInWithGoogle } from '../../lib/googleSignIn';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { Trash2, Settings, Cloud, LogOut, CalendarRange, UserRound } from 'lucide-react';
import { signOutAndClear } from '../../lib/signOutAndClear';
import { useEscape } from '../../hooks/useEscape';
import { useSettingsContext } from '../../context/SettingsContext';
import { GoogleIcon } from '../icons/GoogleIcon';
import { SignInConsentNote } from '../SignInConsentNote';

/** 桌機/平板導覽列右側的使用者選單:頭像 + 下拉(設定、年度回顧、清除資料、登入/登出) */
export function UserMenu({ onRequestClear }: { onRequestClear: () => void }) {
  const [assetMenuOpen, setAssetMenuOpen] = useState(false);
  const assetMenuRef = useRef<HTMLDivElement>(null);
  useEscape(() => setAssetMenuOpen(false), assetMenuOpen);
  const { userName } = useSettingsContext();
  const { data: session, status: sessionStatus } = useSession();
  const isGoogleLinked = sessionStatus === 'authenticated' && !!session;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (assetMenuRef.current && !assetMenuRef.current.contains(e.target as Node)) {
        setAssetMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="hidden md:block relative pl-3 border-l border-gray-200" ref={assetMenuRef}>
      <button
        onClick={() => setAssetMenuOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={assetMenuOpen}
        aria-label="使用者選單"
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-gray-100 transition-colors"
      >
        {isGoogleLinked && session.user?.image ? (
          <img
            src={session.user.image}
            alt="頭像"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full shrink-0"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-sm shrink-0">
            {userName ? userName.charAt(0).toUpperCase() : <UserRound className="w-4 h-4" aria-hidden />}
          </div>
        )}
        {/* 名字只在桌機顯示 */}
        <span className="hidden xl:inline text-sm font-medium whitespace-nowrap">{userName || '我的資產庫'}</span>
      </button>
      {assetMenuOpen && (
        <div role="menu" className="absolute right-0 mt-1 w-64 bg-white border border-gray-200 rounded-xl shadow-lg py-1 z-50">
          {isGoogleLinked && (
            <div className="px-4 py-2.5 border-b border-gray-100">
              <div className="flex items-center gap-1 text-xs text-emerald-600">
                <Cloud className="w-3 h-3" />雲端同步中
              </div>
              <div className="text-sm text-gray-600 truncate mt-0.5">{session.user?.email}</div>
            </div>
          )}
          <Link
            href="/settings"
            onClick={() => setAssetMenuOpen(false)}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Settings className="w-4 h-4" />
            設定
          </Link>
          <Link
            href="/review"
            onClick={() => setAssetMenuOpen(false)}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <CalendarRange className="w-4 h-4" />
            年度回顧
          </Link>
          <div className="border-t border-gray-100 my-1"></div>
          <button
            onClick={() => { setAssetMenuOpen(false); onRequestClear(); }}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            清除所有資料
          </button>
          <div className="border-t border-gray-100 my-1"></div>
          {isGoogleLinked ? (
            <button
              onClick={() => { setAssetMenuOpen(false); void signOutAndClear(); }}
              className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              登出
            </button>
          ) : (
            <>
              <button
                onClick={() => { setAssetMenuOpen(false); signInWithGoogle(); }}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-indigo-600 hover:bg-indigo-50 transition-colors"
              >
                <GoogleIcon className="w-4 h-4" />
                登入 Google 帳號
              </button>
              <SignInConsentNote className="px-4 pb-2" />
            </>
          )}
        </div>
      )}
    </div>
  );
}
