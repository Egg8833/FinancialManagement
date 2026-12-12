import Link from 'next/link';

/**
 * 放在 Google 登入按鈕旁:登入即同意條款(個資法告知與同意)。
 * 手機側欄收起時只是移到畫面外,連結仍會被預先載入;法律頁很少人點,不預先下載。
 */
export function SignInConsentNote({ className = '' }: { className?: string }) {
  return (
    <p className={`text-[11px] leading-snug text-gray-400 ${className}`}>
      登入即表示您同意
      <Link href="/terms" prefetch={false} className="text-indigo-500 hover:underline mx-0.5">服務條款</Link>
      與
      <Link href="/privacy" prefetch={false} className="text-indigo-500 hover:underline mx-0.5">隱私權政策</Link>
      ，財務資料將儲存於雲端（美國）。
    </p>
  );
}
