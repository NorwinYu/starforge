import { DEFAULT_SETTINGS, QUALITIES, setSetting, settings, type Quality, type Settings } from '../platform/settings';

/** One save slot as the menus list it. */
export interface SlotInfo {
  /** 0 is the automatic save; 1 to SLOT_COUNT are the player's own. */
  slot: number;
  empty: boolean;
  /** When it was written, as the player reads it; empty for a save from before saves were dated. */
  when: string;
  /** Where in the act it stands. */
  detail: string;
}

/** The player's own save slots; slot 1 is also the one F5 and F9 use. */
export const SLOT_COUNT = 5;

export interface MenuActions {
  /** Leave the pause menu, back to the game. */
  resume(): void;
  /** From the title: start the act from its opening. */
  play(): void;
  /** From the title: carry on from the most recent save. */
  carryOn(): void;
  /** Start the act again from its opening. */
  restart(): void;
  /** Back to the title screen. */
  toTitle(): void;
  save(slot: number): void;
  load(slot: number): void;
  /** Every slot, the automatic one first. */
  slots(): Promise<SlotInfo[]>;
  /** After the act is won: close the screen and roam the world. */
  explore(): void;
  /** A button was pressed. */
  click(): void;
}

export interface PauseInfo {
  quest: string;
  time: string;
}

export interface EndInfo {
  won: boolean;
  rows: Array<[string, string]>;
  /** Is there an automatic save to go back to (after a defeat)? */
  canLoad: boolean;
}

type Screen = 'none' | 'title' | 'pause' | 'save' | 'load' | 'settings' | 'end' | 'confirm';

function el(tag: string, cls: string, parent: HTMLElement): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

/**
 * The screens around the game (docs/04 §12): the title, the pause menu with its save, load and settings
 * pages, the confirmation before work is thrown away, and the screen at the end of the act. Plain page
 * elements over the frame; the game pauses its loop while one is up and hands the keys it reads to back().
 */
export class Menu {
  private readonly actions: MenuActions;
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly carryOnBtn: HTMLButtonElement;
  private readonly pause: HTMLElement;
  private readonly pauseQuest: HTMLElement;
  private readonly pauseTime: HTMLElement;
  private readonly page: HTMLElement;
  private readonly pageHead: HTMLElement;
  private readonly pageBody: HTMLElement;
  private readonly end: HTMLElement;
  private readonly endHead: HTMLElement;
  private readonly endName: HTMLElement;
  private readonly endLine: HTMLElement;
  private readonly endRows: HTMLElement;
  private readonly endNext: HTMLElement;
  private readonly endButtons: HTMLElement;
  private readonly confirm: HTMLElement;
  private readonly confirmText: HTMLElement;
  private readonly toastEl: HTMLElement;
  private toastTimer = 0;
  private confirmGo: () => void = () => {};
  private screenNow: Screen = 'none';
  /** Where a page (save, load, settings) or the confirmation goes back to. */
  private parent: Screen = 'pause';
  private lastEnd: EndInfo | null = null;
  /** Bumped every time a page is opened, so that a list of slots that arrives late for an old page is dropped. */
  private ticket = 0;

