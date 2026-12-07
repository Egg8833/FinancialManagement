'use client';

import { useState } from 'react';
import { Plus, Check, X, Target } from 'lucide-react';
import { useGoals, usePortfolioSummary } from '../context/AppContext';
import { useAssetContext } from '../context/AssetContext';
import { useSettingsContext } from '../context/SettingsContext';
import type { FinancialGoal } from '../types';
import { useToast } from '../context/ToastContext';
import { resolveCurrentAmount } from '../lib/goalUtils';
import { formatCurrency } from '../lib/utils';
import { removeById, restoreInto } from '../lib/undo';
import { GOAL_TEMPLATES, type GoalTemplate } from '../lib/demoData';
import { GOAL_ICON_LABELS, COLOR_OPTIONS } from './goals/goalMeta';
import { LinkPicker, useStockValues, type Links } from './goals/LinkPicker';
import { GoalCard } from './goals/GoalCard';

export function FinancialGoals() {
  const { showValues } = useSettingsContext();
  const { assets } = useAssetContext();
  const { avgMonthlyExpense: totalMonthlyExpense, netWorth } = usePortfolioSummary();
  const { goals, setGoals } = useGoals();
  const { toast, undoToast } = useToast();
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newCurrent, setNewCurrent] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [newIcon, setNewIcon] = useState<FinancialGoal['icon']>('other');
  const [newColor, setNewColor] = useState('#6366f1');
  const [newLinks, setNewLinks] = useState<Links>({ assetIds: [], stockIds: [] });
  const newHasLinks = newLinks.assetIds.length + newLinks.stockIds.length > 0;
  const { stocks, stockValues } = useStockValues();

  const handleAdd = () => {
    if (!newName.trim() || !newTarget) return;
    const goal: FinancialGoal = {
      id: `goal-${Date.now()}`,
      name: newName.trim(),
      targetAmount: Number(newTarget) || 0,
      currentAmount: newHasLinks ? 0 : Number(newCurrent) || 0,
      deadline: newDeadline || undefined,
      color: newColor,
      icon: newIcon,
      linkedAssetItemIds: newLinks.assetIds.length ? newLinks.assetIds : undefined,
      linkedStockIds: newLinks.stockIds.length ? newLinks.stockIds : undefined,
    };
    setGoals(prev => [...prev, goal]);
    toast('已新增財務目標');
    setNewName(''); setNewTarget(''); setNewCurrent(''); setNewDeadline('');
    setNewIcon('other'); setNewColor('#6366f1'); setNewLinks({ assetIds: [], stockIds: [] });
    setIsAdding(false);
  };

  const handleAddTemplate = (t: GoalTemplate) => {
    const goal: FinancialGoal = {
      id: `goal-${Date.now()}`,
      name: t.name,
      targetAmount: t.suggestTarget(totalMonthlyExpense),
      currentAmount: 0,
      color: t.color,
      icon: t.icon,
    };
    setGoals(prev => [...prev, goal]);
    toast(`已建立「${t.name}」，可點鉛筆圖示調整金額或連結資產、持股`);
  };

  const handleUpdate = (id: string, updated: FinancialGoal) => {
    setGoals(prev => prev.map(g => g.id === id ? updated : g));
    toast('已更新目標');
  };

  const handleDelete = (id: string) => {
    const { removed, index } = removeById(goals, id);
    if (!removed) return;
    setGoals(prev => prev.filter(g => g.id !== id));
    undoToast(`已刪除目標「${removed.name}」`, () => setGoals(prev => restoreInto(prev, removed, index)));
  };

  const amountOf = (g: FinancialGoal) => resolveCurrentAmount(g, assets, stockValues, netWorth);
  // 淨資產目標已涵蓋其他目標的存款,不列入整體進度(避免重複計算)
  const savingGoals = goals.filter(g => !g.trackNetWorth);
  const totalGoalAmount = savingGoals.reduce((s, g) => s + g.targetAmount, 0);
  // 每個目標最多計到目標金額,避免單一目標超額讓整體進度超過 100%
  const totalCurrentAmount = savingGoals.reduce((s, g) => s + Math.min(Math.max(0, amountOf(g)), g.targetAmount), 0);
  const overallProgress = totalGoalAmount > 0 ? (totalCurrentAmount / totalGoalAmount) * 100 : 0;

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-bold text-gray-900">財務目標</h3>
          {goals.length > 0 && (
            <p className="text-xs text-gray-400 mt-0.5">
              整體進度 {overallProgress.toFixed(0)}%・{goals.filter(g => amountOf(g) >= g.targetAmount).length}/{goals.length} 項達成
            </p>
          )}
        </div>
        <button
          onClick={() => setIsAdding(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors"
        >
          <Plus className="w-4 h-4" /> 新增目標
        </button>
      </div>

      {isAdding && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 mb-4 space-y-3">
          <p className="text-sm font-bold text-indigo-700">新增財務目標</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="目標名稱 *"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              className="border border-indigo-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
              autoFocus
            />
            <input
              type="number"
              placeholder="目標金額 *"
              value={newTarget}
              onChange={e => setNewTarget(e.target.value)}
              className="border border-indigo-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
            />
            {newHasLinks ? (
              <div className="border border-indigo-200 rounded-lg px-3 py-2 text-sm bg-indigo-50 text-indigo-700 font-medium">
                {showValues
                  ? `${formatCurrency(resolveCurrentAmount({ currentAmount: 0, linkedAssetItemIds: newLinks.assetIds, linkedStockIds: newLinks.stockIds }, assets, stockValues), true)}（連結自動計算）`
                  : '****'}
              </div>
            ) : (
              <input
                type="number"
                placeholder="目前已存（選填）"
                value={newCurrent}
                onChange={e => setNewCurrent(e.target.value)}
                className="border border-indigo-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
              />
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 mb-1 block">目標日期（選填）</label>
              <input
                type="date"
                value={newDeadline}
                onChange={e => setNewDeadline(e.target.value)}
                className="w-full border border-indigo-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">顏色</label>
              <div className="flex gap-2">
                {COLOR_OPTIONS.map(c => (
                  <button
                    key={c.value}
                    onClick={() => setNewColor(c.value)}
                    style={{ backgroundColor: c.value }}
                    className={`w-6 h-6 rounded-full transition-transform ${newColor === c.value ? 'scale-125 ring-2 ring-offset-1 ring-gray-400' : ''}`}
                  />
                ))}
              </div>
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500 mb-1 block">連結資產或持股（選填，進度自動更新）</label>
            <LinkPicker
              assets={assets} stocks={stocks} stockValues={stockValues} goals={goals}
              links={newLinks} onChange={setNewLinks} showValues={showValues}
              className="border-indigo-200 max-h-40"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500 mb-1.5 block">類型</label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(GOAL_ICON_LABELS) as FinancialGoal['icon'][]).map(k => (
                <button
                  key={k}
                  onClick={() => setNewIcon(k)}
                  className={`px-2 py-1 rounded-lg text-xs border transition-colors ${newIcon === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-300'}`}
                >
                  {GOAL_ICON_LABELS[k]}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button onClick={handleAdd} className="flex items-center gap-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700">
              <Check className="w-4 h-4" /> 新增
            </button>
            <button aria-label="取消" title="取消" onClick={() => { setNewLinks({ assetIds: [], stockIds: [] }); setIsAdding(false); }} className="flex items-center gap-1 px-3 py-2 bg-white text-gray-500 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {goals.length === 0 && !isAdding && (
        <div className="bg-white border border-dashed border-gray-200 rounded-2xl p-8 text-center">
          <Target className="w-8 h-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm text-gray-400 mb-1">尚無財務目標</p>
          <p className="text-xs text-gray-400">設定購屋、退休、緊急備用金等目標，追蹤存款進度</p>
          <p className="text-xs text-gray-500 mt-4 mb-2 font-medium">不知道從哪開始？點一下快速建立：</p>
          <div className="flex flex-wrap justify-center gap-2">
            {GOAL_TEMPLATES.map(t => (
              <button
                key={t.name}
                onClick={() => handleAddTemplate(t)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs text-gray-700 hover:border-indigo-300 hover:bg-indigo-50 transition-colors"
              >
                <span className="font-semibold">{t.name}</span>
                <span className="text-gray-400">・{t.hint}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {goals.map(goal => (
          <GoalCard
            key={goal.id}
            goal={goal}
            showValues={showValues}
            assets={assets}
            goals={goals}
            stocks={stocks}
            stockValues={stockValues}
            netWorth={netWorth}
            onUpdate={updated => handleUpdate(goal.id, updated)}
            onDelete={() => handleDelete(goal.id)}
          />
        ))}
      </div>
    </div>
  );
}
