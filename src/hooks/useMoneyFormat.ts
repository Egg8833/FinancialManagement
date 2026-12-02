"use client";

import { useMemo } from 'react';
import { useSettingsContext } from '../context/SettingsContext';
import { makeMoneyFormat, type MoneyFormat } from '../lib/moneyFormat';

/** 依「隱藏金額」開關回傳格式化函式;隱藏時所有金額、股數顯示 **** */
export function useMoneyFormat(): MoneyFormat {
  const { showValues } = useSettingsContext();
  return useMemo(() => makeMoneyFormat(showValues), [showValues]);
}
