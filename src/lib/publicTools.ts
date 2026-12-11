/** 免登入的公開工具頁:頁首、頁尾、sitemap 共用這份清單。新增工具頁時在這裡加一筆 */
export const PUBLIC_TOOLS = [
  { href: '/tools/pledge', title: '股票質押維持率試算', short: '質押維持率' },
  { href: '/tools/dividend-tax', title: '股利所得稅與健保補充保費試算', short: '股利稅費' },
] as const;
