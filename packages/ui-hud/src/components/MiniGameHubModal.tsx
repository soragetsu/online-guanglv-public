import React, { useState } from 'react';
import {
  ALL_MINI_GAME_MANIFESTS,
  BAGUI_FISH_CATALOG,
  type MiniGameSlotId,
} from '@guanglv/mini-games';
import {
  COSMETIC_CATALOG,
  VEHICLE_KINDS,
  type UnlockableFilterId,
  type VehiclePaintId,
} from '@guanglv/shared-protocol';
import { useHudStore } from '../store';

export interface MiniGameHubModalProps {
  onLaunchGame: (gameId: MiniGameSlotId) => void;
  onTeleportToLandmark: (
    coords: [number, number, number],
    yaw: number,
    label: string,
    worldId?: string
  ) => void;
  onPurchaseCosmetic: (itemId: string) => Promise<boolean>;
  onSelectVehiclePaint: (paintId: VehiclePaintId) => Promise<void>;
  onEquipPhotoFilter: (filterId: UnlockableFilterId) => void;
  onOpenWallet: () => void;
  onClose: () => void;
}

const RARITY_BADGE: Record<string, string> = {
  common: 'bg-slate-200 text-slate-700',
  uncommon: 'bg-teal-100 text-teal-800',
  rare: 'bg-sky-100 text-sky-800',
  legendary: 'bg-purple-100 text-purple-800',
  treasure: 'bg-rose-100 text-rose-800',
};

/**
 * Unified Mini-Game Arcade, Bagui Fishing Encyclopedia (渔获图鉴), and Limited Vehicle Paint / Filter Garage.
 */
