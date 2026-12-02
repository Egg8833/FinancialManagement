/** Yahoo chart() 回傳的單日報價(只列出用到的欄位) */
export interface ChartQuote {
  date: Date;
  close?: number | null;
  adjclose?: number | null;
}

/**
 * 轉成走勢圖用的 { date, close }。Yahoo 偶有個別交易日(常見為當天尚未收盤)
 * 收盤價為 null;略過這些天,而不是整段丟錯(historical() 遇到就會 throw)。
 */
export function toHistoryPoints(quotes: ChartQuote[]): { date: string; close: number }[] {
  return quotes.flatMap(q => {
    const close = q.adjclose ?? q.close;
    if (close == null || !Number.isFinite(close)) return [];
    return [{ date: q.date.toISOString().slice(0, 10), close }];
  });
}
