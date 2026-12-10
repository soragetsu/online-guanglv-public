import React, { useEffect, useState } from 'react';
import {
  COSMETIC_CATALOG,
  generateRandomNickname,
  getCosmeticDisplayForGender,
  getOutfitColors,
  normalizeAvatarConfig,
  type AdDecalId,
  type AvatarConfig,
  type AvatarGender,
  type BackAccessoryId,
  type BottomStyleId,
  type CosmeticItemDef,
  type HairStyleId,
  type HeadAccessoryId,
  type OutfitPresetId,
  type ShoesStyleId,
  type TopStyleId,
  type VehiclePaintId,
} from '@guanglv/shared-protocol';
import { useHudStore } from '../store';

export interface AvatarWardrobeModalProps {
  onPreviewChange: (avatar: AvatarConfig, nickname: string) => void;
  onSaveProfile: (avatar: AvatarConfig, nickname: string, completeOnboarding?: boolean) => Promise<void>;
  onSkipOnboarding: () => Promise<void>;
  onPurchaseCosmetic: (itemId: string) => Promise<boolean>;
  onClose: () => void;
}

type WardrobeTabId =
  | 'outfit'
  | 'ad-decal'
  | 'hair'
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'accessories'
  | 'vehicle-paint';

const WARDROBE_TABS: readonly { id: WardrobeTabId; label: string }[] = [
  { id: 'ad-decal', label: '✨ 品牌联名' },
  { id: 'hair', label: '💇 发型' },
  { id: 'top', label: '👕 上衣' },
  { id: 'bottom', label: '👖 下装' },
  { id: 'shoes', label: '👟 鞋履' },
  { id: 'outfit', label: '🎨 配色' },
  { id: 'accessories', label: '🎩 配饰' },
  { id: 'vehicle-paint', label: '🚗 车漆' },
];

