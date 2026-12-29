# macOS 用自己的视频做动态壁纸

适用范围：macOS 26 (Tahoe) 及以上，Apple 芯片或 Intel。部分结论对 macOS 14+ 同样成立。

## 先说结论

1. **macOS 的墙纸设置只接受图片格式**（JPEG / PNG / HEIC / TIFF）。把 mp4 拖进去不会有任何反应，视频必须借道第三方机制。
2. 性能从省到费：
   - 替换系统 Aerial 视频（零额外进程）
   - Phosphene 开「仅在锁定屏幕」
   - Phosphene 默认（桌面持续解码）
   - 第三方叠层类应用（真正的性能断层）
3. **性能最好 ≠ 播放器最好，而是「压根不常播」**。见下面「为什么原生 Aerial 最省」。

## 为什么原生 Aerial 最省

macOS 自带的 Aerial 壁纸**在桌面并不会持续播放**：它只在锁屏 / 屏保唤醒前后播一段，之后就定格在一帧静止画面上；完整循环只发生在锁屏。

这是 Apple 自己设计的省电行为，不是 bug。你工作的大部分时间里，它就是一张照片。

所以「替换 Aerial 视频」这条路的开销等于系统原本的开销——解码它的 `WallpaperAgent` 进程你不装任何壁纸软件也一直在跑，不新增进程、不新增权限、不新增登录项。

## 方案对比

| 方案 | 谁在解码 | 桌面何时动 | 额外负担 | 适用 |
|---|---|---|---|---|
| 替换 Aerial `.mov` | 系统 WallpaperAgent | 解锁、切空间时动一下，随后定格；锁屏完整循环 | 零 | 只想要原生观感、能接受牺牲一个系统自带壁纸 |
| Phosphene · 仅锁屏 | 同一套系统管线 | 桌面始终静帧，仅锁屏播放 | 极低（多一个菜单栏 App，可完全退出） | **推荐** |
| Phosphene · 默认 | 同一套系统管线 | 桌面和锁屏一直循环 | 中等（持续占用 GPU 解码） | 想随时看到它动 |
| 第三方叠层类（WaifuX / Wallper / ScreenPlay 等） | App 自己的进程，在桌面图标下画一层窗口 | 全程播放，暂停逻辑各家自己实现 | 最高（常驻进程 + 往往要屏幕录制权限） | 需要 Wallpaper Engine 场景等重度玩法 |

> Phosphene 走的是和 Apple 航拍壁纸同一条管线（私有框架 `WallpaperExtensionKit`），所以理论开销和原生一致。
> 但它**默认是桌面 + 锁屏持续播放**，比原生 Aerial 的「播一段就定格」更费电——想追平原生，得手动开「仅在锁定屏幕」。

## 方案 A：Phosphene（推荐）

开源（MIT），把视频注册进系统墙纸列表，所以你在「系统设置 › 墙纸」里能像选苹果自带壁纸一样选它。退出 App（甚至 ⌘Q）后壁纸照常播放，因为真正干活的是系统的 `WallpaperAgent`。

### 安装

```bash
brew install --cask phosphene
```

要求 macOS 26+。⚠️ 有个同名坑：另一个叫「Phosphene / 光幻」的是 AI 视频生成 App，cask 指向的是壁纸那个（主页 `kagerou.glass/phosphene`）。

### 导入视频（常规做法）

1. 点菜单栏的 Phosphene 图标 → **Add a video to the library**，选你的视频（mp4 / mov / m4v，H.264 或 HEVC 都行）
2. 打开 **系统设置 › 墙纸**，在 Phosphene 分组里点你的视频
3. 想省电就在 Phosphene 里打开 **Only on Lock Screen**（仅在锁定屏幕）

### 导入视频（没有 GUI 权限时）

命令行 / 自动化环境拿不到辅助功能和录屏权限，点不了文件选择器。这时可以直接按它的库格式把文件写进去——**库是目录扫描式的，扩展会自己重建索引，不用手写索引文件**。

库位置：

```
~/Library/Containers/glass.kagerou.phosphene.extension/Data/Documents/
├── videos/
│   └── <UUID>/                  # 目录名必须是合法 UUID
│       ├── your-video.mp4       # 视频文件
│       └── metadata.json        # 条目元数据
├── library.json                 # 扩展自己重建的索引，别手写
├── phosphene-prefs.json         # 偏好设置
├── phosphene-state.json         # 当前选中的墙纸（只读，别改）
└── extension.log                # 排错日志
```

