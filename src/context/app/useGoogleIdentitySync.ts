"use client";

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useSettingsContext } from '../SettingsContext';
import { useRepositories } from '../RepositoryContext';

/**
 * 登入 Google 後,姓名/Email 全站一律以 Google 帳號為準(不依賴使用者是否造訪過設定頁);
 * 登出後 Google 帶入的資料不留存——還原成登入前本機 localStorage 原有的值(沒有就清空)。
 */
export function useGoogleIdentitySync(): void {
  const { userName, userEmail, setUserName, setUserEmail } = useSettingsContext();
  const { sessionStatus } = useRepositories();
  const { data: session } = useSession();

  const prevSessionStatusRef = useRef(sessionStatus);
  const preLoginNameRef = useRef<string | null>(null);
  const preLoginEmailRef = useRef<string | null>(null);

  useEffect(() => {
    const prevSessionStatus = prevSessionStatusRef.current;
    prevSessionStatusRef.current = sessionStatus;

    if (sessionStatus === 'authenticated' && session) {
      // 只在「這次登入」第一次同步前記錄本機原有值,之後的重跑(因 userName 已被同步而觸發)不再覆蓋
      if (preLoginNameRef.current === null) preLoginNameRef.current = userName;
      if (preLoginEmailRef.current === null) preLoginEmailRef.current = userEmail;

      const googleName = session.user?.name ?? '';
      const googleEmail = session.user?.email ?? '';
      if (googleName && googleName !== userName) setUserName(googleName);
      if (googleEmail && googleEmail !== userEmail) setUserEmail(googleEmail);
      return;
    }

    if (prevSessionStatus === 'authenticated' && sessionStatus === 'unauthenticated') {
      setUserName(preLoginNameRef.current ?? '');
      setUserEmail(preLoginEmailRef.current ?? '');
      preLoginNameRef.current = null;
      preLoginEmailRef.current = null;
    }
  }, [sessionStatus, session, userName, userEmail, setUserName, setUserEmail]);
}
