import Link from 'next/link';

/**
 * 放在 Google 登入按鈕旁:登入的好處、資料去向與合併規則(與 ImportPromptModal 的實際行為一致),
 * 以及登入即同意條款(個資法告知與同意)。
 * 手機側欄收起時只是移到畫面外,連結仍會被預先載入;法律頁很少人點,不預先下載。
 */
export function SignInConsentNote({ className = '' }: { className?: string }) {
  return (
    <div className={className}>
      <p className="text-xs leading-snug text-gray-600">
        登入後手機、電腦都能同步，資料存在雲端（美國機房）。帳號是空的時會問你要不要帶入這台裝置的資料；帳號已有資料則不會合併。
      </p>
      <p className="mt-1 text-[11px] leading-snug text-gray-400">
        登入即表示您同意
        <Link href="/terms" prefetch={false} className="text-indigo-500 hover:underline mx-0.5">服務條款</Link>
        與
        <Link href="/privacy" prefetch={false} className="text-indigo-500 hover:underline mx-0.5">隱私權政策</Link>
        。
      </p>
    </div>
  );
}
