# Accompanist Studio · 司琴综合练习工作台

[![在线演示](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E6%BC%94%E7%A4%BA-%E7%82%B9%E6%AD%A4%E6%89%93%E5%BC%80-06b6d4)](https://icexue168-prog.github.io/accompanist-studio/)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b)](LICENSE)

给教会司琴 / 流行钢琴伴奏者准备的浏览器端练习工作台。**零构建、零依赖安装**，双击 `index.html` 就能用，也直接部署在 GitHub Pages 上。

> 和弦转调、律动织体、练耳、反应力训练、跟弹真实曲目 —— 五个模块共用一台虚拟钢琴和同一套音频引擎。

![预览](docs/preview.png)

---

## 为什么做这个

司琴的实际工作不是「弹对音」，而是在**几秒钟内**完成一串判断：这首歌什么调、这个和弦该用什么转位、副歌要不要加推力、进唱前那个空拍该补什么。

市面上的练习工具大多只解决其中一段。这个工作台把五件事放进同一个界面、共用同一个调性和同一台琴，让「想」和「弹」之间不留切换成本。

## 五个模块

| 模块 | 做什么 |
|---|---|
| **和弦实验室** | 12 调顺阶七和弦矩阵、色彩扩展、斜杠低音、3 种 Voicing 排列（密集 / 开放 / 平滑声部连接），可编排和弦进行并循环试听 |
| **律动织体** | 4 种伴奏织体（主歌铺底 / 八分分解 / 副歌柱式 / 6/8 摇摆），三轨混音，BPM 50–140、支持 4/4、3/4、6/8 |
| **练耳** | 首调双音听辨、4 小节和弦进行听辨，答案直接在键盘上弹出来 |
| **训练营** | 反应力抢答、减法跟弹（逐步撤掉提示）、情绪提词器（16 小节）、加花提速（循环自动升 BPM） |
| **跟弹** | 导入简谱 DSL 或粘贴任意歌曲源码，播放旋律线 + 底鼓 + 节拍器，自己弹伴奏；可移调、循环、逐小节提词 |

## 键盘与输入

- 屏幕键盘 C3–B4 两个八度，鼠标点击或电脑键盘均可弹奏
- **Web MIDI**：接入 MIDI 键盘后自动识别，和弦判定按实际音高集合匹配（20 个和弦模板）
- 实时和弦反查：不管你怎么按，都能告诉你现在是什么和弦、缺哪个音、可以换成什么转位

### 快捷键

| 键 | 功能 |
|---|---|
| `Space` | 播放 / 停止 |
| `R` | 重置当前训练 |
| `↑` `↓` | BPM ±1 |
| `←` `→` | 切换调性 |
| `Esc` | 关闭弹窗 / 抽屉 |

## 本地运行

```
双击 index.html
```

就这一步。没有 `npm install`，没有打包，没有 `type="module"`（所以 `file://` 下不会触发 CORS）。

文件按顺序用普通 `<script>` 加载：

```
index.html      结构 + CDN（Tailwind / Tone.js / Lucide）
style.css       Ethereal Lumens 视觉系统、琴键质感、Dock 动画
theory.js       音级、顺阶和弦、Voicing、和弦反查
audio.js        Tone.js 音频引擎：电钢 / Pad / 鼓组 / 序列调度
practice.js     练耳题库、四大训练营状态机、MIDI 监听
song.js         简谱 DSL 解析、移调、拍点生成
youtube.js      YouTube Data API 封装、错误翻译、本地中转发现
app.js          UI 渲染、事件绑定、快捷键、localStorage
yt-proxy.js     （可选）本机 API 中转，解决浏览器不走代理的问题
```

## 跟弹模块：谱面格式

从「识别谱子」工具复制出来的文本可以直接粘贴进来，格式如下：

```
Title: 你的名字
Key: 1=C
Time: 4/4
BPM: 76

[Am7]3 5 6 5 | [Fmaj7]1 2 3 - | [C]5 3 2 1 | [G]2 - - - |
L: 你的名字 刻在心上
```

- `0` 休止、`-` 延音、`_` 八分音符
- `Key: 1=C` 决定唱名映射，移调时和弦名与小节提词同步更新
- `L:` 行是歌词，字数少于小节数×2 时按小节对齐，否则均匀铺开

## YouTube 搜索（可选）

抽屉里填入自己的 [YouTube Data API v3 Key](https://console.cloud.google.com/apis/credentials) 即可在应用内搜索参考伴奏并内嵌播放。

**三个必读的坑**（面板里也有引导）：

1. **Key 的「应用限制」要设为「无」**。用 `file://` 打开时浏览器不发 Referer，设了「网站」限制的 Key 会直接 403。
2. **要启用 YouTube Data API v3**。新项目默认没开，去「API 和服务 → 库」启用，等 1–2 分钟生效。
3. **国内直连 `googleapis.com` 不通**。搜索接口需要代理，只内嵌播放不受影响。免费配额 10,000 单位/天 ≈ 100 次搜索。

### 本机中转（国内推荐）

浏览器（尤其内嵌 webview）经常不走系统代理，直连必然超时。`yt-proxy.js` 让 Node 负责翻墙那一半，浏览器只连 `127.0.0.1`：

```
双击 启动中转.bat      # Windows，会自动找 Node 并探测可用线路
node yt-proxy.js       # 或者手动，默认端口 8787
```

启动后会自动尝试直连和 7897 / 7890 / 10809 / 1080 / 8080 等常见代理端口，挑最快的，并打印结果。工作台抽屉顶部出现**绿色「本地通道已接通」**就表示生效了。

> 在线版（GitHub Pages）走 HTTPS，浏览器对 `http://127.0.0.1` 的混合内容策略各版本不一，中转**不保证**可用。要稳定搜索请本地运行。

Key 只存在浏览器 `localStorage`，不会上传到任何地方。

## 音频

首次点击后才会 `Tone.start()`（浏览器策略要求）。信号链：

```
PolySynth(triangle) → lowpass 5200 → Volume → Reverb → Limiter(-1dB)
```

电钢包络 attack 0.02 / release 1.2，六音以上不破音。Warm Pad 用三层 `fattriangle` 微失谐 + lowpass 840 + chorus，切调时先降 0.45 秒再淡入 1.5 秒，避免硬切。

## 浏览器要求

Chrome / Edge 90+（Web MIDI 只在 Chromium 系可用，且需要 HTTPS 或 `localhost`）。Safari 与 Firefox 可正常使用除 MIDI 以外的功能。

## License

[MIT](LICENSE)