  constructor(ui: HTMLElement, actions: MenuActions) {
    this.actions = actions;
    this.root = el('div', 'menu', ui);
    const button = (parent: HTMLElement, text: string, go: () => void, cls = ''): HTMLButtonElement => {
      const b = el('button', 'mbtn' + (cls ? ' ' + cls : ''), parent) as HTMLButtonElement;
      b.textContent = text;
      b.addEventListener('click', () => {
        this.actions.click();
        go();
      });
      return b;
    };

    /* The title: the name of the game over the live world, and what can be done from here. */
    this.title = el('div', 'menu-title', this.root);
    const mark = el('div', 'mark', this.title);
    el('div', 'name', mark).textContent = '铸星';
    el('div', 'act', mark).textContent = '第一幕 · 夺回';
    el('div', 'line', mark).textContent = '母星冰封三百年。矿井塌了，你和一台报废的工程机甲一起被顶出了井口。';
    const titleList = el('div', 'list', this.title);
    this.carryOnBtn = button(titleList, '继续游戏', () => this.actions.carryOn(), 'main');
    button(titleList, '新的旅程', () => this.actions.play(), 'main');
    button(titleList, '读取存档', () => this.openPage('load', 'title'));
    button(titleList, '设置', () => this.openPage('settings', 'title'));
    /* Beside the title, not inside it: the title is moved with a transform, which would carry a fixed line along. */
    el('div', 'menu-foot', this.root).textContent = '鼠标与键盘 · 推荐 1440×900 以上 · 游戏中按 F1 查看按键';

    /* The pause menu. */
    this.pause = el('div', 'menu-box menu-pause', this.root);
    el('div', 'head', this.pause).textContent = '暂停';
    this.pauseQuest = el('div', 'quest', this.pause);
    this.pauseTime = el('div', 'time', this.pause);
    const pauseList = el('div', 'list', this.pause);
    button(pauseList, '继续', () => this.actions.resume(), 'main');
    button(pauseList, '存档', () => this.openPage('save', 'pause'));
    button(pauseList, '读档', () => this.openPage('load', 'pause'));
    button(pauseList, '设置', () => this.openPage('settings', 'pause'));
    button(pauseList, '重新开始', () => this.ask('从第一幕的开头重新开始？没有存下的进度会丢失。', () => this.actions.restart()));
    button(pauseList, '返回标题', () => this.ask('返回标题画面？没有存下的进度会丢失。', () => this.actions.toTitle()));
    el('div', 'hint', this.pause).innerHTML = '<span class="cap">Esc</span>继续';

    /* One box for the save, load and settings pages: a heading, a body, and the way back. */
    this.page = el('div', 'menu-box menu-page', this.root);
    this.pageHead = el('div', 'head', this.page);
    this.pageBody = el('div', 'body', this.page);
    const pageFoot = el('div', 'foot', this.page);
    button(pageFoot, '返回', () => this.back());
    el('span', 'hint', pageFoot).innerHTML = '<span class="cap">Esc</span>返回';

    /* The end of the act, won or lost. */
    this.end = el('div', 'menu-end', this.root);
    const endBox = el('div', 'box', this.end);
    this.endHead = el('div', 'act', endBox);
    this.endName = el('div', 'name', endBox);
    this.endLine = el('div', 'line', endBox);
    this.endRows = el('div', 'rows', endBox);
    this.endNext = el('div', 'next', endBox);
    this.endButtons = el('div', 'list', endBox);

    this.confirm = el('div', 'menu-box menu-confirm', this.root);
    this.confirmText = el('div', 'text', this.confirm);
    const confirmList = el('div', 'row', this.confirm);
    button(confirmList, '确定', () => this.confirmGo(), 'main');
    button(confirmList, '取消', () => this.back());

    this.toastEl = el('div', 'menu-toast', ui);
  }

  /** Is any screen up? */
  get open(): boolean {
    return this.screenNow !== 'none';
  }

  get screen(): string {
    return this.screenNow;
  }

  showTitle(canCarryOn: boolean): void {
    this.carryOnBtn.style.display = canCarryOn ? '' : 'none';
    this.show('title');
  }

  showPause(info: PauseInfo): void {
    this.pauseQuest.textContent = info.quest;
    this.pauseTime.textContent = info.time;
    this.show('pause');
  }

