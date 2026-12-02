'use client';

import { useState, useMemo } from 'react';
import { Plus, Trash2, Check, X, Pencil, Target, Home, Car, Plane, Shield, BookOpen, TrendingUp, LineChart, type LucideProps } from 'lucide-react';
import { useGoals, usePortfolioSummary } from '../context/AppContext';
import { useAssetContext } from '../context/AssetContext';
import { useSettingsContext } from '../context/SettingsContext';
import type { FinancialGoal } from '../types';
import { useToast } from '../context/ToastContext';
import type { AssetCategory } from '../types';
import { resolveCurrentAmount, getLinkedItemIds, getLinkedStockIds } from '../lib/goalUtils';
import { useStockContext } from '../context/StockContext';
import { positionTWD } from '../lib/stockCalc';
import type { StockItem } from '../types';
import { formatCurrency } from '../lib/utils';
import { removeById, restoreInto } from '../lib/undo';
import { GOAL_TEMPLATES, type GoalTemplate } from '../lib/demoData';

const GOAL_ICONS: Record<FinancialGoal['icon'], React.FC<LucideProps>> = {
  home: Home,
  car: Car,
  travel: Plane,
  emergency: Shield,
  retirement: TrendingUp,
  education: BookOpen,
  other: Target,
};

const GOAL_ICON_LABELS: Record<FinancialGoal['icon'], string> = {
  home: '🏠 購屋',
  car: '🚗 購車',
  travel: '✈️ 旅遊',
  emergency: '🛡️ 緊急備用',
  retirement: '📈 退休',
  education: '📚 教育',
  other: '🎯 其他',
};

const COLOR_OPTIONS = [
  { label: '靛藍', value: '#6366f1' },
  { label: '翡翠', value: '#10b981' },
  { label: '天藍', value: '#3b82f6' },
  { label: '玫瑰', value: '#f43f5e' },
  { label: '橙黃', value: '#f59e0b' },
  { label: '紫色', value: '#8b5cf6' },
];

function daysUntil(deadline: string): number {
  return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86_400_000);
}

type Links = { assetIds: string[]; stockIds: string[] };

/** 連結資產與持股的勾選清單(新增與編輯共用) */
function LinkPicker({
  assets, stocks, stockValues, goals, excludeGoalId, links, onChange, showValues, className = '',
}: {
  assets: AssetCategory[];
  stocks: StockItem[];
  stockValues: Record<string, number>;
  goals: FinancialGoal[];
  excludeGoalId?: string;
  links: Links;
  onChange: (l: Links) => void;
  showValues: boolean;
  className?: string;
}) {
  const takenAssets = getLinkedItemIds(goals, excludeGoalId);
  const takenStocks = getLinkedStockIds(goals, excludeGoalId);
  const owner = (pred: (g: FinancialGoal) => boolean) =>
    goals.find(g => g.id !== excludeGoalId && pred(g))?.name;

  const toggle = (key: keyof Links, id: string, on: boolean) =>
    onChange({ ...links, [key]: on ? [...links[key], id] : links[key].filter(x => x !== id) });

  const row = (opts: { id: string; name: React.ReactNode; amount: number; taken: boolean; takenBy?: string; checked: boolean; onToggle: (on: boolean) => void }) => (
    <label
      key={opts.id}
      className={`flex items-center gap-2 px-3 py-1.5 text-sm border-b border-gray-50 last:border-0 ${opts.taken ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer hover:bg-gray-50'}`}
    >
      <input type="checkbox" checked={opts.checked} disabled={opts.taken} onChange={e => opts.onToggle(e.target.checked)} className="rounded" />
      <span className="flex-1 truncate">{opts.name}</span>
      <span className="text-xs text-gray-400 shrink-0">
        {opts.takenBy ? `已連結：${opts.takenBy}` : formatCurrency(opts.amount, showValues)}
      </span>
    </label>
  );

  return (
    <div className={`border border-gray-200 rounded-lg overflow-hidden max-h-56 overflow-y-auto bg-white ${className}`}>
      {assets.map(cat => (
        <div key={cat.id}>
          <p className="text-xs font-bold text-gray-500 px-3 py-1.5 bg-gray-50 border-b border-gray-100">{cat.title}</p>
          {cat.items.map(item => row({
            id: item.id,
            name: item.name,
            amount: item.amount,
            taken: takenAssets.has(item.id),
            takenBy: takenAssets.has(item.id) ? owner(g => !!g.linkedAssetItemIds?.includes(item.id)) : undefined,
            checked: links.assetIds.includes(item.id),
            onToggle: on => toggle('assetIds', item.id, on),
          }))}
        </div>
      ))}
      {stocks.length > 0 && (
        <div>
          <p className="flex items-center gap-1 text-xs font-bold text-gray-500 px-3 py-1.5 bg-gray-50 border-b border-gray-100">
            <LineChart className="w-3 h-3" />股票持股（以即時市值計算）
          </p>
          {stocks.map(st => row({
            id: st.id,
            name: <>{st.symbol}{st.platform ? <span className="text-xs text-gray-400"> · {st.platform}</span> : null}</>,
            amount: stockValues[st.id] ?? 0,
            taken: takenStocks.has(st.id),
            takenBy: takenStocks.has(st.id) ? owner(g => !!g.linkedStockIds?.includes(st.id)) : undefined,
            checked: links.stockIds.includes(st.id),
            onToggle: on => toggle('stockIds', st.id, on),
          }))}
        </div>
      )}
    </div>
  );
}

