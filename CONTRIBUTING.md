# 参与开发

## 开始

需要 Node 22.12 以上和支持 WebGPU 的 Chrome。

    npm install
    npm run dev        # http://localhost:5174/

端口是 5174，不要改：端到端用例和宣传片抓帧都认这个端口。

## 提交前

    npm run check      # 类型检查、单元测试、仓库检查、素材清单校验，机器空闲时约 2.5 分钟
    npm run e2e        # 整套端到端，约 19 分钟

`npm run e2e` 会自己起一个 5174 端口的服务器，所以跑之前先停掉自己的 `npm run dev`。单跑一条用例用 `npx playwright test -g "用例名的一部分"`。

## 约定

- 文档先行。设计改动先改 `docs/`，重要取舍记入 `docs/00-overview.md` 第 9 节。
- 素材全部由仓库里的脚本生成。不要提交下载的或 AI 生成的图片、音频。改了生成脚本要跑 `npm run assets` 重建，并提交更新后的 `game/public/assets/manifest.json`。
- 术语以 `docs/01-world-story.md` 与 `docs/02-gameplay.md` 为准；游戏名、人名、地名、单位名不要与已存在的作品撞名。仓库不附带术语清单，本地有一份时用 `SF_TERMS=<路径> npm run check` 一并扫描。
- 模拟层（`game/src/sim`）不接触渲染，可以在 Node 里单独跑；上层调下层，下层不知道上层。
- 代码注释用英文；工具脚本里的注释与文档字符串保持纯 ASCII。

## 目录

    docs/    规划文档（00 到 05）
    game/    游戏本体：src、public/assets、tests
    tools/   资产生成、检查与宣传片脚本
    build/   中间产物，不入库

## 已知的限制

- 宣传片的合成一步用 macOS 的 AVFoundation，只在 macOS 上能跑；抓帧和配乐不受影响，见 `tools/trailer/README.md`。
- GitHub Actions 只做部署（类型检查、单元测试、构建、发布）；端到端用例与素材比对在本机跑。
