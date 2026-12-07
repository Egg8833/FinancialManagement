'use client';

import { useState } from 'react';
import { Trash2, Check, X, Pencil, LineChart } from 'lucide-react';
import type { FinancialGoal } from '../../types';
import type { AssetCategory } from '../../types';
import { resolveCurrentAmount } from '../../lib/goalUtils';
import type { StockItem } from '../../types';
import { formatCurrency } from '../../lib/utils';
import { GOAL_ICONS, GOAL_ICON_LABELS, COLOR_OPTIONS, daysUntil } from './goalMeta';
import { LinkPicker, type Links } from './LinkPicker';

export function GoalCard({
  goal,
  showValues,
  assets,
  goals,
  stocks,
  stockValues,
  netWorth,
  onUpdate,
  onDelete,
}: {
  goal: FinancialGoal;
  showValues: boolean;
  assets: AssetCategory[];
  goals: FinancialGoal[];
  stocks: StockItem[];
  stockValues: Record<string, number>;
  netWorth: number;
  onUpdate: (g: FinancialGoal) => void;
  onDelete: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(goal.name);
  const [target, setTarget] = useState(String(goal.targetAmount));
  const [current, setCurrent] = useState(String(goal.currentAmount));
  const [deadline, setDeadline] = useState(goal.deadline ?? '');
  const [color, setColor] = useState(goal.color);
  const [icon, setIcon] = useState<FinancialGoal['icon']>(goal.icon);
  const initialLinks = (): Links => ({ assetIds: goal.linkedAssetItemIds ?? [], stockIds: goal.linkedStockIds ?? [] });
  const [links, setLinks] = useState<Links>(initialLinks);
  const hasEditLinks = links.assetIds.length + links.stockIds.length > 0;

  const effectiveCurrent = resolveCurrentAmount(goal, assets, stockValues, netWorth);
  const isNetWorth = !!goal.trackNetWorth;
  const progress = goal.targetAmount > 0 ? Math.min(100, (effectiveCurrent / goal.targetAmount) * 100) : 0;
  const remaining = goal.targetAmount - effectiveCurrent;
  const days = goal.deadline ? daysUntil(goal.deadline) : null;
  const monthsLeft = days !== null ? Math.ceil(days / 30) : null;
  const monthlyNeeded = monthsLeft && monthsLeft > 0 && remaining > 0 ? Math.ceil(remaining / monthsLeft) : null;

  const progressColor =
    progress >= 100 ? '#10b981' :
    progress >= 60  ? '#6366f1' :
    progress >= 30  ? '#f59e0b' : '#f43f5e';

  const IconComp = GOAL_ICONS[goal.icon];

  // 每次開始編輯都以目前資料為準
  const startEdit = () => {
    setName(goal.name);
    setTarget(String(goal.targetAmount));
    setCurrent(String(goal.currentAmount));
    setDeadline(goal.deadline ?? '');
    setColor(goal.color);
    setIcon(goal.icon);
    setLinks(initialLinks());
    setIsEditing(true);
  };

  const handleSave = () => {
    onUpdate({
      ...goal,
      name,
      targetAmount: Number(target) || 0,
      currentAmount: hasEditLinks ? goal.currentAmount : Number(current) || 0,
      deadline: deadline || undefined,
      color,
      icon,
      linkedAssetItemIds: links.assetIds.length ? links.assetIds : undefined,
      linkedStockIds: links.stockIds.length ? links.stockIds : undefined,
    });
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3 shadow-sm">
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="目標名稱"
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400"
        />
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-gray-400 mb-1 block">目標金額</label>
            <input type="number" value={target} onChange={e => setTarget(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400" />
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1 block">目前已存</label>
            {isNetWorth ? (
              <p className="px-3 py-2 text-sm bg-gray-50 rounded-lg text-indigo-600 font-bold">
                {showValues ? `${formatCurrency(netWorth, true)}（淨資產）` : '****'}
              </p>
            ) : hasEditLinks ? (
              <p className="px-3 py-2 text-sm bg-gray-50 rounded-lg text-indigo-600 font-bold">
                {showValues
                  ? `${formatCurrency(resolveCurrentAmount({ currentAmount: 0, linkedAssetItemIds: links.assetIds, linkedStockIds: links.stockIds }, assets, stockValues), true)}（連結自動計算）`
                  : '****'}
              </p>
            ) : (
              <input type="number" value={current} onChange={e => setCurrent(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400" />
            )}
          </div>
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1 block">目標日期（選填）</label>
          <input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400" />
        </div>
        {!isNetWorth && (
          <div>
            <label className="text-xs text-gray-400 mb-1 block">連結資產或持股（選填，進度自動更新）</label>
            <LinkPicker
              assets={assets} stocks={stocks} stockValues={stockValues} goals={goals}
              excludeGoalId={goal.id} links={links} onChange={setLinks} showValues={showValues}
            />
          </div>
        )}
        <div>
          <label className="text-xs text-gray-400 mb-2 block">圖示</label>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(GOAL_ICON_LABELS) as FinancialGoal['icon'][]).map(k => (
              <button
                key={k}
                onClick={() => setIcon(k)}
                className={`px-2 py-1 rounded-lg text-xs border transition-colors ${icon === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-300'}`}
              >
                {GOAL_ICON_LABELS[k]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-2 block">顏色</label>
          <div className="flex gap-2">
            {COLOR_OPTIONS.map(c => (
              <button
                key={c.value}
                onClick={() => setColor(c.value)}
                style={{ backgroundColor: c.value }}
                className={`w-6 h-6 rounded-full transition-transform ${color === c.value ? 'scale-125 ring-2 ring-offset-1 ring-gray-400' : ''}`}
              />
            ))}
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={handleSave} className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700">
            <Check className="w-3.5 h-3.5" /> 儲存
          </button>
          <button onClick={() => { setLinks(initialLinks()); setIsEditing(false); }} className="flex items-center gap-1 px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-sm hover:bg-gray-200">
            <X className="w-3.5 h-3.5" /> 取消
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm group hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl" style={{ backgroundColor: `${goal.color}18` }}>
            <IconComp className="w-4 h-4" style={{ color: goal.color }} />
          </div>
          <div>
            <p className="font-bold text-sm text-gray-900">{goal.name}</p>
            {isNetWorth && <p className="text-[11px] text-indigo-500">自動追蹤淨資產</p>}
            {days !== null && (
              <p className={`text-xs ${days < 0 ? 'text-rose-500' : days < 90 ? 'text-amber-500' : 'text-gray-400'}`}>
                {days < 0 ? `已逾期 ${Math.abs(days)} 天` : `距截止 ${days} 天`}
              </p>
            )}
          </div>
        </div>
        <div className="opacity-0 group-hover:opacity-100 flex gap-1">
          <button aria-label="編輯目標" title="編輯目標" onClick={startEdit} className="p-1 text-gray-400 hover:text-indigo-600"><Pencil className="w-3.5 h-3.5" /></button>
          <button aria-label="刪除目標" title="刪除目標" onClick={onDelete} className="p-1 text-gray-400 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      {/* 進度條 */}
      <div className="mb-2">
        <div className="flex justify-between text-xs text-gray-500 mb-1">
          <span>{showValues ? `${formatCurrency(effectiveCurrent, true)} / ${formatCurrency(goal.targetAmount, true)}` : '****'}</span>
          <span className="font-bold" style={{ color: progressColor }}>{progress.toFixed(0)}%</span>
        </div>
        <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{ width: `${progress}%`, backgroundColor: goal.color }}
          />
        </div>
      </div>

      {/* 連結資產/持股 chips */}
      {(() => {
        const allItems = assets.flatMap(cat => cat.items);
        const chips = [
          ...(goal.linkedAssetItemIds ?? [])
            .map(id => allItems.find(i => i.id === id))
            .filter((i): i is NonNullable<typeof i> => i != null)
            .map(i => ({ id: i.id, label: i.name, amount: i.amount, stock: false })),
          ...(goal.linkedStockIds ?? [])
            .map(id => stocks.find(s => s.id === id))
            .filter((s): s is StockItem => s != null)
            .map(s => ({ id: s.id, label: s.symbol, amount: stockValues[s.id] ?? 0, stock: true })),
        ];
        if (!chips.length) return null;
        const shown = chips.slice(0, 3);
        const extra = chips.length - shown.length;
        return (
          <div className="flex flex-wrap gap-1 mt-2 mb-1">
            {shown.map(c => (
              <span key={c.id} className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-full text-xs">
                {c.stock && <LineChart className="w-3 h-3" />}
                {c.label}{showValues ? ` ${formatCurrency(c.amount, true)}` : ''}
              </span>
            ))}
            {extra > 0 && <span className="text-xs text-gray-400 self-center">+{extra} 個</span>}
          </div>
        );
      })()}
      {/* 底部資訊 */}
      <div className="flex items-center justify-between mt-3 text-xs text-gray-400">
        {progress >= 100 ? (
          <span className="text-emerald-600 font-bold">🎉 目標達成！</span>
        ) : (
          <span>還差 {formatCurrency(remaining, showValues)}</span>
        )}
        {monthlyNeeded && monthlyNeeded > 0 && (
          <span className="text-indigo-500">每月需存 {formatCurrency(monthlyNeeded, showValues)}</span>
        )}
      </div>
    </div>
  );
}
