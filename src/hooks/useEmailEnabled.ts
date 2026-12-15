"use client";

import { useSession } from 'next-auth/react';

/**
 * 目前登入者是否開放 Email 功能(報表、提醒信)。
 * 由伺服器依 EMAIL_ALLOWED_RECIPIENTS 白名單判斷並放進 session;未登入或不在名單一律 false,
 * 此時所有 Email 相關功能與說明都隱藏。
 */
export function useEmailEnabled(): boolean {
  const { data } = useSession();
  return (data?.user as { emailEnabled?: boolean } | undefined)?.emailEnabled === true;
}