export const MiniGameHubModal: React.FC<MiniGameHubModalProps> = ({
  onLaunchGame,
  onTeleportToLandmark,
  onPurchaseCosmetic,
  onSelectVehiclePaint,
  onEquipPhotoFilter,
  onOpenWallet,
  onClose,
}) => {
  const open = useHudStore((s) => s.miniGameHubOpen);
  const tab = useHudStore((s) => s.miniGameHubTab);
  const setTab = useHudStore((s) => s.setMiniGameHubTab);
  const economy = useHudStore((s) => s.economy);
  const profile = useHudStore((s) => s.profile);
  const photoFilter = useHudStore((s) => s.photoFilter);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!open) return null;

  const unlockedSet = new Set(economy.unlockedItems);
  const dexMap = economy.fishingDex ?? {};
  const caughtSpeciesCount = Object.keys(dexMap).length;
  const scoresMap = economy.miniGameScores ?? {};
  const vehiclePaints = COSMETIC_CATALOG.filter((c) => c.category === 'vehicle-paint');
  const photoFilters = COSMETIC_CATALOG.filter((c) => c.category === 'photo-filter');
  const activePaint = profile.avatar.vehiclePaint ?? 'default';

  const handlePaintClick = async (itemId: string, value: VehiclePaintId, price: number) => {
    const owned = unlockedSet.has(itemId) || price === 0;
    if (!owned) {
      setBusyId(itemId);
      const ok = await onPurchaseCosmetic(itemId);
      setBusyId(null);
      if (!ok) return;
    }
    setBusyId(itemId);
    try {
      await onSelectVehiclePaint(value);
    } finally {
      setBusyId(null);
    }
  };

  const handleFilterClick = async (itemId: string, value: UnlockableFilterId, price: number) => {
    const owned = unlockedSet.has(itemId) || price === 0;
    if (!owned) {
      setBusyId(itemId);
      const ok = await onPurchaseCosmetic(itemId);
      setBusyId(null);
      if (!ok) return;
    }
    onEquipPhotoFilter(value);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#092226]/55 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-teal-700/25 bg-[#fbfdf9]/98 text-[#0f2926] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-teal-900/10 bg-gradient-to-r from-[#effaf7] to-[#fffbeb] px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black">🎣 广旅游乐中心 · 渔获图鉴与限定车库</h2>
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-black text-amber-800">
                🪙 {economy.coins} 广旅币
              </span>
            </div>
            <p className="mt-0.5 text-xs font-semibold text-[#476661]">
              玩八桂特色小游戏与 3D 邕江垂钓赢广旅币，直接解锁限定车漆、角色挂件、拍照滤镜与模拟礼遇券！
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWallet();
              }}
              className="cursor-pointer rounded-full border border-teal-700/20 bg-white px-3 py-1.5 text-xs font-extrabold text-teal-800 hover:bg-teal-50"
            >
              🎟️ 去换礼遇券
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-teal-900/10 bg-white text-sm font-bold hover:bg-teal-50"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-teal-900/10 px-5 py-2.5">
          {(
            [
              { id: 'games', label: `🎮 地标小游戏 (${ALL_MINI_GAME_MANIFESTS.length})` },
              {
                id: 'dex',
                label: `🐟 八桂渔获图鉴 (${caughtSpeciesCount}/${BAGUI_FISH_CATALOG.length})`,
              },
              { id: 'garage', label: '🏎️ 限定涂装与滤镜' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={[
                'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-extrabold transition',
                tab === t.id
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-teal-900/5 text-[#476661] hover:bg-teal-900/10',
              ].join(' ')}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'games' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {ALL_MINI_GAME_MANIFESTS.map((m) => {
                const stat = scoresMap[m.id];
                return (
                  <div
                    key={m.id}
                    className="flex flex-col justify-between rounded-2xl border border-teal-900/12 bg-white p-4 shadow-2xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xl text-white shadow-sm"
                            style={{ backgroundColor: m.accentColor }}
                          >
                            {m.icon}
                          </div>
                          <div>
                            <div className="text-sm font-black text-[#0f2926]">{m.title}</div>
                            <div className="text-[11px] font-bold text-teal-700">
                              📍 {m.landmarkName}
                            </div>
                          </div>
                        </div>
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-black text-teal-800">
                          {m.spdxLicense}
                        </span>
                      </div>

                      <p className="mt-2 text-[11px] leading-relaxed text-[#476661]">
                        {m.subtitle}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold text-amber-800">
                        <span className="rounded-full bg-amber-50 px-2 py-0.5">{m.rewardHint}</span>
                        {stat && (
                          <span className="text-teal-800">
                            最高 {stat.bestScore} · 已玩 {stat.playCount} 次
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onLaunchGame(m.id);
                        }}
                        className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 py-2 text-xs font-black text-white shadow-xs transition hover:brightness-105"
                      >
                        {m.launchButtonLabel ?? (m.hostMode === 'world-3d' ? '进入 3D 体验 ▶' : '立即游玩 ▶')}
                      </button>
                      {(m.supportsTeleport ?? m.hostMode !== 'h5-sandbox') && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onTeleportToLandmark(
                              m.landmarkCoords,
                              m.landmarkYaw,
                              m.landmarkName,
                              m.worldId
                            );
                          }}
                          className="cursor-pointer rounded-xl border border-teal-800/20 bg-white px-3 py-2 text-xs font-extrabold text-teal-900 hover:bg-teal-50"
                        >
                          传送地标
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'dex' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-700/20 bg-teal-50/70 px-4 py-3 text-xs">
                <div className="font-black text-teal-950">
                  八桂特色渔获图鉴已收录：{caughtSpeciesCount} / {BAGUI_FISH_CATALOG.length} 种
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLaunchGame('yongjiang-fishing');
                  }}
                  className="cursor-pointer rounded-full bg-teal-700 px-3.5 py-1.5 text-[11px] font-black text-white hover:bg-teal-800"
                >
                  前往邕江木码头垂钓 🎣
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {BAGUI_FISH_CATALOG.map((sp) => {
                  const rec = dexMap[sp.id];
                  const discovered = Boolean(rec);
                  return (
                    <div
                      key={sp.id}
                      className={[
                        'rounded-2xl border p-3.5 transition',
                        discovered
                          ? 'border-emerald-500/35 bg-white shadow-2xs'
                          : 'border-slate-200 bg-slate-50/70 opacity-80',
                      ].join(' ')}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-2xl"
                            style={{
                              backgroundColor: discovered ? `${sp.badgeColor}18` : '#e2e8f0',
                            }}
                          >
                            {discovered ? sp.icon : '❓'}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-black text-[#0f2926]">
                                {discovered ? sp.name : '未收录八桂鱼种'}
                              </span>
                              <span
                                className={[
                                  'rounded-full px-2 py-0.5 text-[10px] font-black',
                                  RARITY_BADGE[sp.rarity] ?? 'bg-slate-200 text-slate-700',
                                ].join(' ')}
                              >
                                {sp.rarityLabel}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold text-[#476661]">
                              {sp.subtitle} · 🪙 +{sp.rewardCoins}
                            </div>
                          </div>
                        </div>
                      </div>

                      <p className="mt-2 text-[11px] leading-relaxed text-[#476661]">
                        {discovered
                          ? sp.description
                          : '前往邕江北/南木码头抛竿垂钓即可点亮该八桂图鉴并领 +25 首次发现广旅币！'}
                      </p>

                      {rec && (
                        <div className="mt-2 flex flex-wrap gap-2 text-[10px] font-black text-teal-800">
                          <span className="rounded-full bg-teal-50 px-2 py-0.5">
                            已钓 {rec.catchCount} 次
                          </span>
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">
                            最大 {rec.maxWeightKg}kg / {rec.maxLengthCm}cm
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'garage' && (
            <div className="space-y-5">
              {/* Limited Vehicle Paints */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-xs font-black text-[#0f2926]">
                    🏎️ 主世界载具限定涂装（解锁装备后立即实装到全城 {VEHICLE_KINDS.length} 款车！）
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {vehiclePaints.map((item) => {
                    const owned = unlockedSet.has(item.id) || item.priceCoins === 0;
                    const active = activePaint === item.value;
                    const busy = busyId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={[
                          'flex items-center justify-between gap-3 rounded-2xl border p-3.5',
                          active
                            ? 'border-teal-600 bg-teal-50/75 ring-1 ring-teal-500'
                            : 'border-teal-900/12 bg-white',
                        ].join(' ')}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="h-10 w-10 shrink-0 rounded-2xl border-2 border-white shadow-md"
                            style={{
                              background: `linear-gradient(135deg, ${item.primaryColor ?? '#0d9488'}, ${item.accentColor ?? '#5eead4'})`,
                            }}
                          />
                          <div>
                            <div className="text-xs font-black text-[#0f2926]">{item.name}</div>
                            <div className="mt-0.5 text-[11px] text-[#476661]">
                              {item.description}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handlePaintClick(
                              item.id,
                              item.value as VehiclePaintId,
                              item.priceCoins
                            )
                          }
                          className={[
                            'shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-black transition',
                            active
                              ? 'bg-teal-700 text-white'
                              : owned
                                ? 'bg-teal-100 text-teal-900 hover:bg-teal-200'
                                : 'bg-amber-500 text-white hover:bg-amber-600',
                          ].join(' ')}
                        >
                          {busy ? '…' : active ? '✓ 已涂装' : owned ? '装备涂装' : `🪙 ${item.priceCoins}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Unlockable Postcard Filters */}
              <div>
                <div className="mb-2 text-xs font-black text-[#0f2926]">
                  📸 限定明信片拍照滤镜（解锁后在「明信片模式 P」随时切换并烘焙出片）
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {photoFilters.map((item) => {
                    const owned = unlockedSet.has(item.id) || item.priceCoins === 0;
                    const active = photoFilter === item.value;
                    const busy = busyId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between rounded-2xl border border-teal-900/12 bg-white p-3.5"
                      >
                        <div>
                          <div
                            className="h-3 w-full rounded-full"
                            style={{
                              background: `linear-gradient(90deg, ${item.primaryColor ?? '#0d9488'}, ${item.accentColor ?? '#fef08a'})`,
                            }}
                          />
                          <div className="mt-2 text-xs font-black text-[#0f2926]">{item.name}</div>
                          <div className="mt-0.5 text-[11px] text-[#476661]">
                            {item.description}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleFilterClick(
                              item.id,
                              item.value as UnlockableFilterId,
                              item.priceCoins
                            )
                          }
                          className={[
                            'mt-3 w-full cursor-pointer rounded-xl py-1.5 text-xs font-black transition',
                            active
                              ? 'bg-teal-700 text-white'
                              : owned
                                ? 'bg-teal-100 text-teal-900 hover:bg-teal-200'
                                : 'bg-amber-500 text-white hover:bg-amber-600',
                          ].join(' ')}
                        >
                          {busy ? '…' : active ? '✓ 当前滤镜' : owned ? '应用滤镜' : `🪙 ${item.priceCoins} 解锁`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
