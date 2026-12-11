import {
  PLEDGE_CALL_RATIO, PLEDGE_WARN_RATIO, collateralForTargetRatio, repaymentForTargetRatio, simulatePledge, type PledgeSimResult,
} from './pledgeCalc';
import { LOT_SIZE } from './stockUtils';

/** 公開的質押維持率試算頁(/tools/pledge)用的計算;門檻與公式沿用 pledgeCalc */

export type PledgeToolHolding = { symbol: string; lots: number; price: number };
export type PledgeToolInput = { holdings: PledgeToolHolding[]; borrow: number; ratePct: number };

export type PledgeToolResult = {
  collateral: number;
  now: PledgeSimResult;
  /** 擔保品還能跌幾 % 才到追繳線;已低於追繳線為 0 */
  dropPctToCall: number;
  /** 跌到追繳線時各檔的股價(假設所有擔保品跌幅相同),順序同 holdings;已低於追繳線為空陣列 */
  callPrices: number[];
  monthlyInterest: number;
  /** 回到警戒線需還款/補繳的金額(二選一);已達標為 0 */
  repayToWarn: number;
  collateralToWarn: number;
  scenarios: { dropPct: number; sim: PledgeSimResult }[];
};

export const DROP_SCENARIOS = [10, 20, 30, 40, 50];

export function pledgeToolResult({ holdings, borrow, ratePct }: PledgeToolInput): PledgeToolResult | null {
  const collateral = holdings.reduce((s, h) => s + h.lots * LOT_SIZE * h.price, 0);
  if (!(collateral > 0) || !(borrow > 0)) return null;
  const remaining = (borrow * PLEDGE_CALL_RATIO) / 100 / collateral;
  const canDrop = remaining < 1;
  return {
    collateral,
    now: simulatePledge(collateral, borrow),
    dropPctToCall: canDrop ? (1 - remaining) * 100 : 0,
    callPrices: canDrop ? holdings.map(h => h.price * remaining) : [],
    monthlyInterest: (borrow * ratePct) / 100 / 12,
    repayToWarn: repaymentForTargetRatio(collateral, borrow, PLEDGE_WARN_RATIO),
    collateralToWarn: collateralForTargetRatio(collateral, borrow, PLEDGE_WARN_RATIO),
    scenarios: DROP_SCENARIOS.map(dropPct => ({ dropPct, sim: simulatePledge(collateral, borrow, { dropPct }) })),
  };
}