`metadata.json` 的结构（源码里的 `VideoEntry`）：

```json
{
  "id": "<UUID，必须和所在目录名一致>",
  "name": "显示名称",
  "filename": "your-video.mp4",
  "duration": 10.08,
  "fps": 25.0,
  "resolution": [3840, 2160],
  "dateAdded": 800000000.0
}
```

**两个容易写错的坑：**

- `resolution` 是 **数组** `[宽, 高]`，不是 `{"width":…,"height":…}`。Swift 的 `CGSize` 的 `Codable` 用的是无键容器，写成字典会解码失败（`Expected to decode Array<Any> but found a dictionary instead`）。
- `dateAdded` 是 **距 2001-01-01 00:00:00 UTC 的秒数**（Swift `Date` 的默认编码），不是 Unix 时间戳。Python 里换算：`time.time() - 978307200`。

写完之后让扩展重新扫描：

```bash
killall WallpaperAgent
```

然后看 `extension.log` 确认，出现 `asset=你的文件名` 就说明已经被识别。库里有视频后，系统选择器里那个「添加视频」占位瓦片会**回退到库里的第一个视频**——所以你可能看到它已经在播了，但那是回退，不是正式选中；还是去「系统设置 › 墙纸」点一下真正的瓦片。

### 偏好设置

`phosphene-prefs.json` 里和性能直接相关的两个键：

| 键 | 作用 |
|---|---|
| `alwaysPauseDesktop` | `true` = 桌面始终静帧，只有锁屏播放（**这就是「仅在锁定屏幕」**） |
| `pauseWhenOccluded` | `true` = 桌面被窗口完全遮挡时暂停 |

改完 `killall WallpaperAgent` 生效。改之前建议先备份这个文件——App 运行时可能用自己内存里的旧值覆盖回去，所以**先退出 App 再改**。

## 方案 B：替换 Aerial 视频（零依赖）

不想装任何软件的话，可以把自己的视频顶替成某个系统 Aerial 壁纸的视频文件。

1. 去「系统设置 › 墙纸」下载一个 Aerial 动态壁纸，让缓存目录里有内容
2. **备份**要替换的那个文件
3. 把你的视频改成和原文件一模一样的文件名，放进去
4. 回「系统设置 › 墙纸」选中那个 Aerial

缓存目录：

```
~/Library/Application Support/com.apple.wallpaper/aerials/videos/<UUID>.mov
```

**mp4 可以直接改名成 `.mov`**，不用转码——`.mov` 和 `.mp4` 容器基本同构，AVFoundation 认的是内容不是扩展名。想确认的话：

```bash
cp your-video.mp4 /tmp/test.mov && qlmanage -t -s 300 -o /tmp /tmp/test.mov
```

能出缩略图就说明系统读得懂。真要转码的话，H.264 + AAC 最稳。

代价：牺牲一个系统自带壁纸；系统更新可能把文件还原（壁纸变回原样，不会有别的坏影响）；回滚就是把备份文件放回去。

## 怎么实测性能

别凭感觉，直接测。锁屏 / 桌面两种状态下各跑一次对比：

```bash
sudo powermetrics --samplers gpu_power -i 1000
```

或者用「活动监视器 › 能耗」页看 GPU 相关的能耗曲线。

## 排错

| 症状 | 处理 |
|---|---|
| 壁纸灰屏、卡住、播错视频 | 菜单栏 Phosphene → **Restart Wallpaper Agent**，等价于 `killall WallpaperAgent`（快速连续切换壁纸时系统 `WallpaperAgent` 会状态错乱，这是 Apple 侧的问题） |
| 设置里预览显示系统默认壁纸 | 扩展注册记录失效。重新注册再重启代理：`/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f /Applications/Phosphene.app && killall WallpaperAgent` |
| 循环衔接处跳一下 | 视频首尾帧对不上。挑动作舒缓的素材，或者做首尾帧对齐 |
| 画面被裁掉一圈 | 视频是 16:9 而屏幕是 16:10 之类，铺满时会裁掉两侧。要完美贴合就先把视频裁成屏幕比例 |
| 低电量模式下不动 | 低电量模式会暂停壁纸动画，这是系统行为 |

## 版权提醒

用动画角色、影视片段等版权素材做壁纸，自己桌面看没问题。**别拿它做公开直播的背景，也别二次分发。**
