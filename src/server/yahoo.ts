import YahooFinance from 'yahoo-finance2';

/** 全站共用的 Yahoo Finance 用戶端(報價、歷史價格、除息資料) */
export const yf = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });
