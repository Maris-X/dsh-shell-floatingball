# 安装与配置

本文假设你已经装了 **DeepSeek Harness 桌面版**，并且能找到它的数据目录（下文记为 `%DSH_HOME%`，
也就是 DSH 安装目录；不确定的话在 DSH 设置里能看到）。

---

## 一、安装插件本体

插件 **v1.1.6** 要求 DSH `^0.3.0-rc.2`，本次隔离测试使用 `0.3.0-rc.4`。旧版插件的适用范围见 [README](README.md)。

### 0. 最省事的方式（推荐）

**方式 A · 让 AI 帮你装。** 把这段整段复制给 AI 助手：

> 帮我在 DeepSeek Harness（DSH）里安装插件 `dsh-shell-floatingball`：
> 先核对待安装版本和宿主是否兼容，不兼容请停止。打开 DSH → 插件 → 添加插件，粘贴包名 `dsh-shell-floatingball` 安装；装完重启一次 DSH。
> 然后确认三件事：设置页出现「珍珠贝悬浮球」分组、桌面出现珍珠贝悬浮球、
> 左键打开球的状态面板，确认不再显示「未连接」。
> 桌面球是插件首次启动时自动从 GitHub Releases 下载的（约 75 MB）；
> 如果没出现，按 README 里「如果自动下载失败」那一节手动放一次。

**方式 B · 自己在 DSH 里粘包名。** 在 **插件 → 添加插件** 里粘一个包名就行，
剩下的事（放进 vendor、登记依赖、建 Junction）都由 DSH 自己做：

```
dsh-shell-floatingball
```

装完**重启一次 DSH**。

**方式 C · 从仓库装。** 把上面的包名换成 `github:Maris-X/dsh-shell-floatingball`。

下面 1~3 步是手动安装，只在你想改源码、或者 DSH 的自动安装出问题时才需要看。

### 1. 把仓库放进插件目录

```powershell
# 挑一个位置 clone，然后放进 profile 的 vendor 目录
git clone https://github.com/Maris-X/dsh-shell-floatingball.git
Copy-Item -Recurse .\dsh-shell-floatingball "$env:DSH_HOME\profiles\desktop\vendor\dsh-shell-floatingball"
```

目录名必须是 **`dsh-shell-floatingball`**（和 `package.json` 里的 `name` 一致）。

### 2. 在 profile 里登记

编辑 `%DSH_HOME%\profiles\desktop\package.json`，在 `dependencies` 里加一行：

```json
"dsh-shell-floatingball": "link:D:/DSH/profiles/desktop/vendor/dsh-shell-floatingball"
```

注意：

- 用**正斜杠**更稳（`D:/...`），反斜杠要写成 `D:\\...`
- `link:` 后面是**绝对路径**，指向第 1 步放仓库的位置
- 有些 DSH 版本还需要在 `node_modules` 里建一个指向同一目录的 Junction（没有就别建，重启后看日志）：

```powershell
cmd /c mklink /J "$env:DSH_HOME\profiles\desktop\node_modules\dsh-shell-floatingball" `
              "$env:DSH_HOME\profiles\desktop\vendor\dsh-shell-floatingball"
```

### 3. 重启 DSH

宿主侧代码（`index.js` / `cordis.patch.yml`）只在启动时加载，改完不重启不生效。
重启后进入 **设置**，应该能看到「珍珠贝悬浮球」分组。发起一次对话，在桌面球面板核对状态变化。
v1.1.0 对 `/state` 和 `/config` 启用认证。未登录、无专用凭据的请求返回 `401` 是正常行为，不能据此判断桌面球断线。

---

## 二、装桌面球（可选）

桌面球是独立进程，不装也能用设置页和状态接口。

### 方式 A：用打包好的（推荐给只是试试的人）

1. 插件 v1.1.6 请从 [Releases](https://github.com/Maris-X/dsh-shell-floatingball/releases) 下载 `dsh-shell-floatingball-v1.1.6-win64.zip`，没有对应附件时不要用旧包代替。
2. 解压到 `...\vendor\dsh-shell-floatingball\desktop-pet\dist\DSH珍珠贝悬浮球\`
3. 重启 DSH，让宿主启动桌面球并传入专用凭据。

> 请保留整个目录，包括 `_internal/pet-protocol.txt` 协议标记。多数时候你**不需要手动做这一步**：
> 插件第一次启动时会自己下载并解压；只有公司网络拦 GitHub 之类的情况下才需要手动放。

目录里应该长这样：

```
desktop-pet\dist\DSH珍珠贝悬浮球\
├── DSH珍珠贝悬浮球.exe
├── _internal\
├── anim\
├── sounds\
└── pet-config.json        ← 第一次启动自动生成
```

### 方式 B：自己构建

```powershell
cd vendor\dsh-shell-floatingball\desktop-pet
python -m pip install PySide6 pyinstaller
python -m PyInstaller pet.spec --noconfirm
powershell -ExecutionPolicy Bypass -File _pack_anim.ps1
# 产物在 desktop-pet\dist\DSH珍珠贝悬浮球\
```

构建需要 Python 3.10+；`_pack_anim.ps1` 负责把 `anim\` 和 `sounds\` 拷到 exe 旁边
（素材在 exe 同级目录，不在 `_internal` 里）。

### 方式 C：只跑源码，不打包

```powershell
cd vendor\dsh-shell-floatingball\desktop-pet
python pet.py
```

仅供界面调试。直接启动没有宿主下发的凭据，不能验证托管连接；源码模式也没有完整的单实例保护。

---

## 三、配置项全表

设置页能改的都在这里；也可以直接写进 `cordis.patch.yml` 的 `config`。

| 键 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `settingsFontSize` | 11–18 | `13` | 两端设置界面正文字号，单位为 px |
| `settingsTheme` | string | `system` | 两端设置界面共用，支持 `system`、`light` 和 `dark` |
| `enabled` | bool | `true` | 启用提示音，统一控制桌面和 DSH 进程提示音，静音时仍更新任务状态 |
| `soundEnabled` | bool | `true` | DSH 进程提示音开关 |
| `soundVolume` | 0~1 | `0.6` | 提示音总音量 |
| `soundOnSuccess` | bool | `true` | 完成时响 |
| `soundOnError` | bool | `true` | 出错时响 |
| `soundOnWaiting` | bool | `true` | 等待确认时响 |
| `activeWindowMs` | ms | `300000` | 完成后仍显示多久（0 = 立即回静息） |
| `includeSubagents` | bool | `false` | 子代理会话算不算 |
| `debugLog` | bool | `true` | 保留最近 100 条事件 |
| `petEnabled` | bool | `true` | 显示桌面球 |
| `petSize` | 28~256 | `70` | 球的直径（1px 步长） |
| `petShowLamp` | bool | `true` | 状态光晕 |
| `petShowProgress` | bool | `true` | 进度环 |
| `petShowBubble` | bool | `true` | 气泡 |
| `petSoundEnabled` | bool | `true` | 桌面球提示音 |
| `petSoundOnSuccess` | bool | `true` | 完成音 |
| `petSoundOnError` | bool | `true` | 出错音 |
| `petSoundOnWaiting` | bool | `true` | 等待音 |
| `petSoundSuccessVolume` | 0~1 | `1` | 完成音音量（再乘总音量） |
| `petSoundErrorVolume` | 0~1 | `1` | 出错音音量 |
| `petSoundWaitingVolume` | 0~1 | `1` | 等待音音量 |
| `petSoundSuccessFile` | string | `""` | 自定义完成音（空 = 内置） |
| `petSoundErrorFile` | string | `""` | 自定义出错音 |
| `petSoundWaitingFile` | string | `""` | 自定义等待音 |

自定义音效直接从桌面球右键设置页「选择…」挑文件即可：桌面球会用 ffmpeg（如果在 PATH 里）
转成 WAV 并归一化到 -19.5 LUFS，然后拷进 `sounds/custom/`。保存后两端共用音频，按 1% 调整音量。DSH 仅从插件音效目录读取音频，导入文件缺失时回退到内置 WAV。

---

## 四、排错

**设置页里没有「珍珠贝悬浮球」**

- `package.json` 的 `dependencies` 键名要正好是 `dsh-shell-floatingball`
- 目录名要和包名一致
- 改完必须重启 DSH；只看 `vendor` 里的 JS 有没有改是不够的

**桌面球不出现**

- 看 `...\vendor\dsh-shell-floatingball\desktop-pet\dist\DSH珍珠贝悬浮球\` 里有没有 exe
- 看 exe 同级有没有 `pet-error.log`（右键盘 → 退出 → 重开，日志会追加）
- 宿主日志里搜 `dsh-shell-floatingball`，会有「未找到桌面球 exe」「桌面球已启动 pid=…」这类记录

**球在跑但看不见**

- 位置可能落在屏幕外（换过显示器/分辨率）；删掉 `pet-config.json` 里的 `x`/`y`
  或整个文件，重启后会自动回到右下角

**改了球径/颜色没反应**

- 设置页的改动会推给桌面球，但如果桌面球没在跑，就只存在插件里；
  启动桌面球时会先把自己本机配置推回去

**端口对不上**

- 托管模式由宿主指定当前端口，不扫描其它端口。请确认使用配套桌面包并由 DSH 拉起，不要单独双击 EXE。
