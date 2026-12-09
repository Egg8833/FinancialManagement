import { SectionHint } from './SectionHint';

/** 總覽頁「資產分佈」標題旁的說明 */
export function AssetsSectionHint() {
  return (
    <SectionHint title="資產分佈">
      <ul className="list-disc pl-4 space-y-1">
        <li>把你擁有的東西依「類別」整理，每個類別底下可新增多個項目（例如：薪轉帳戶、定存）。</li>
        <li>點項目上的編輯圖示即可修改名稱或金額；拖曳可調整順序。</li>
        <li><b>投資</b>類別會自動加上「股票」頁的持股市值。</li>
        <li>活存、定存、理財等有利息的項目可填<b>年利率</b>，每月利息會自動計入收支頁的收入；外幣存款可選幣別，依每日匯率換算台幣。</li>
        <li>需要其他分類（如保險、退休金）可按右側「新增大類」。</li>
      </ul>
    </SectionHint>
  );
}

/** 總覽頁「負債明細」標題旁的說明 */
export function LiabilitiesSectionHint() {
  return (
    <SectionHint title="負債明細">
      <ul className="list-disc pl-4 space-y-1">
        <li>填入所有還沒還完的錢：房貸、車貸、信用卡未繳款、親友借款等。</li>
        <li>「負債」頁的分期貸款與質押借款會自動列入，不需重複填寫。</li>
        <li><b>淨資產 = 總資產 − 總負債</b>，是衡量財務狀況最重要的數字。</li>
      </ul>
    </SectionHint>
  );
}
