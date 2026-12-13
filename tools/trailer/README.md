# 宣传片工具

把游戏本身逐帧拍下来，配上用代码合成的配乐，剪成一条片子。画面全部来自真实游戏（同一份代码、同一个场景），不是另做的一套渲染；仓库里没有音频文件，也没有为宣传片单独准备的图片。

## 三步

| 步骤 | 命令 | 产物 |
|---|---|---|
| 抓帧 | 先开着 `npm run dev`，再 `node tools/trailer/capture.mjs` | `build/trailer/frames/<镜头>/NNNN.jpg` |
| 配乐 | `node tools/trailer/audio.mjs` | `build/trailer/score.wav` |
| 合成与校验 | `node tools/trailer/encode.mjs --check` | `build/trailer/starforge-trailer.mp4` |

`npm run trailer` 依次跑这三步。抓帧约 9 分钟，合成加校验约 3 分钟。

## 文件

- `storyboard.mjs`：镜头表。每个镜头的名字、时长（小节数）、打开的地址、字幕和标题。抓帧和配乐都读它，所以剪辑点和音乐不会错位。计时按 100 拍每分钟的四拍小节，每个剪辑点都落在小节线上。
- `capture.mjs`：停掉游戏自己的循环，逐帧推进（每个视频帧是两步模拟加一次渲染，固定 1/30 秒），所以画面不取决于机器有多快。字幕、标题、遮幅和调色是盖在画布上的普通 DOM，会一起进截图。
- `audio.mjs`：逐个音符合成整条配乐，重音落在它所属的剪辑点上。
- `encode.mjs` 与 `encode.m`：把帧序列和配乐编码成 MP4，再把成片读回来做校验。

## 需要什么

- 抓帧：Node 22.12 以上、Playwright 的 Chromium（`npx playwright install chromium`）、开着 5174 端口的开发服务器。
- 配乐：只要 Node。
- 合成：macOS 加 Xcode 命令行工具（clang）。`encode.m` 用系统自带的 AVFoundation 编码，换平台需要换一个编码器；抓帧和配乐不受影响。
- 总览图与质检图：python3 加 Pillow。

## 常用变体

    node tools/trailer/capture.mjs fleet                 只抓一个镜头
    node tools/trailer/capture.mjs battle --every=6      每六帧取一帧，快速看
    node tools/trailer/capture.mjs well --every=36 --out=build/trailer/preview   快速看，另存一处
    node tools/trailer/audio.mjs                         重写配乐
    python3 tools/trailer/contact.py                     每个镜头一帧的总览图
    python3 tools/trailer/qa.py                          每个镜头三帧，分三张质检图

## 校验做了什么

`encode.mjs --check` 在合成之后读回成片：

1. 探测文件：要有视频轨和音频轨，时长与镜头表一致（误差不超过 0.05 秒）。
2. 每个镜头取两帧（25% 和 75% 处），加上全片的第一帧和最后一帧，从成片里解码出来与原抓帧比较。平均差超过 5/255 判失败；红、绿、蓝各自的均值偏移超过 2/255 也判失败（红蓝互换会在这里露出来）。
3. 同一时刻与后一帧比较，必须更远，否则说明成片错位了一帧。
4. 把成片的声音与配乐逐样本比较：偏移超过 2 毫秒或匹配度低于 0.95 判失败。

当前成片的实测值记在本地开发日志里。
