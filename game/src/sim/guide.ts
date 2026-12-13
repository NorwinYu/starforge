/**
 * The quest line of the first act (docs/01 section 2, passages 1-1 to 1-4). Sui, the old engineering
 * core, walks the player through the verbs of the game and then follows the act's four goals. Like
 * the goals the line is read off the state of the battle: a step is passed the moment its condition
 * holds, so nothing can be missed and nothing can be done twice.
 */
export const GUIDE_WAKE = 0;
export const GUIDE_SMELT = 1;
export const GUIDE_HUNT = 2;
export const GUIDE_CORE = 3;
export const GUIDE_BUILD = 4;
export const GUIDE_CREW = 5;
export const GUIDE_NEST = 6;
export const GUIDE_REALM = 7;
export const GUIDE_RADAR = 8;
export const GUIDE_FAR_NEST = 9;
export const GUIDE_BLOCKADE = 10;
export const GUIDE_WELL = 11;
export const GUIDE_BOSS = 12;
export const GUIDE_COUNT = 13;
/** Where the line starts when the opening is skipped: the first of the act's goals. */
export const GUIDE_FIRST_GOAL = GUIDE_NEST;

/** How far the hero must walk before Sui believes the machine still works, in metres. */
export const WAKE_STEPS = 6;
/** How many buildings the player must raise, and how many people train, before the line moves on. */
export const BUILD_GOAL = 2;
export const CREW_GOAL = 1;
/** Seconds the hero must stand at the core to bring it back online, and how close that is, in metres. */
export const CORE_REPAIR_TIME = 3;
export const CORE_REACH = 44;

export interface GuideStep {
  /** Which passage of the act the step belongs to. */
  part: string;
  title: string;
  /** What Sui says when the step begins. */
  say: string;
  /** What the player has to do. */
  goal: string;
}

export const GUIDE_STEPS: GuideStep[] = [
  {
    part: '1-1 矿井',
    title: '醒过来',
    say: '醒醒，矿工。矿井塌了，是我把你和这台报废的工程机甲一起顶出井口的。走两步给我看看，它还能不能动。',
    goal: '让机甲走起来：按 Tab 亲自上阵，WASD 移动（也可以右键下令）',
  },
  {
    part: '1-1 矿井',
    title: '第一具星骸',
    say: '井口边那具碎晶兽刚死不久，星骸里还剩着能量。走过去，按 F，把它熔进你的身体里。',
    goal: '走到星骸旁，按 F 熔炼',
  },
  {
    part: '1-1 矿井',
    title: '猎杀',
    say: '熔炼只是开头。荒野里游荡的一阶碎晶兽不是你的对手：打倒一头，再把它也熔掉。',
    goal: '打倒一头星兽',
  },
  {
    part: '1-2 地表',
    title: '修复核心',
    say: '据点核心还在待机，三百年没人碰过它。走到核心旁边按 E，把它唤醒——不然这地方连电都没有。',
    goal: '回到据点核心旁，按 E 修复',
  },
  {
    part: '1-2 地表',
    title: '重建据点',
    say: '核心醒了，它记得所有蓝图。先建两座设施：按数字键选中，在空地上左键放下。',
    goal: '建造 2 座设施',
  },
  {
    part: '1-2 地表',
    title: '第一批人手',
    say: '据点的人归你调遣。选中兵营，训练一名部下。以后的杂兵交给他们，大场面留给你自己。',
    goal: '训练 1 名部下',
  },
  {
    part: '1-3 晶巢',
    title: '清剿晶巢',
    say: '外围那些晶巢在养星兽。清掉最近的一座，它会留下一具星骸。',
    goal: '清剿一座晶巢',
  },
  {
    part: '1-3 晶巢',
    title: '铸身突破',
    say: '熔炼星骸攒进化点，三重修满，再用三具一阶星骸突破到熔炉境。材料要留着：站在星骸旁按 X 收进身上，按 F 才是熔掉。到那时你才不用靠这台机甲。',
    goal: '铸身突破到熔炉境',
  },
  {
    part: '1-3 晶巢',
    title: '雪下的埋伏',
    say: '荒野的雪下埋着埋伏，等你走近了才跳出来。造一座雷达站：420 米内的埋伏会现形，先看见的先动手。',
    goal: '建造 1 座雷达站',
  },
  {
    part: '1-3 晶巢',
    title: '冰湖对岸的巢',
    say: '南边冰湖对岸那座巢里站着一头晶簇巨兽，绕过去要横穿半张地图。炮兵车能在它的守卫够不着的地方开炮，或者把机甲空降到它身边。',
    goal: '摧毁冰湖对岸的晶巢（炮兵车或空降机甲最省事）',
  },
  {
    part: '1-4 地脉井',
    title: '静井的封锁',
    say: '主井不是想点就能点的。静井的人一直盯着它，认定点燃地脉井会再招来星陨。走到静井核心旁按 C 说服岑寂；说不通，就把他们的核心拆了。',
    goal: '解除静井的封锁：说服（核心旁按 C）或摧毁静井核心',
  },
  {
    part: '1-4 地脉井',
    title: '点燃主井',
    say: '封锁解除了。主井就在那里。走到光环里按 L，地热会重新流进整片大陆。做好准备：整片荒野都会来看。',
    goal: '走到主井光环里，按 L 点燃',
  },
  {
    part: '1-4 地脉井',
    title: '击杀霜脊',
    say: '它醒了。潮水是它带来的，潮水也听它的：杀掉霜脊，引潮就停。',
    goal: '击杀霜脊',
  },
];