export const AvatarWardrobeModal: React.FC<AvatarWardrobeModalProps> = ({
  onPreviewChange,
  onSaveProfile,
  onSkipOnboarding,
  onPurchaseCosmetic,
  onClose,
}) => {
  const onboardingOpen = useHudStore((s) => s.onboardingOpen);
  const wardrobeOpen = useHudStore((s) => s.wardrobeOpen);
  const profile = useHudStore((s) => s.profile);
  const economy = useHudStore((s) => s.economy);

  const isOpen = onboardingOpen || wardrobeOpen;
  const isOnboarding = onboardingOpen;

  const [nickname, setNickname] = useState(profile.nickname);
  const [draft, setDraft] = useState<AvatarConfig>(() => normalizeAvatarConfig(profile.avatar));
  const [activeTab, setActiveTab] = useState<WardrobeTabId>('ad-decal');
  const [saving, setSaving] = useState(false);
  const [buyingId, setBuyingId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNickname(profile.nickname);
      setDraft(normalizeAvatarConfig(profile.avatar));
    }
  }, [isOpen, profile.nickname, profile.avatar]);

  if (!isOpen) return null;

  const unlockedSet = new Set(economy.unlockedItems);
  const outfits = COSMETIC_CATALOG.filter((c) => c.category === 'outfit');
  const hairItems = COSMETIC_CATALOG.filter((c) => c.category === 'hair');
  const topItems = COSMETIC_CATALOG.filter((c) => c.category === 'top');
  const bottomItems = COSMETIC_CATALOG.filter((c) => c.category === 'bottom');
  const shoesItems = COSMETIC_CATALOG.filter((c) => c.category === 'shoes');
  const adDecalItems = COSMETIC_CATALOG.filter((c) => c.category === 'ad-decal');
  const headItems = COSMETIC_CATALOG.filter((c) => c.category === 'head');
  const backItems = COSMETIC_CATALOG.filter((c) => c.category === 'back');
  const vehiclePaints = COSMETIC_CATALOG.filter((c) => c.category === 'vehicle-paint');

  const updateDraft = (updater: (prev: AvatarConfig) => AvatarConfig) => {
    setDraft((prev) => {
      const next = normalizeAvatarConfig(updater(prev));
      onPreviewChange(next, nickname);
      return next;
    });
  };

  const handleSelectGender = (gender: AvatarGender) => {
    updateDraft((prev) => ({ ...prev, gender }));
  };

  const handleSelectCosmetic = async (item: CosmeticItemDef) => {
    const owned = unlockedSet.has(item.id) || item.priceCoins === 0;
    if (!owned) {
      setBuyingId(item.id);
      const ok = await onPurchaseCosmetic(item.id);
      setBuyingId(null);
      if (!ok) return;
    }

    if (item.category === 'outfit') {
      const outfitId = item.value as OutfitPresetId;
      const colors = getOutfitColors(outfitId);
      updateDraft((prev) => ({
        ...prev,
        outfitId,
        primaryColor: colors.primaryColor,
        accentColor: colors.accentColor,
      }));
    } else if (item.category === 'hair') {
      updateDraft((prev) => ({ ...prev, hairId: item.value as HairStyleId }));
    } else if (item.category === 'top') {
      updateDraft((prev) => ({ ...prev, topId: item.value as TopStyleId }));
    } else if (item.category === 'bottom') {
      updateDraft((prev) => ({ ...prev, bottomId: item.value as BottomStyleId }));
    } else if (item.category === 'shoes') {
      updateDraft((prev) => ({ ...prev, shoesId: item.value as ShoesStyleId }));
    } else if (item.category === 'ad-decal') {
      updateDraft((prev) => ({ ...prev, adDecalId: item.value as AdDecalId }));
    } else if (item.category === 'head') {
      updateDraft((prev) => ({ ...prev, headAccessory: item.value as HeadAccessoryId }));
    } else if (item.category === 'back') {
      updateDraft((prev) => ({ ...prev, backAccessory: item.value as BackAccessoryId }));
    } else if (item.category === 'vehicle-paint') {
      updateDraft((prev) => ({ ...prev, vehiclePaint: item.value as VehiclePaintId }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveProfile(draft, nickname, isOnboarding);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    onPreviewChange(normalizeAvatarConfig(profile.avatar), profile.nickname);
    onClose();
  };

  const renderSlotGrid = (
    items: readonly CosmeticItemDef[],
    activeValue: string | undefined,
    cols: 2 | 3 = 2
  ) => (
    <div className={`mt-1.5 grid gap-2 ${cols === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {items.map((item) => {
        const active = activeValue === item.value;
        const owned = unlockedSet.has(item.id) || item.priceCoins === 0;
        const busy = buyingId === item.id;
        const display = getCosmeticDisplayForGender(item, draft.gender);
        return (
          <button
            key={item.id}
            data-testid={`cosmetic-item-${item.id}`}
            type="button"
            disabled={busy}
            onClick={() => void handleSelectCosmetic(item)}
            className={[
              'flex cursor-pointer flex-col justify-between rounded-xl border px-2.5 py-2 text-left text-xs transition',
              active
                ? 'border-teal-600 bg-teal-50 font-black text-teal-950 ring-1 ring-teal-500'
                : 'border-teal-900/12 bg-white font-bold text-[#0f2926] hover:bg-teal-50/60',
            ].join(' ')}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex min-w-0 items-center gap-1.5">
                {item.logoUrl && (
                  <img
                    src={item.logoUrl}
                    alt={display.name}
                    className="h-5 w-5 shrink-0 rounded bg-white object-contain p-0.5 shadow-xs"
                  />
                )}
                {!item.logoUrl && item.primaryColor && (
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: item.primaryColor }}
                  />
                )}
                <span className="truncate">{display.name}</span>
              </span>
              {!owned && (
                <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-black text-amber-800">
                  {busy ? '…' : `🪙${item.priceCoins}`}
                </span>
              )}
            </div>
            <span className="mt-1 line-clamp-1 text-[10px] font-medium text-[#5c7873]">
              {display.description}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-end p-3 sm:p-6">
      <div className="pointer-events-auto flex max-h-[90vh] w-full max-w-[408px] flex-col overflow-hidden rounded-3xl border border-teal-800/20 bg-[#fbfdf9]/92 text-[#0f2926] shadow-[0_20px_60px_rgba(15,41,38,0.22)] backdrop-blur-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-teal-900/10 px-5 py-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-teal-600/15 px-2 py-0.5 text-[10px] font-black text-teal-800">
                {isOnboarding ? '初登八桂 · 10秒极速建角' : '广旅衣橱 · 模块化实时换装'}
              </span>
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-800">
                🪙 {economy.coins} 广旅币
              </span>
            </div>
            <h2 className="mt-0.5 text-sm font-black tracking-tight">
              {isOnboarding ? '定制你的网上广旅专属形象' : '自由搭配五槽位穿搭与景区联名文化衫'}
            </h2>
          </div>
          {!isOnboarding && (
            <button
              type="button"
              onClick={handleCancel}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-teal-900/10 bg-white/80 text-sm font-bold hover:bg-teal-50"
              aria-label="关闭衣橱"
            >
              ✕
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-3">
          {/* Nickname */}
          <div>
            <label className="text-xs font-extrabold text-[#476661]">旅人昵称（联机头顶展示）</label>
            <div className="mt-1.5 flex gap-2">
              <input
                type="text"
                maxLength={12}
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                }}
                placeholder="输入昵称（最多12字）"
                className="flex-1 rounded-xl border border-teal-900/15 bg-white px-3 py-1.5 text-sm font-bold text-[#0f2926] outline-none focus:border-teal-600"
              />
              <button
                type="button"
                onClick={() => setNickname(generateRandomNickname())}
                title="随机生成八桂昵称"
                className="cursor-pointer rounded-xl border border-teal-900/15 bg-white px-3 py-1.5 text-xs font-extrabold text-teal-800 hover:bg-teal-50"
              >
                🎲 随机
              </button>
            </div>
          </div>

          {/* Gender */}
          <div>
            <label className="text-xs font-extrabold text-[#476661]">角色体型</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'male', label: '👦 活力男旅人' },
                  { id: 'female', label: '👧 灵动女旅人' },
                ] as const
              ).map((g) => {
                const active = draft.gender === g.id;
                return (
                  <button
                    key={g.id}
                    data-testid={`wardrobe-gender-${g.id}`}
                    type="button"
                    onClick={() => handleSelectGender(g.id)}
                    className={[
                      'cursor-pointer rounded-xl border py-1.5 text-xs font-extrabold transition',
                      active
                        ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
                        : 'border-teal-900/12 bg-white text-[#0f2926] hover:bg-teal-50',
                    ].join(' ')}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Modular Category Tabs */}
          <div>
            <div className="grid grid-cols-4 gap-1.5">
              {WARDROBE_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    data-testid={`wardrobe-tab-${tab.id}`}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={[
                      'cursor-pointer rounded-xl border px-1.5 py-1.5 text-[11px] font-extrabold transition',
                      active
                        ? 'border-teal-600 bg-teal-600 text-white shadow-xs'
                        : 'border-teal-900/12 bg-white/90 text-[#274642] hover:bg-teal-50',
                    ].join(' ')}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Tab Content */}
          {activeTab === 'ad-decal' && (
            <div>
              <label className="text-xs font-extrabold text-[#476661]">
                景区与品牌联名印花（胸口 + 后背实时印制）
              </label>
              {renderSlotGrid(adDecalItems, draft.adDecalId ?? 'none', 2)}
            </div>
          )}

          {activeTab === 'hair' && (
            <div>
              <label className="text-xs font-extrabold text-[#476661]">发型与头模（自由热替换）</label>
              {renderSlotGrid(hairItems, draft.hairId ?? 'casual', 2)}
            </div>
          )}

          {activeTab === 'top' && (
            <div>
              <label className="text-xs font-extrabold text-[#476661]">上衣款式（支持叠印联名徽章）</label>
              {renderSlotGrid(topItems, draft.topId ?? 'casual', 2)}
            </div>
          )}

          {activeTab === 'bottom' && (
            <div>
              <label className="text-xs font-extrabold text-[#476661]">下装裤型</label>
              {renderSlotGrid(bottomItems, draft.bottomId ?? 'casual', 2)}
            </div>
          )}

          {activeTab === 'shoes' && (
            <div>
              <label className="text-xs font-extrabold text-[#476661]">鞋履款式</label>
              {renderSlotGrid(shoesItems, draft.shoesId ?? 'casual', 2)}
            </div>
          )}

          {activeTab === 'outfit' && (
            <div>
              <label className="text-xs font-extrabold text-[#476661]">
                八桂穿搭色板（仅染衣料，肤色/发色永不误染）
              </label>
              {renderSlotGrid(outfits, draft.outfitId, 2)}
            </div>
          )}

          {activeTab === 'accessories' && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-extrabold text-[#476661]">头部配饰（骨骼实时跟随）</label>
                {renderSlotGrid(headItems, draft.headAccessory, 2)}
              </div>
              <div>
                <label className="text-xs font-extrabold text-[#476661]">背部配饰</label>
                {renderSlotGrid(backItems, draft.backAccessory, 2)}
              </div>
            </div>
          )}

          {activeTab === 'vehicle-paint' && (
            <div>
              <label className="text-xs font-extrabold text-[#476661]">
                限定载具涂装（实时作用于全城车队）
              </label>
              {renderSlotGrid(vehiclePaints, draft.vehiclePaint ?? 'default', 2)}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="border-t border-teal-900/10 bg-white/70 px-5 py-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="w-full cursor-pointer rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 py-2.5 text-sm font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-60"
          >
            {saving
              ? '正在保存…'
              : isOnboarding
                ? '确认形象 · 开启八桂漫游'
                : '保存穿搭并同步给在线好友'}
          </button>
          {isOnboarding && (
            <button
              type="button"
              onClick={() => void onSkipOnboarding()}
              className="mt-2 w-full cursor-pointer rounded-xl py-1.5 text-xs font-bold text-[#476661] transition hover:bg-teal-900/5 hover:text-[#0f2926]"
            >
              跳过定制，直接开逛 →
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