  showEnd(info: EndInfo): void {
    this.lastEnd = info;
    this.end.classList.toggle('lost', !info.won);
    this.endHead.textContent = '第一幕 · 夺回';
    this.endName.textContent = info.won ? '完成' : '失败';
    this.endLine.textContent = info.won
      ? '霜脊倒下，主井的光柱直入轨道。母星醒了，而轨道上有东西在看着这里。'
      : '据点核心被摧毁。燧的声音断在了风雪里。';
    this.endRows.textContent = '';
    for (const [k, v] of info.rows) {
      const row = el('div', 'row', this.endRows);
      el('span', 'k', row).textContent = k;
      el('span', 'v', row).textContent = v;
    }
    this.endNext.textContent = info.won ? '第二幕 · 升空 · 待续' : '';
    this.endButtons.textContent = '';
    const button = (text: string, go: () => void, cls = ''): void => {
      const b = el('button', 'mbtn' + (cls ? ' ' + cls : ''), this.endButtons) as HTMLButtonElement;
      b.textContent = text;
      b.addEventListener('click', () => {
        this.actions.click();
        go();
      });
    };
    if (info.won) {
      button('继续探索', () => this.actions.explore(), 'main');
    } else if (info.canLoad) {
      button('读取自动存档', () => this.actions.load(0), 'main');
    }
    button('读档', () => this.openPage('load', 'end'));
    button('重新开始', () => this.actions.restart(), info.won || info.canLoad ? '' : 'main');
    button('返回标题', () => this.actions.toTitle());
    this.show('end');
  }

  close(): void {
    this.show('none');
  }

  /**
   * What Esc does: a page or the confirmation goes back to where it came from, the pause menu goes back
   * to the game. False when there is nowhere to go back to (the title, the end of the act).
   */
  back(): boolean {
    const s = this.screenNow;
    if (s === 'save' || s === 'load' || s === 'settings' || s === 'confirm') {
      if (this.parent === 'end' && this.lastEnd) this.showEnd(this.lastEnd);
      else this.show(this.parent);
      return true;
    }
    if (s === 'pause') {
      this.actions.resume();
      return true;
    }
    return false;
  }

