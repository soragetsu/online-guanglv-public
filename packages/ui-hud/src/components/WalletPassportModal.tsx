import React, { useState } from 'react';
import {
  getDynamicPassportCatalog,
  VOUCHER_CATALOG,
} from '@guanglv/shared-protocol';
import { CanyonAlbum, canyonPhoto } from './CanyonAlbum';
import { buildVoucherQrMatrix } from '../qr-svg';
import { useHudStore } from '../store';

const VoucherQrSvg: React.FC<{ value: string }> = ({ value }) => {
  const url = new URL(value, window.location.origin).href;
  const matrix = buildVoucherQrMatrix(url);
  if (!matrix.length) return <span>请打开核销页</span>;
  const size = matrix.length;
  return (
    <svg
      viewBox={`0 0 ${size + 8} ${size + 8}`}
      className="h-[135px] w-[135px] shrink-0 rounded-lg bg-white"
      shapeRendering="crispEdges" aria-label={`核销二维码 ${url}`}
    >
      <rect width={size + 8} height={size + 8} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}-${c}`} x={c + 4} y={r + 4} width={1} height={1} fill="#0f2926" /> : null
        )
      )}
    </svg>
  );
};

export interface WalletPassportModalProps {
  onRedeemVoucher: (templateId: string) => Promise<void>;
  onOpenWardrobe: () => void;
  onClose: () => void;
}

export const WalletPassportModal: React.FC<WalletPassportModalProps> = ({
  onRedeemVoucher,
  onOpenWardrobe,
  onClose,
}) => {
  const open = useHudStore((s) => s.walletOpen);
  const profile = useHudStore((s) => s.profile);
  const economy = useHudStore((s) => s.economy);
  const networkStatus = useHudStore((s) => s.networkStatus);
  const [tab, setTab] = useState<'passport' | 'vouchers' | 'ledger'>('passport');
  const [busyTpl, setBusyTpl] = useState<string | null>(null);

  if (!open) return null;

  const state = useHudStore.getState();
  const canGuide = state.currentWorld?.isHub && state.telemetry.mode==='on-foot';
  const stampedIds = new Set(economy.stamps.map((s) => s.stampId));
  const catalogEntries = getDynamicPassportCatalog();
  const catalogIdSet = new Set(catalogEntries.map((c) => c.id));
  const extraCollected = economy.stamps
    .filter((s) => !catalogIdSet.has(s.stampId))
    .map((s) => ({
      id: s.stampId,
      worldId: s.worldId,
      worldName: s.worldName,
      label: s.label,
      rewardCoins: 0,
    }));
  const passportList = [...catalogEntries, ...extraCollected];
  const passportTotal = passportList.length;

  const handleRedeem = async (templateId: string) => {
    setBusyTpl(templateId);
    try {
      await onRedeemVoucher(templateId);
    } finally {
      setBusyTpl(null);
    }
  };

  return (
    <div
      className="travel-book fixed inset-0 z-50 flex items-center justify-center bg-[#092226]/50 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-teal-700/20 bg-[#fbfdf9]/96 text-[#0f2926] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-900/10 bg-gradient-to-r from-[#effaf7] to-[#fffbeb] px-5 py-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-lg font-black text-white shadow-sm"
              style={{ backgroundColor: profile.avatar.primaryColor }}
            >
              <i className="sun-medal"/>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black">{profile.nickname}</h2>
                <span className="rounded-full bg-teal-600/15 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                  {networkStatus === 'online' ? '云端已同步' : '本地离线存档'}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-bold text-[#476661]">
                <span className="text-amber-700">余额 {economy.coins} 广旅币</span>
                <span>累计赚取：{economy.totalEarnedCoins}</span>
                <span>
                  护照：{economy.stamps.length}/{passportTotal}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWardrobe();
              }}
              className="cursor-pointer rounded-full border border-teal-700/20 bg-white px-3 py-1.5 text-xs font-extrabold text-teal-800 hover:bg-teal-50"
            >
              个人中心 · 换装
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
        <div className="flex gap-2 border-b border-teal-900/10 px-5 py-2.5">
          {(
            [
              { id: 'passport', label: `旅行护照 (${economy.stamps.length}/${passportTotal})` },
              { id: 'vouchers', label: `礼遇券 (${economy.vouchers.length})` },
              { id: 'ledger', label: `广旅币账本 (${economy.recentLedger.length})` },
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

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'passport' && (economy.stamps.some(s => s.worldId === 'world-gulongshan') || useHudStore.getState().currentWorld?.id === 'world-gulongshan' || canyonPhoto(profile.userId,'river') || canyonPhoto(profile.userId,'valley')) && (
            <CanyonAlbum user={profile.userId} onVoucher={() => setTab('vouchers')} />
          )}
          {tab === 'passport' && (
            <div className="stamp-pages grid grid-cols-1 gap-3 sm:grid-cols-2">
              {passportList.map((lm) => {
                const done = stampedIds.has(lm.id);
                return (
                  <div
                    key={lm.id} data-location={lm.id} data-stamped={done}
                    className={[
                      'flex items-center justify-between rounded-2xl border p-3.5',
                      done
                        ? 'border-emerald-500/35 bg-emerald-50/70'
                        : 'border-teal-900/10 bg-white',
                    ].join(' ')}
                  >
                    <div>
                      <div className="text-xs font-black text-[#0f2926]">{lm.label}</div>
                      <div className="mt-0.5 text-[11px] text-[#476661]">{lm.worldName}</div>
                      {done && economy.stamps.find((stamp) => stamp.stampId === lm.id)?.details && (
                        <div className="mt-1 text-[10px] leading-4 text-[#61736e]">
                          {(() => {
                            const details = economy.stamps.find((stamp) => stamp.stampId === lm.id)?.details;
                            return [details?.location, details?.timeOfDay, details?.weather, details?.memory].filter(Boolean).join(' · ');
                          })()}
                        </div>
                      )}
                      {canGuide && ['hq-exhibition-pillar','nanning-hotel-pillar','qilou-stall-liubao-tea','hq-west-cultural-park','yongjiang-bridge-pillar','westbank-camping-hub'].includes(lm.id) &&
                        <button className="stamp-link" onClick={()=>{useHudStore.setState({guideRequest:lm.id});onClose()}}>地图查看 ↗</button>}
                    </div>
                    <div className="text-right">
                      <span
                        className={[
                          'inline-block rounded-full px-2.5 py-0.5 text-[10px] font-black',
                          done
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-500/15 text-amber-800',
                        ].join(' ')}
                      >
                        {done ? '已盖章' : `广旅币 +${lm.rewardCoins}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'vouchers' && (
            <div className="space-y-4">
              {economy.vouchers.length > 0 && (
                <div>
                  <div className="mb-2 text-xs font-black text-teal-900">
                    我的广旅电子礼遇券（可点击进入模拟核销页）
                  </div>
                  <div className="space-y-2">
                    {economy.vouchers.map((v) => (
                      <div
                        key={v.voucherId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-600/25 bg-teal-50/70 p-3"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <VoucherQrSvg value={v.redeemUrl || v.code} />
                          <div>
                            <div className="text-xs font-black text-teal-950">
                              {v.title} · <span className="text-amber-700">{v.discountLabel}</span>
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] font-bold text-teal-800">
                              核销码：{v.code} · {v.redeemed ? '已核销 ✓' : '待核销'}
                            </div>
                            <div className="mt-0.5 text-[10px] text-[#476661]">
                              {['localhost','127.0.0.1'].includes(window.location.hostname)
                                ? '本机可直接打开。手机扫码请从局域网地址进入游戏。'
                                : '扫码或打开模拟核销页'}
                            </div>
                          </div>
                        </div>
                        <a
                          href={v.redeemUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-full bg-teal-700 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-teal-800"
                        >
                          扫码/打开核销页 ↗
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-2 text-xs font-black text-[#0f2926]">
                  用广旅币兑换「一键游广西」模拟文旅礼遇
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {VOUCHER_CATALOG.map((tpl) => {
                    const affordable = economy.coins >= tpl.costCoins;
                    const busy = busyTpl === tpl.templateId;
                    return (
                      <div
                        key={tpl.templateId}
                        className="flex flex-col justify-between rounded-2xl border border-teal-900/12 bg-white p-3.5 shadow-2xs"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-800">
                              {tpl.discountLabel}
                            </span>
                            <span className="text-[11px] font-black text-teal-800">
                              🪙 {tpl.costCoins} 广旅币
                            </span>
                          </div>
                          <div className="mt-2 text-xs font-black text-[#0f2926]">{tpl.title}</div>
                          <div className="mt-0.5 text-[11px] text-[#476661]">{tpl.subtitle}</div>
                        </div>
                        <button
                          type="button"
                          disabled={!affordable || busy}
                          onClick={() => void handleRedeem(tpl.templateId)}
                          className={[
                            'mt-3 w-full cursor-pointer rounded-xl py-2 text-xs font-extrabold transition',
                            affordable
                              ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white hover:brightness-105'
                              : 'cursor-not-allowed bg-slate-100 text-slate-400',
                          ].join(' ')}
                        >
                          {busy ? '签发中…' : affordable ? '立即兑换模拟电子券' : '广旅币不足，去打卡赚币'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'ledger' && (
            <div className="space-y-2">
              {economy.recentLedger.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#476661]">暂无流水记录</div>
              ) : (
                economy.recentLedger.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between rounded-xl border border-teal-900/10 bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-extrabold text-[#0f2926]">{tx.reason}</div>
                      <div className="text-[10px] text-[#476661]">
                        {new Date(tx.createdAt).toLocaleString('zh-CN')} · 余额 {tx.balanceAfter}
                      </div>
                    </div>
                    <span
                      className={[
                        'font-mono text-sm font-black',
                        tx.deltaCoins >= 0 ? 'text-emerald-600' : 'text-rose-600',
                      ].join(' ')}
                    >
                      {tx.deltaCoins >= 0 ? `+${tx.deltaCoins}` : tx.deltaCoins}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