/** 持股 id → 市值(TWD) */
function useStockValues(): { stocks: StockItem[]; stockValues: Record<string, number> } {
  const { stockItems, stockQuotes } = useStockContext();
  const { usdToTwd } = useSettingsContext();
  const stockValues = useMemo(() => {
    const out: Record<string, number> = {};
    for (const it of stockItems) out[it.id] = positionTWD(it, stockQuotes[it.symbol], usdToTwd).valueTWD;
    return out;
  }, [stockItems, stockQuotes, usdToTwd]);
  return { stocks: stockItems, stockValues };
}

function GoalCard({
  goal,
  showValues,
  assets,
  goals,
  stocks,
  stockValues,
  onUpdate,
  onDelete,
}: {
  goal: FinancialGoal;
  showValues: boolean;
  assets: AssetCategory[];
  goals: FinancialGoal[];
  stocks: StockItem[];
  stockValues: Record<string, number>;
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

  const effectiveCurrent = resolveCurrentAmount(goal, assets, stockValues);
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
            {hasEditLinks ? (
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
        <div>
          <label className="text-xs text-gray-400 mb-1 block">連結資產或持股（選填，進度自動更新）</label>
          <LinkPicker
            assets={assets} stocks={stocks} stockValues={stockValues} goals={goals}
            excludeGoalId={goal.id} links={links} onChange={setLinks} showValues={showValues}
          />
        </div>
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
            {days !== null && (
              <p className={`text-xs ${days < 0 ? 'text-rose-500' : days < 90 ? 'text-amber-500' : 'text-gray-400'}`}>
                {days < 0 ? `已逾期 ${Math.abs(days)} 天` : `距截止 ${days} 天`}
              </p>
            )}
          </div>
        </div>
        <div className="opacity-0 group-hover:opacity-100 flex gap-1">
          <button onClick={() => setIsEditing(true)} className="p-1 text-gray-400 hover:text-indigo-600"><Pencil className="w-3.5 h-3.5" /></button>
          <button onClick={onDelete} className="p-1 text-gray-400 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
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

export function FinancialGoals() {
  const { showValues } = useSettingsContext();
  const { assets } = useAssetContext();
  const { totalMonthlyExpense } = usePortfolioSummary();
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

  const totalGoalAmount = goals.reduce((s, g) => s + g.targetAmount, 0);
  // 每個目標最多計到目標金額,避免單一目標超額讓整體進度超過 100%
  const totalCurrentAmount = goals.reduce((s, g) => s + Math.min(resolveCurrentAmount(g, assets, stockValues), g.targetAmount), 0);
  const overallProgress = totalGoalAmount > 0 ? (totalCurrentAmount / totalGoalAmount) * 100 : 0;

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-bold text-gray-900">財務目標</h3>
          {goals.length > 0 && (
            <p className="text-xs text-gray-400 mt-0.5">
              整體進度 {overallProgress.toFixed(0)}%・{goals.filter(g => resolveCurrentAmount(g, assets, stockValues) >= g.targetAmount).length}/{goals.length} 項達成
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
            <button onClick={() => { setNewLinks({ assetIds: [], stockIds: [] }); setIsAdding(false); }} className="flex items-center gap-1 px-3 py-2 bg-white text-gray-500 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">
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
            onUpdate={updated => handleUpdate(goal.id, updated)}
            onDelete={() => handleDelete(goal.id)}
          />
        ))}
      </div>
    </div>
  );
}
