export interface SpdxAuditRecord {
  component: string;
  source: string;
  license: 'MIT' | 'Apache-2.0' | 'ISC' | 'CC0-1.0' | 'Project-Original';
  usage: string;
  gplFree: true;
}

export const M5_SPDX_AUDIT_LIST: readonly SpdxAuditRecord[] = [
  {
    component: 'matter-js (^0.20.0)',
    source: 'https://github.com/liabru/matter-js (npm)',
    license: 'MIT',
    usage: '《合成广西大水果》2D 刚体碰撞、重力滚动与物理合成引擎',
    gplFree: true,
  },
  {
    component: '@types/matter-js (^0.19.6)',
    source: 'DefinitelyTyped (npm)',
    license: 'MIT',
    usage: 'matter-js TypeScript 类型定义',
    gplFree: true,
  },
  {
    component: '3D 邕江实景钓鱼控制器 (fishing-3d.ts)',
    source: '自研实现（设计灵感参考 MIT bridge-mind/tideline 与 MIT littensy/fishing-minigame）',
    license: 'MIT',
    usage: '3D 抛竿抛物线、动态弯曲钓竿、鱼线、浮漂涟漪水花、张力拉鱼条与八桂图鉴',
    gplFree: true,
  },
  {
    component: '《八桂风物叠层三消》核心算法 (BaguiMatch3Game.tsx)',
    source: '自研纯 TS 实现（算法思路参考 MIT chenxch/xlegex）',
    license: 'MIT',
    usage: '多层立体阴影遮挡判定、7 格暂存槽、可解性配对发牌与道具系统',
    gplFree: true,
  },
  {
    component: '《建造广旅大厦 / 侗族鼓楼叠叠乐》 (DrumTowerStackGame.tsx)',
    source: '自研 Canvas 2.5D 实现（机制参考 MIT artginzburg/stack 与 MIT iamkun/tower_game）',
    license: 'MIT',
    usage: '等距建筑堆叠、精准连击光环、物理裁切坠落与双建筑主题皮肤',
    gplFree: true,
  },
  {
    component: '受控 H5 沙箱壳 & 《八桂风物 2048》示例',
    source: '自研实现（2048 规则参考 MIT gabrielecirulli/2048）',
    license: 'MIT',
    usage: 'Html5SandboxHost iframe postMessage 分数回传扩展协议验证',
    gplFree: true,
  },
  {
    component: '广旅官方景区与老字号 Logo (/assets/logos/*.png)',
    source: '项目内置官方品牌一手素材',
    license: 'Project-Original',
    usage: '《八桂风物叠层三消》图块与广旅文旅礼遇券视觉标识',
    gplFree: true,
  },
  {
    component: 'Web Audio 程序化钓鱼与小游戏音效 (sound-fx.ts)',
    source: '100% Web Audio API 实时程序化合成（0 外部音频文件）',
    license: 'MIT',
    usage: '抛竿、入水、咬钩水花、收线棘轮、水果合成、叠楼音阶反馈',
    gplFree: true,
  },
  {
    component: '核销二维码 SVG 生成器 (qr-svg.ts)',
    source: '100% 自研轻量 QR 矩阵编码实现',
    license: 'MIT',
    usage: '文旅礼遇券本地离线可扫描二维码渲染与 /redeem/:code 模拟核销直达',
    gplFree: true,
  },
];
