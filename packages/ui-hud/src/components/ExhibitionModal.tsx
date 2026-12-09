import React, { useState } from 'react';
import { useHudStore } from '../store';

export interface ExhibitionModalProps {
  onClose: () => void;
  onStampEarned: () => void;
}

const GUANGLV_BRAND_MATRIX = [
  {
    name: '广旅·白沙湾',
    region: '防城港 · 国际康养度假区',
    logo: '/assets/logos/baishawan-color.png',
    dark: false,
  },
  {
    name: '程阳八寨',
    region: '柳州三江 · 国家 5A 景区',
    logo: '/assets/logos/chengyang-bazhai.png',
    dark: false,
  },
  {
    name: '古龙山通灵大峡谷',
    region: '百色靖西 · 四峡三洞奇观',
    logo: '/assets/logos/gulongshan-tongling-mark.png',
    dark: false,
  },
  {
    name: '猫儿山旅游',
    region: '桂林兴安 · 华南第一峰',
    logo: '/assets/logos/maoershan.png',
    dark: false,
  },
  {
    name: '南宁饭店 · 小嘟来',
    region: '中华老字号 · 始创于 1952',
    logo: '/assets/logos/nanning-hotel-xiaodulai.png',
    dark: true,
  },
  {
    name: '南丹 · 丹炉山 1603',
    region: '河池南丹 · 明代炼丹秘境',
    logo: '/assets/logos/danlushan-calligraphy.png',
    dark: false,
  },
];

/**
 * Guanglv HQ Digital Exhibition Hall Modal (广旅数字展厅实景弹窗):
 * Externalizes interior interaction cleanly — real DJI aerial showcase + official brand matrix
 * + first Guanglv Explorer Passport Stamp ceremony!
 */