  /** A short line in the corner that the game was saved; the game goes on under it. */
  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('on'), 2200);
  }

  dispose(): void {
    window.clearTimeout(this.toastTimer);
    this.root.remove();
    this.toastEl.remove();
  }

  private show(s: Screen): void {
    this.screenNow = s;
    if (s === 'title' || s === 'pause' || s === 'end') this.parent = s;
    /* A page keeps the backdrop of the screen it was opened from: the title's, the end's, or the darkened game. */
    const ctx = s === 'none' ? '' : this.parent;
    this.root.classList.toggle('on', s !== 'none');
    for (const c of ['title', 'pause', 'end']) this.root.classList.toggle('ctx-' + c, ctx === c);
    this.title.classList.toggle('on', s === 'title');
    this.pause.classList.toggle('on', s === 'pause');
    this.page.classList.toggle('on', s === 'save' || s === 'load' || s === 'settings');
    this.end.classList.toggle('on', s === 'end');
    this.confirm.classList.toggle('on', s === 'confirm');
  }

  private ask(text: string, go: () => void): void {
    this.confirmText.textContent = text;
    this.confirmGo = go;
    this.show('confirm');
  }

  private openPage(kind: 'save' | 'load' | 'settings', from: Screen): void {
    this.parent = from;
    const ticket = ++this.ticket;
    this.pageBody.textContent = '';
    this.page.dataset.kind = kind;
    if (kind === 'settings') {
      this.pageHead.textContent = '设置';
      this.fillSettings();
      this.show(kind);
      return;
    }
    this.pageHead.textContent = kind === 'save' ? '存档' : '读档';
    el('div', 'wait', this.pageBody).textContent = '正在读取存档…';
    this.show(kind);
    void this.actions.slots().then((list) => {
      if (ticket !== this.ticket || this.screenNow !== kind) return;
      this.pageBody.textContent = '';
      for (const info of list) {
        if (kind === 'save' && info.slot === 0) continue;
        const row = el('button', 'slot' + (info.empty ? ' empty' : ''), this.pageBody) as HTMLButtonElement;
        el('span', 'name', row).textContent = info.slot === 0 ? '自动存档' : '槽位 ' + info.slot + (info.slot === 1 ? ' · 快速存档 F5' : '');
        el('span', 'detail', row).textContent = info.empty ? '空' : info.detail;
        el('span', 'when', row).textContent = info.when;
        if (kind === 'load' && info.empty) row.disabled = true;
        row.addEventListener('click', () => {
          this.actions.click();
          if (kind === 'load') {
            this.actions.load(info.slot);
            return;
          }
          if (info.empty) this.actions.save(info.slot);
          else this.ask('覆盖槽位 ' + info.slot + ' 上的存档？', () => this.actions.save(info.slot));
        });
      }
    }).catch(() => {
      /* No storage here (a private window, a full disk): say so instead of waiting for a list that never comes. */
      if (ticket !== this.ticket || this.screenNow !== kind) return;
      this.pageBody.textContent = '';
      el('div', 'wait', this.pageBody).textContent = '读取存档失败：浏览器不允许使用本地存储';
    });
  }

  private fillSettings(): void {
    const body = this.pageBody;
    const row = (label: string): HTMLElement => {
      const r = el('div', 'set', body);
      el('span', 'k', r).textContent = label;
      return el('span', 'v', r);
    };
    const slider = (label: string, key: 'master' | 'music' | 'sfx' | 'sensitivity', lo: number, hi: number, scale: number): void => {
      const v = row(label);
      const input = el('input', '', v) as HTMLInputElement;
      input.type = 'range';
      input.min = String(lo);
      input.max = String(hi);
      input.step = '1';
      input.value = String(Math.round(settings[key] * scale));
      const out = el('span', 'num', v);
      out.textContent = input.value;
      input.addEventListener('input', () => {
        out.textContent = input.value;
        setSetting(key, Number(input.value) / scale);
      });
      input.addEventListener('change', () => setSetting(key, Number(input.value) / scale));
    };
    const toggle = (label: string, key: 'invertY' | 'subtitles' | 'showFps'): void => {
      const v = row(label);
      const b = el('button', 'tog', v) as HTMLButtonElement;
      const paint = (): void => {
        b.textContent = settings[key] ? '开' : '关';
        b.classList.toggle('lit', settings[key]);
      };
      paint();
      b.addEventListener('click', () => {
        this.actions.click();
        setSetting(key, !settings[key]);
        paint();
      });
    };
    slider('主音量', 'master', 0, 100, 100);
    slider('音乐', 'music', 0, 100, 100);
    slider('音效', 'sfx', 0, 100, 100);
    const q = row('画质');
    const names: Record<Quality, string> = { low: '低', medium: '中', high: '高' };
    const qs: HTMLButtonElement[] = [];
    for (const quality of QUALITIES) {
      const b = el('button', 'tog', q) as HTMLButtonElement;
      b.textContent = names[quality];
      b.classList.toggle('lit', settings.quality === quality);
      b.addEventListener('click', () => {
        this.actions.click();
        setSetting('quality', quality);
        for (let k = 0; k < qs.length; k++) qs[k].classList.toggle('lit', QUALITIES[k] === quality);
      });
      qs.push(b);
    }
    slider('鼠标灵敏度', 'sensitivity', 30, 250, 100);
    toggle('反转纵轴', 'invertY');
    toggle('字幕', 'subtitles');
    toggle('显示帧率', 'showFps');
    const foot = el('div', 'set reset', body);
    const reset = el('button', 'tog', foot) as HTMLButtonElement;
    reset.textContent = '恢复默认';
    reset.addEventListener('click', () => {
      this.actions.click();
      const keys: Array<keyof Settings> = ['master', 'music', 'sfx', 'quality', 'sensitivity', 'invertY', 'subtitles', 'showFps'];
      for (const k of keys) setSetting(k, DEFAULT_SETTINGS[k] as never);
      this.pageBody.textContent = '';
      this.fillSettings();
    });
  }
}