export const ExhibitionModal: React.FC<ExhibitionModalProps> = ({
  onClose,
  onStampEarned,
}) => {
  const open = useHudStore((s) => s.exhibitionOpen);
  const hqStamped = useHudStore((s) => s.hqStamped);
  const stampedLandmarks = useHudStore((s) => s.stampedLandmarks);
  const setHqStamped = useHudStore((s) => s.setHqStamped);
  const [stampingAnim, setStampingAnim] = useState(false);

  const hubLandmarks = [
    { id: 'hq-exhibition-pillar', label: '总部展厅' },
    { id: 'nanning-hotel-pillar', label: '南宁饭店' },
    { id: 'yongjiang-bridge-pillar', label: '邕江观景' },
  ];

  if (!open) return null;

  const handleStamp = () => {
    if (hqStamped) return;
    setStampingAnim(true);
    setHqStamped(true);
    onStampEarned();
    window.setTimeout(() => setStampingAnim(false), 750);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#092226]/55 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-teal-700/20 bg-[#fbfdf9]/95 p-5 text-[#0f2926] shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-teal-900/10 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-teal-700/15 bg-white p-1.5 shadow-sm">
              <img
                src="/assets/logos/guanglv-group.png"
                alt="广西旅游发展集团"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black tracking-tight text-[#0f2926]">
                  广西旅发集团 · 数字风采展厅
                </h2>
                <span className="rounded-full bg-teal-600/12 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                  总部地标打卡点
                </span>
              </div>
              <p className="text-xs text-[#476661]">
                实景航拍巡礼 · 旗下重点文旅产业矩阵 · 探索护照首枚印章
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-teal-900/10 bg-white/80 text-base font-bold text-[#0f2926] transition hover:bg-teal-50"
            aria-label="关闭展厅"
          >
            ✕
          </button>
        </div>

        {/* Real DJI Aerial Showcase + Passport Stamp Panel */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-5">
          <div className="relative overflow-hidden rounded-2xl border border-teal-900/10 bg-slate-900 shadow-md sm:col-span-3">
            <video
              src="/assets/media/guanglv-hq-aerial-clip.mp4"
              poster="/assets/media/guanglv-hq-aerial.jpg"
              autoPlay
              loop
              muted
              playsInline
              controls
              className="aspect-video h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-white/88 px-2.5 py-0.5 text-[11px] font-bold text-teal-900 shadow-sm backdrop-blur">
              广旅总部实景航拍
            </div>
          </div>

          {/* Explorer Passport First Stamp Ceremony */}
          <div className="flex flex-col justify-between rounded-2xl border border-amber-500/25 bg-gradient-to-br from-[#fffdf5] via-[#f7fbf9] to-[#edf8f5] p-4 shadow-sm sm:col-span-2">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold tracking-wide text-teal-800">
                  广旅探索护照
                </span>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  已点亮 {stampedLandmarks.length}/6
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#476661]">
                欢迎抵达「广旅总部活力城」！完成总部展厅打卡即可盖下探索护照首枚官方印章，累计积分可兑换「一键游广西」文旅礼遇。
              </p>
            </div>

            <div className="my-3 flex items-center justify-center">
              <div
                className={[
                  'relative flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 border-dashed transition-all duration-500',
                  hqStamped
                    ? 'scale-100 border-teal-600 bg-teal-600/10 text-teal-800 shadow-md'
                    : 'border-teal-800/25 bg-white/70 text-teal-800/45',
                  stampingAnim ? 'scale-125 rotate-[-14deg]' : '',
                ].join(' ')}
              >
                {hqStamped ? (
                  <>
                    <img
                      src="/assets/logos/guanglv-group.png"
                      alt="广旅印章"
                      className="h-11 w-11 object-contain"
                    />
                    <span className="mt-0.5 text-[10px] font-black tracking-wider text-teal-800">
                      总部已打卡
                    </span>
                  </>
                ) : (
                  <span className="text-center text-[11px] font-bold leading-tight">
                    首枚印章
                    <br />
                    待盖章
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleStamp}
              disabled={hqStamped}
              className={[
                'w-full cursor-pointer rounded-xl py-2.5 text-xs font-extrabold tracking-wide shadow-sm transition',
                hqStamped
                  ? 'cursor-default border border-teal-600/25 bg-teal-50 text-teal-800'
                  : 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white hover:brightness-105 active:scale-98',
              ].join(' ')}
            >
              {hqStamped ? '✓ 总部已盖章 · 广旅积分 +100' : '盖下广旅总部首枚护照印章'}
            </button>

            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
              {hubLandmarks.map((lm) => {
                const done = stampedLandmarks.includes(lm.id);
                return (
                  <span
                    key={lm.id}
                    className={[
                      'rounded-full px-2 py-0.5 text-[10px] font-bold',
                      done
                        ? 'bg-emerald-600/15 text-emerald-800'
                        : 'bg-slate-200/70 text-slate-500',
                    ].join(' ')}
                  >
                    {done ? '✓ ' : '○ '}
                    {lm.label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Official Brand Matrix */}
        <div className="mt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0f2926]">
              广旅集团旗下重点文旅品牌矩阵
            </h3>
            <span className="text-[11px] text-[#476661]">官方正版标识 · 驶入北向高速直达产业世界</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {GUANGLV_BRAND_MATRIX.map((brand) => (
              <div
                key={brand.name}
                className="flex flex-col overflow-hidden rounded-2xl border border-teal-900/10 bg-white shadow-xs transition hover:border-teal-600/35"
              >
                <div
                  className={[
                    'flex h-20 items-center justify-center p-3',
                    brand.dark ? 'bg-[#0f242b]' : 'bg-[#fafaf7]',
                  ].join(' ')}
                >
                  <img
                    src={brand.logo}
                    alt={brand.name}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="border-t border-teal-900/8 px-3 py-2">
                  <div className="truncate text-xs font-extrabold text-[#0f2926]">
                    {brand.name}
                  </div>
                  <div className="truncate text-[10px] text-[#476661]">{brand.region}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
