/**
 * dsh-shell-floatingball — browser half (设置页 + 提示音).
 *
 * 2026-11-15: 页面内悬浮球（网页版悬浮球）已整体删除，本文件现在只保留：
 *   - 进程提示音（Web Audio 解码与桌面端共用的 WAV）；
 *   - 设置页「珍珠贝悬浮球」：开关、音量、桌面球参数、调试面板、试听。
 *
 * Talks to the host half through the frozen HTTP interface only:
 *   GET   /plugins/dsh-shell-floatingball/state
 *   GET   /plugins/dsh-shell-floatingball/config
 *   PATCH /plugins/dsh-shell-floatingball/config   (body: only the changed keys)
 *
 * Robustness: the whole plugin is defensive. A failure anywhere degrades to a
 * quiet small dot — it must never throw into the React/slot layer, because a
 * throw there is caught by SlotErrorBoundary and blanks the settings page.
 *
 * Hand-written ModuleLoader bundle — no build step required.
 * Pattern reference: dsh-self-improved client.js, maid-whale client.js.
 */
window.__ModuleLoader__.load({
  id: "dsh-shell-floatingball",
  factory: (require) => {
    "use strict";
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    var react = require("react");
    var h = react.createElement;

    // ── constants ─────────────────────────────────────────────────────────
    var PLUGIN_ID = "dsh-shell-floatingball";
    var NS = "dshWhaleBall";
    // Entry id of the "珍珠贝悬浮球" navigation item inside Settings
    // (`settings.section`). A fresh id adds an entry beside the shipped ones;
    // reusing a shipped id (e.g. "plugins") would REPLACE that page, so this
    // must never collide with one of the host ids.
    var SETTINGS_ENTRY_ID = "pearl-shell";
    var CSS_TAG_ID = PLUGIN_ID + "/client.css";
    var STATE_URL = "/plugins/dsh-shell-floatingball/state";
    var CONFIG_URL = "/plugins/dsh-shell-floatingball/config";
    var POLL_MS = 800;
    var POLL_HIDDEN_MS = 2500;
    var LOG = "[" + PLUGIN_ID + "]";

    // Frozen config contract. Keys not listed here are never written.
    // These defaults MUST mirror the host half (index.js) so the UI does not
    // flash a wrong value before the first GET /config comes back.
    var CONFIG_DEFAULTS = {
      settingsTheme: "system",
      settingsFontSize: 13,
      enabled: true,
      soundEnabled: true,
      soundVolume: 0.6,
      soundOnSuccess: true,
      soundOnError: true,
      soundOnWaiting: true,
      includeSubagents: false,
      debugLog: true,
      // ── 桌面悬浮球（独立 exe，浮在所有窗口之上）──
      petEnabled: true,
      petSize: 70,
      petShowLamp: true,
      petShowProgress: true,
      petShowBubble: true,
      petSoundEnabled: true,
      // 桌面球提示音细分（2026-11-16）：每个事件独立开关/文件/音量
      petSoundOnSuccess: true,
      petSoundOnError: true,
      petSoundOnWaiting: true,
      petSoundSuccessVolume: 1,
      petSoundErrorVolume: 1,
      petSoundWaitingVolume: 1,
      petSoundSuccessFile: "",
      petSoundErrorFile: "",
      petSoundWaitingFile: ""
    };
    var CONFIG_KEYS = Object.keys(CONFIG_DEFAULTS);
    var STATE_SOUNDS = { SUCCESS: "success", ERROR: "error", WAITING: "waiting" };

    // ── strings (self-contained; mirrored into ctx.locale when available) ──
    var STRINGS = {
      zh: {
        nav: "珍珠贝悬浮球",
        title: "珍珠贝悬浮球",
        loading: "正在读取配置…",
        unavailable: "配置服务暂不可用。",
        saved: "已保存",
        conflict: "保存失败：配置可能已被别处改动，请重试。",
        save: "保存",
        reset: "恢复默认",
        groupSound: "进程提示音",
        groupAdvanced: "高级",
        enabled: "启用提示音",
        petEnabled: "启用悬浮球",
        petSize: "悬浮球大小",
        petShowLamp: "显示状态光晕",
        petShowProgress: "显示进度环",
        petShowBubble: "显示气泡提示",
        petSoundEnabled: "启用桌面提示音",
        petSoundFileHint: "要更换音频文件，请右键悬浮球，打开“设置”中的“声音”。",
        petSoundBuiltin: "内置",
        soundEnabled: "启用进程提示音",
        soundVolume: "总音量",
        soundOnSuccess: "任务完成",
        soundOnError: "任务失败",
        soundOnWaiting: "等待确认",
        includeSubagents: "进度计入子代理",
        debugLog: "记录调试日志",
        preview: "试听",
        previewSuccess: "成功",
        previewError: "失败",
        previewWaiting: "等待",
        dbgState: "当前状态",
        dbgSeq: "声音序号",
        dbgProgress: "进度",
        dbgSnapshot: "快照",
        dbgEvents: "最近事件",
        dbgLog: "宿主日志",
        soundFlag: "响铃",
        noEvents: "暂无事件",
        idle: "空闲",
        thinking: "思考中",
        working: "执行中",
        waiting: "等你确认",
        success: "完成",
        error: "出错了",
        disconnected: "未连接",
        appearance: "外观",
        sounds: "声音",
        previewTab: "状态预览",
        theme: "界面主题",
        settingsFontSize: "设置字体大小",
        system: "跟随系统",
        light: "浅色",
        dark: "深色",
        display: "常规设置",
        desktopSounds: "音效与音量",
        masterHint: "桌面和 DSH 共用音效文件、总音量和分项音量。关闭悬浮球后，DSH 仍可播放进程提示音。",
        eventVolume: "音量",
        defaultSound: "默认",
        session: "会话与日志",
        diagnosis: "连接与诊断",
        port: "DSH 端口",
        online: "已连接",
        cancel: "取消",
        saving: "保存中…",
        retry: "重试",
        retryPreview: "重新加载预览",
        loadingPreview: "正在加载预览…",
        simulate: "模拟状态",
        simulateProgress: "模拟进度",
        noProgress: "无进度",
        walk: "模拟一轮任务",
        rewind: "快进到空闲合上",
        noLog: "暂无日志",
        silent: "无法播放，请检查音频设置。",
        quiet: "静息"
      },
      en: {
        nav: "Pearl Shell",
        title: "Pearl Shell",
        loading: "Loading configuration…",
        unavailable: "Configuration service unavailable.",
        saved: "Saved",
        conflict: "Save failed: the config changed elsewhere. Please retry.",
        save: "Save",
        reset: "Reset",
        groupSound: "Process sounds",
        groupAdvanced: "Advanced",
        enabled: "Enable notification sounds",
        petEnabled: "Enable the floating ball",
        petSize: "Ball size",
        petShowLamp: "Show status glow",
        petShowProgress: "Show the progress ring",
        petShowBubble: "Show bubble messages",
        petSoundEnabled: "Enable desktop sounds",
        petSoundFileHint: "To choose a local file, right-click the desktop ball and open Settings → Sound.",
        petSoundBuiltin: "Built-in",
        soundEnabled: "Enable process sounds",
        soundVolume: "Master volume",
        soundOnSuccess: "Task completed",
        soundOnError: "Task failed",
        soundOnWaiting: "Waiting for input",
        includeSubagents: "Count subagents in progress",
        debugLog: "Write debug logs",
        preview: "Preview",
        previewSuccess: "Success",
        previewError: "Failure",
        previewWaiting: "Waiting",
        dbgState: "State",
        dbgSeq: "soundSeq",
        dbgProgress: "Progress",
        dbgSnapshot: "Snapshot",
        dbgEvents: "Recent events",
        dbgLog: "Host log",
        soundFlag: "sound",
        noEvents: "No events yet",
        idle: "Idle",
        thinking: "Thinking",
        working: "Working",
        waiting: "Waiting",
        success: "Success",
        error: "Error",
        disconnected: "Disconnected",
        appearance: "Appearance",
        sounds: "Sound",
        previewTab: "Preview",
        theme: "Interface theme",
        settingsFontSize: "Settings font size",
        system: "System",
        light: "Light",
        dark: "Dark",
        display: "General settings",
        desktopSounds: "Sounds and volume",
        masterHint: "Both channels use the same audio files, master volume and per-event levels. DSH can play process sounds even with the floating ball off.",
        eventVolume: " volume",
        defaultSound: "Default",
        session: "Sessions and logs",
        diagnosis: "Connection and diagnostics",
        port: "DSH port",
        online: "Connected",
        cancel: "Cancel",
        saving: "Saving…",
        retry: "Retry",
        retryPreview: "Reload preview",
        loadingPreview: "Loading preview…",
        simulate: "Simulated state",
        simulateProgress: "Progress",
        noProgress: "No progress",
        walk: "Simulate a task",
        rewind: "Return to idle",
        noLog: "No logs yet",
        silent: "Unable to play. Check the audio settings.",
        quiet: "Quiet"
      }
    };
    var lang = "zh";
    function tr(key) {
      var primary = STRINGS[lang] || STRINGS.zh;
      var value = primary[key];
      if (value === void 0) value = STRINGS.zh[key];
      return value === void 0 ? key : value;
    }
    function stateLabel(state) {
      var map = { IDLE: "idle", THINKING: "thinking", WORKING: "working", WAITING: "waiting", SUCCESS: "success", ERROR: "error", DISCONNECTED: "disconnected" };
      var k = map[state];
      return k ? tr(k) : String(state || tr("disconnected"));
    }
    function detectLang() {
      try {
        var raw = (navigator.language || navigator.userLanguage || "zh").toLowerCase();
        if (raw.indexOf("zh") === 0) return "zh";
        if (raw.indexOf("en") === 0) return "en";
        return STRINGS[raw] ? raw : "zh";
      } catch (e) {
        return "zh";
      }
    }
    lang = detectLang();

    // ── small helpers ─────────────────────────────────────────────────────
    function clamp(value, min, max) {
      var n = Number(value);
      if (!isFinite(n)) return min;
      return n < min ? min : n > max ? max : n;
    }
    function num(value, fallback) {
      var n = Number(value);
      return isFinite(n) ? n : fallback;
    }
    function fmtClock(at) {
      try {
        var d = new Date(num(at, Date.now()));
        return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + ":" + ("0" + d.getSeconds()).slice(-2);
      } catch (e) {
        return "--:--:--";
      }
    }
    function errText(e) {
      if (!e) return "unknown error";
      return e && e.message ? e.message : String(e);
    }
    /** Read a property from a possibly-null object without throwing. */
    function pick(obj, key) {
      return obj && typeof obj === "object" ? obj[key] : void 0;
    }

    // ── CSS ───────────────────────────────────────────────────────────────
    var CSS = `
/* Settings styles only. Container queries follow the DSH sidebar, not the outer window. */
.__dwb_root {
  --canvas:#f1f5f9; --card:#fff; --ink:#1f2937; --muted:#64748b; --quiet:#e7edf6;
  --track:#cbd5e1; --well:#efefff; --icon:#6366f1; --link:#4f46e5; --error:#be185d;
  --lift:0 3px 12px rgba(100,116,139,.08); --primary:#6366f1;
  color-scheme:light; isolation:isolate; container:pearl / inline-size;
  width:100%; max-width:1200px; min-width:0; margin:0 auto; background:var(--canvas);
  color:var(--ink); font:400 var(--pearl-font,13px)/1.5 Inter, "Segoe UI", "Microsoft YaHei UI", sans-serif;
  border-radius:16px; overflow:clip; overflow-wrap:anywhere; text-align:left;
}
.__dwb_root[data-dark=true] {
  --canvas:#141a29; --card:#212a3e; --ink:#f1f5ff; --muted:#b6c2d8; --quiet:#303c54;
  --track:#53627e; --well:#373e67; --icon:#b6b8ff; --link:#bfc5ff; --error:#f9a8d4;
  --lift:0 3px 12px rgba(11,15,37,.16); color-scheme:dark;
}
.__dwb_root, .__dwb_root * { box-sizing:border-box; }
.__dwb_root :is(p,h2,h3,pre,fieldset) { margin:0; padding:0; border:0; color:inherit; }
.__dwb_root :is(button,input,select) { margin:0; font:inherit; min-width:0; box-sizing:border-box; border:none; }
.__dwb_root :is(button,select,input[type=checkbox],input[type=range]) { cursor:pointer; }
.__dwb_root :is(button,input,select):disabled { opacity:.52; cursor:not-allowed; }
.__dwb_root :focus-visible { outline:2px solid var(--icon); outline-offset:2px; }
.__dwb_root .shell { display:flex; flex-direction:column; height:var(--available,calc(100dvh - 48px)); min-height:280px; max-height:1024px; overflow:hidden; }
.__dwb_root .head, .__dwb_root footer, .__dwb_root .line, .__dwb_root .inline {
  display:flex; align-items:center; gap:10px; min-width:0;
}
.__dwb_root .head { padding:16px 20px 12px; gap:9px; flex-wrap:wrap; }
.__dwb_root .head h2 { font-family:inherit; font-size:calc(var(--pearl-font,13px) + 6px); line-height:1.35; font-weight:600; }
.__dwb_root .muted, .__dwb_root .meta { color:var(--muted); font-family:inherit; font-size:var(--pearl-meta,12px); line-height:1.5; }
.__dwb_root .connection { margin-inline-start:auto; display:flex; align-items:center; gap:8px; }
.__dwb_root .connection:before { content:""; width:7px; height:7px; border-radius:50%; background:#10b981; }
.__dwb_root .connection.off:before { background:#f59e0b; }
.__dwb_root .grid { display:grid; grid-template-columns:repeat(12,minmax(0,1fr)); gap:8px; }
.__dwb_root .head, .__dwb_root .nav, .__dwb_root footer { position:relative; flex:none; z-index:1; background:var(--canvas); }
.__dwb_root .nav { margin:0 16px; padding-bottom:10px; }
.__dwb_root .nav::after, .__dwb_root footer::before { content:""; position:absolute; height:1px; inset-inline:0; background:color-mix(in srgb,var(--track) 55%,transparent); }
.__dwb_root .nav::after { bottom:0; }
.__dwb_root footer::before { top:0; inset-inline:16px; }
.__dwb_root .nav button { grid-column:span 3; }
.__dwb_root .modes button { grid-column:span 4; }
.__dwb_root button {
  display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:6px 12px;
  background:var(--quiet); border-radius:9px; color:var(--ink); min-height:34px; height:auto;
  font-size:var(--pearl-font,13px); line-height:1.5; font-weight:500; white-space:normal; text-align:center;
  transition:background .16s,transform .16s ease-out,color .16s;
}
.__dwb_root button.plain { color:var(--muted); background:transparent; padding-inline:8px; }
.__dwb_root button:enabled:hover { transform:translateY(-1px); color:var(--link); box-shadow:0 3px 8px rgba(99,102,241,.10); }
.__dwb_root button:is([aria-pressed=true],.primary) { color:white; background:var(--primary); box-shadow:0 3px 10px rgba(99,102,241,.16); }
.__dwb_root button:is([aria-pressed=true],.primary):enabled:hover { background:#4f46e5; box-shadow:0 4px 12px rgba(99,102,241,.22); }
.__dwb_root button:enabled:active, .__dwb_root button:is(.primary,[aria-pressed]):enabled:active {
  transform:translateY(0) scale(.96); box-shadow:inset 0 4px 10px rgba(67,56,202,.28);
}
.__dwb_root .grid button { padding-inline:6px; }
.__dwb_root .modes button { white-space:nowrap; }
.__dwb_root .modes button[aria-pressed=true], .__dwb_root .modes button[aria-pressed=true]:enabled:hover {
  color:var(--link); background:var(--well); box-shadow:inset 0 0 0 1px var(--icon);
}
.__dwb_root .body { min-width:0; min-height:0; flex:1; overflow:auto; padding:12px 16px 14px; overscroll-behavior:contain; scroll-padding:12px; scrollbar-width:thin; scrollbar-color:var(--track) transparent; }
.__dwb_root .body { mask-image:linear-gradient(to bottom,transparent,#000 9px,#000 calc(100% - 9px),transparent); }
.__dwb_root .body > fieldset { display:grid; min-width:0; grid-template-columns:repeat(12,minmax(0,1fr)); gap:12px; }
.__dwb_root .card { grid-column:span 12; min-width:0; background:var(--card); padding:15px 18px; border-radius:14px; box-shadow:var(--lift);
  display:flex; flex-direction:column; gap:10px; }
.__dwb_root .card h3 { display:flex; align-items:center; gap:9px; font-size:calc(var(--pearl-font,13px) + 2px); font-weight:600; line-height:1.4; }
.__dwb_root svg { flex:none; display:block; }
.__dwb_root .chip { width:28px; height:28px; flex:none; display:grid; place-items:center; color:var(--icon); background:var(--well); border-radius:8px; transition:transform .18s ease-out,background .18s; }
@media (hover:hover) {
  .__dwb_root .card:hover .chip { transform:scale(1.06); background:color-mix(in srgb,var(--well) 80%,var(--card)); }
  .__dwb_root .card .chip:hover { background:rgba(99,102,241,.16); }
}
.__dwb_root .line { min-height:28px; justify-content:space-between; font-size:var(--pearl-font,13px); line-height:1.5; }
.__dwb_root .line > :first-child { flex:1; min-width:0; }
.__dwb_root .line > span + span { overflow-wrap:anywhere; min-width:0; max-width:65%; }
.__dwb_root label.line:has(input:disabled) > span { color:var(--muted); }
.__dwb_root label.line:has(input:enabled) { cursor:pointer; }
.__dwb_root .line > .inline { flex:2; }
.__dwb_root .grow { flex:1; }
.__dwb_root .wrap { flex-wrap:wrap; }
.__dwb_root .equal button { flex:1; }
.__dwb_root .file { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.__dwb_root input[type=checkbox] {
  flex:none; appearance:none; width:36px; height:20px; padding:3px; background:var(--track);
  border-radius:999px; transition:background .3s;
}
.__dwb_root input[type=checkbox]:checked { background:var(--primary); }
.__dwb_root input[type=checkbox]::before { content:""; display:block; width:14px; height:14px; border-radius:50%; background:white; transition:transform .17s cubic-bezier(.2,.7,.2,1); }
.__dwb_root input[type=checkbox]:checked::before { transform:translateX(16px); }
.__dwb_root input[type=range] {
  flex:1; appearance:none; height:28px; padding:0; border-radius:16px; min-width:48px; width:100%; box-shadow:none;
  background:linear-gradient(to right,var(--primary) var(--fill), var(--track) var(--fill)) center / 100% 4px no-repeat;
}
.__dwb_root input[type=range]::-webkit-slider-thumb { appearance:none; width:16px; height:16px; border-radius:50%; background:white; box-shadow:0 0 0 2px #818cf8 inset,0 2px 5px #6366f12b; }
.__dwb_root input[type=range]::-moz-range-thumb { width:13px; height:13px; border-radius:50%; background:white; border:2px solid #818cf8; }
.__dwb_root .amount { min-width:48px; text-align:right; font-variant-numeric:tabular-nums; }
.__dwb_root select, .__dwb_root .pixels { background:var(--canvas); color:var(--ink); padding:6px 10px; border-radius:8px; line-height:20px; transition:background .3s, box-shadow .3s; }
.__dwb_root select:focus, .__dwb_root .pixels:focus-within { background:var(--card); box-shadow:0 0 0 2px rgba(99,102,241,.28); outline:none; }
.__dwb_root select { flex:2; }
.__dwb_root .pixels { display:flex; gap:6px; align-items:center; }
.__dwb_root .pixels input { width:max(32px,2ch + 1em); appearance:textfield; color:inherit; text-align:center; background:transparent; outline:none; padding:0; box-shadow:none; }
.__dwb_root input::-webkit-inner-spin-button { appearance:none; }
.__dwb_root footer { padding:10px 16px 13px; flex-wrap:wrap; gap:8px; }
.__dwb_root footer button:not(.plain) { min-width:74px; }
.__dwb_root footer .status { flex:1; font-size:var(--pearl-meta,12px); color:var(--muted); }
.__dwb_root .error, .__dwb_root footer .error { color:var(--error); }
.__dwb_root .success:before { content:""; display:inline-block; width:10px; height:10px; background:#10b981; border-radius:50%; margin-right:6px; }
.__dwb_root .fallback { padding:32px; display:flex; align-items:center; gap:16px; }
.__dwb_root .events { display:grid; gap:10px; font-size:var(--pearl-meta,12px); }
.__dwb_root pre { white-space:pre-wrap; overflow-wrap:anywhere; max-height:240px; overflow:auto; font:var(--pearl-meta,12px)/1.55 Consolas,monospace; }
.__dwb_root .scene { display:grid; place-items:center; min-height:136px; }
.__dwb_root .scene .orb { width:96px; height:96px; flex:none; position:relative; padding:0; background:none; border:0; }
.__dwb_root .scene .orb::before { content:""; position:absolute; inset:0; clip-path:circle(50%); background:linear-gradient(#fff 50%,#f3f0fd); }
.__dwb_root .scene .orb.glow::after { content:""; position:absolute; inset:-24px; z-index:-1; background:radial-gradient(circle,var(--tone) 34%,transparent 70%); opacity:.37; }
.__dwb_root .scene { isolation:isolate; }
.__dwb_root .scene .orb.pulse::after { animation:pearlPulse var(--beat) ease-in-out infinite alternate; }
@keyframes pearlPulse { to { opacity:.12; } }
.__dwb_root .scene .orb img { position:absolute; inset:0; width:100%; height:100%; max-width:none; object-fit:contain; pointer-events:none; }
.__dwb_root .scene .orb svg { position:absolute; inset:-8px; width:112px; height:112px; max-width:none; transform:rotate(-90deg); }
.__dwb_root .card .event-option { border-top:1px solid var(--quiet); padding-top:10px; min-height:39px; }
.__dwb_root[data-large=true] .shell[data-compact=true] .card { gap:8px; padding-block:12px; }
.__dwb_root[data-large=true] .shell[data-compact=true] .grid button { padding-block:4px; }
.__dwb_root .shell[data-compact=true] .scene { min-height:118px; }
@container pearl (max-width:460px) {
  .__dwb_root .head { padding:12px; gap:6px; }
  .__dwb_root .head h2 { font-size:calc(var(--pearl-font,13px) + 4px); }
  .__dwb_root .nav { margin-inline:12px; }
  .__dwb_root .body, .__dwb_root footer { padding-inline:12px; }
  .__dwb_root .card { padding:13px; }
  .__dwb_root .grid, .__dwb_root .inline, .__dwb_root .line { gap:6px; }
  .__dwb_root .pixels { padding-inline:6px; }
  .__dwb_root .grid button { padding-inline:4px; }
  .__dwb_root footer .status.error { order:4; flex-basis:100%; }
  .__dwb_root footer button.plain { margin-right:auto; }
  .__dwb_root footer button:not(.plain) { min-width:60px; }
}
@container pearl (max-width:450px) {
  .__dwb_root[data-large=true] .modes button svg { display:none; }
  .__dwb_root[data-large=true] .nav button { grid-column:span 6; }
  .__dwb_root[data-large=true] .line:has(input[type=range]) { display:grid; grid-template-columns:1fr; }
}
@container pearl (max-width:360px) {
  .__dwb_root[data-large=true] .modes button { grid-column:span 12; }
}
@container pearl (max-width:385px) {
  .__dwb_root .modes button svg { display:none; }
  .__dwb_root .nav button { font-size:var(--pearl-meta,12px); }
  .__dwb_root .line:has(input[type=range]) { display:grid; grid-template-columns:1fr; }
  .__dwb_root .line:has(input[type=range]) .inline { width:100%; }
  .__dwb_root footer .status:not(:empty) { order:4; flex-basis:100%; }
}
@container pearl (max-width:315px) {
  .__dwb_root .nav button { grid-column:span 6; }
  .__dwb_root .modes button { grid-column:span 12; }
}
@media (prefers-reduced-motion:reduce) {
  .__dwb_root *, .__dwb_root *::before, .__dwb_root *::after { transition:none!important; animation:none!important; }
  .__dwb_root :is(button,.card,.chip) { transform:none!important; }
}
`;

    // The authenticated sound endpoint resolves the same built-in or imported WAV as the desktop player.
    var playing = null, soundRequest = 0;
    var audioCtx = null;
    function acquireAudioContext() {
      if (audioCtx) return audioCtx;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      } catch (e) {
        console.error(LOG + " AudioContext unavailable:", errText(e));
        audioCtx = null;
      }
      return audioCtx;
    }
    async function playSound(kind, config, preview = false) {
      var key = "petSound" + kind[0].toUpperCase() + kind.slice(1);
      var volume = clamp(config.soundVolume * config[key+"Volume"], 0, 1);
      if (!volume) return false;
      var ctx = acquireAudioContext();
      if (!ctx) return false;
      var ticket = ++soundRequest;
      try {
        if (ctx.state === "suspended") await ctx.resume();
        var url = CONFIG_URL + "?sound=" + kind + (config[key+"File"] ? "" : "&builtin=1");
        var response = await fetch(url, {cache:"no-store"});
        if (!response.ok) return false;
        var buffer = await ctx.decodeAudioData(await response.arrayBuffer());
        if (ticket !== soundRequest || !preview && !shouldChime(readConfig(), kind)) return true;
        if (playing) playing.stop();
        var source = ctx.createBufferSource();
        var gain = ctx.createGain();
        gain.gain.value = volume;
        source.buffer = buffer;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.onended = () => { if (playing === source) playing = null; };
        source.start();
        playing = source;
        return true;
      } catch (e) {
        console.error(LOG + " playSound failed:", errText(e));
        return false;
      }
    }
    function disposeAudio() {
      ++soundRequest;
      playing = null;
      var ctx = audioCtx;
      audioCtx = null;
      if (ctx && typeof ctx.close === "function") {
        try {
          var closed = ctx.close();
          if (closed && typeof closed.catch === "function") closed.catch(function () {});
        } catch (e) {
          /* ignore */
        }
      }
    }

    // ── config store (GET/PATCH, serialized writes) ───────────────────────
    var configState = { value: Object.assign({}, CONFIG_DEFAULTS), ready: false };
    function readConfig() {
      return configState.value;
    }
    function mergeConfig(raw) {
      var next = Object.assign({}, configState.value);
      if (raw && typeof raw === "object") {
        for (var i = 0; i < CONFIG_KEYS.length; i += 1) {
          var key = CONFIG_KEYS[i];
          if (raw[key] !== void 0) next[key] = raw[key];
        }
      }
      next.soundVolume = clamp(next.soundVolume, 0, 1);
      next.enabled = Boolean(next.enabled);
      next.soundEnabled = Boolean(next.soundEnabled);
      configState.value = next;
      configState.ready = true;
      return next;
    }
    function createConfigWriteQueue(url) {
      var tail = Promise.resolve(null);
      return function (patch) {
        var run = function () {
          return fetch(url, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(patch)
          }).then(function (response) {
            // A successful PATCH may legitimately answer 204 / empty body, so
            // a null body must NOT be treated as failure. Normalize to
            // { ok, body } and decide on `ok` alone.
            if (!response) return { ok: false, status: 0, body: null };
            var status = num(response.status, 0);
            if (!response.ok) return { ok: false, status: status, body: null };
            return response
              .json()
              .catch(function () {
                return null;
              })
              .then(function (body) {
                return { ok: true, status: status, body: body };
              });
          });
        };
        var next = tail.then(run, run);
        tail = next.catch(function () {
          return null;
        });
        return next;
      };
    }
    var patchConfig = createConfigWriteQueue(CONFIG_URL);
    // A rejected PATCH must leave the draft dirty and retryable.
    function applyConfigPatch(patch) {
      return patchConfig(patch).then(result => {
        if (!result?.ok) return null;
        mergeConfig(patch);
        mergeConfig(result.body?.config || result.body);
        return result;
      });
    }
    function loadConfig() {
      if (typeof fetch !== "function") return Promise.resolve(null);
      return fetch(CONFIG_URL, { cache: "no-store" })
        .then(function (response) {
          return response && response.ok ? response.json() : null;
        })
        .then(function (body) {
          var raw = pick(body, "config") || body;
          if (raw && typeof raw === "object") {
            mergeConfig(raw);
            return readConfig();
          }
          return null;
        })
        .catch(function (e) {
          console.error(LOG + " config load failed:", errText(e));
          return null;
        });
    }

    // ── state poller (single shared interval) ─────────────────────────────
    var lastState = null;
    var lastSoundSeq = null;
    var lastEventSeq = null;
    var stateListeners = [];
    function onState(listener) {
      stateListeners.push(listener);
      return function () {
        var at = stateListeners.indexOf(listener);
        if (at >= 0) stateListeners.splice(at, 1);
      };
    }
    function emitState() {
      var list = stateListeners.slice();
      for (var i = 0; i < list.length; i += 1) {
        try {
          list[i](lastState);
        } catch (e) {
          console.error(LOG + " state listener failed:", errText(e));
        }
      }
    }
    function eventKind(event) {
      var kind = String(pick(event, "kind") || "").toLowerCase();
      if (kind === "success" || kind === "error" || kind === "waiting") return kind;
      var fromState = STATE_SOUNDS[String(pick(pick(lastState, "snapshot"), "state") || "").toUpperCase()];
      return fromState || "waiting";
    }
    function newestSound(eventList, floorSeq) {
      if (!eventList || !eventList.length) return null;
      var best = null;
      for (var i = 0; i < eventList.length; i += 1) {
        var event = eventList[i];
        if (!event) continue;
        var seq = num(event.seq, 0);
        if (seq <= floorSeq) continue;
        if (best === null || seq > num(best.seq, 0)) best = event;
      }
      return best;
    }
    function maxEventSeq(eventList) {
      var max = -1;
      if (eventList && eventList.length) {
        for (var i = 0; i < eventList.length; i += 1) {
          var seq = num(pick(eventList[i], "seq"), -1);
          if (seq > max) max = seq;
        }
      }
      return max;
    }
    function shouldChime(config, kind) {
      if (!config.enabled || !config.soundEnabled) return false;
      if (kind === "success") return Boolean(config.soundOnSuccess);
      if (kind === "error") return Boolean(config.soundOnError);
      if (kind === "waiting") return Boolean(config.soundOnWaiting);
      return false;
    }
    /** Turn one /state payload into ball mutations + sound cues. */
    function handleState(state) {
      lastState = state;
      var config = mergeConfig(pick(state, "config"));
      var snapshot = pick(state, "snapshot") || {};
      var events = pick(state, "events");

      // Sound: fire only when soundSeq advances, and never on the first poll
      // (otherwise every page load would replay a stale cue).
      var seq = num(pick(state, "soundSeq"), 0);
      if (lastSoundSeq === null) {
        lastSoundSeq = seq;
      } else if (seq > lastSoundSeq) {
        var fresh = newestSound(events, lastSoundSeq);
        var kind = fresh ? eventKind(fresh) : STATE_SOUNDS[String(snapshot.state || "").toUpperCase()];
        lastSoundSeq = seq;
        var desktopPlays = state.desktopConnected && config.petEnabled && config.petSoundEnabled && kind &&
          config["petSoundOn" + kind[0].toUpperCase() + kind.slice(1)];
        if (!desktopPlays && fresh?.sound !== false && kind && shouldChime(config, kind)) void playSound(kind, config);
      } else if (seq < lastSoundSeq) {
        lastSoundSeq = seq;
      }

      // Bubbles were part of the deleted in-page ball; lastEventSeq is still
      // tracked so a later re-introduction of the ball cannot replay old events.
      var eventSeq = maxEventSeq(events);
      if (eventSeq >= 0 && (lastEventSeq === null || eventSeq > lastEventSeq)) {
        lastEventSeq = eventSeq;
      }

      emitState();
    }
    function pollOnce() {
      if (typeof fetch !== "function") return;
      fetch(STATE_URL, { cache: "no-store" })
        .then(function (response) {
          return response && response.ok ? response.json() : null;
        })
        .then(function (state) {
          if (state && typeof state === "object") {
            handleState(state);
          } else {
            handleState({ snapshot: { state: "DISCONNECTED" } });
          }
        })
        .catch(function () {
          // Host half not mounted yet — degrade quietly, no console spam.
          handleState({ snapshot: { state: "DISCONNECTED" } });
        });
    }
    function currentPollMs() {
      try {
        return document.hidden ? POLL_HIDDEN_MS : POLL_MS;
      } catch (e) {
        return POLL_MS;
      }
    }
    var pollHandle = null;
    var pollMsg = POLL_MS;
    function startPoller() {
      if (pollHandle !== null) return;
      pollMsg = currentPollMs();
      pollOnce();
      // A self-rescheduling timeout instead of a fixed interval: the cadence
      // is re-read every tick, so a hidden tab naturally drops to 2500ms
      // without `arguments.callee` (illegal in strict mode) or interval churn.
      var tick = function () {
        pollBody();
        var want = currentPollMs();
        pollMsg = want;
        if (pollHandle !== null) pollHandle = setTimeout(tick, want);
      };
      pollHandle = setTimeout(tick, pollMsg);
    }
    function pollBody() {
      pollOnce();
    }
    function stopPoller() {
      if (pollHandle !== null) {
        clearTimeout(pollHandle);
        pollHandle = null;
      }
    }

    // ── settings section component ───────────────────────────────────────
    var ICONS = {
      "palette": "M12 2 C6 2 2 6 2 12 C2 18 7 22 12 22 C16 22 14 19 14 17 C14 14 17 15 19 15 C25 15 22 2 12 2 Z M6 12 L6.5 12 M8 7.5 L8.5 7.5 M13 6 L13.5 6 M17 9 L17.5 9",
      "shell": "M8 21 L3 15 C0 11 2 8 4 8 C4 5 6 4 8 5 C9 1 15 1 16 5 C18 4 20 5 20 8 C22 8 24 11 21 15 L16 21 Z M8 5 L10 15 M16 5 L14 15 M9 21 L8 22 M15 21 L16 22",
      "system": "M4 4 L20 4 C21 4 22 5 22 6 L22 16 C22 17 21 18 20 18 L4 18 C3 18 2 17 2 16 L2 6 C2 5 3 4 4 4 Z M12 18 L12 21 M8 21 L16 21",
      "light": "M17 12 C17 19 7 19 7 12 C7 5 17 5 17 12 Z M12 1 L12 3 M12 21 L12 23 M1 12 L3 12 M21 12 L23 12 M4 4 L5.5 5.5 M18.5 18.5 L20 20 M4 20 L5.5 18.5 M18.5 5.5 L20 4",
      "dark": "M21 13 C20 21 10 25 4 17 C0 11 4 4 10 3 C7 11 14 17 21 13 Z",
      "sound": "M3 9 L7 9 L12 4 L12 20 L7 15 L3 15 Z M16 8 C18 10 18 14 16 16 M19 5 C23 9 23 15 19 19",
      "bell": "M3 17 C6 14 5 12 6 8 C7 1 17 1 18 8 C19 12 18 14 21 17 Z M10 21 C11 22 13 22 14 21",
      "preview": "M22 12 C22 25 2 25 2 12 C2 -1 22 -1 22 12 Z M10 8 L16 12 L10 16 Z",
      "advanced": "M3 6 L8 6 M12 6 L21 6 M8 4 L12 4 L12 8 L8 8 Z M3 17 L13 17 M17 17 L21 17 M13 15 L17 15 L17 19 L13 19 Z",
      "activity": "M2 12 L7 12 L10 4 L14 20 L17 12 L22 12"
};
    function icon(name, size) {
      return h("svg", { width: size, height: size, viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
        strokeWidth:1.8, strokeLinecap:"round", strokeLinejoin:"round", "aria-hidden":true }, h("path", { d: ICONS[name] }));
    }
    function card(glyph, title, ...children) {
      return h("section", { className:"card", key:glyph },
        h("h3", null, h("span", {className:"chip"}, icon(glyph, 17)), title), ...children);
    }
    function button(title, onClick, props, glyph) {
      return h("button", Object.assign({type:"button", onClick}, props), glyph ? icon(glyph, 16) : null, title);
    }

    // Match ShellAnimator._frame_offset: the closed shell occupies the upper part of its sprite.
    function centerSprite(img) {
      var canvas = document.createElement("canvas");
      var w = canvas.width = img.naturalWidth, h = canvas.height = img.naturalHeight;
      var ctx = canvas.getContext("2d");
      if (!ctx || !w || !h) return;
      ctx.drawImage(img,0,0);
      var data = ctx.getImageData(0,0,w,h).data;
      var weight = 0, sx = 0, sy = 0;
      for (var y = 0; y < h; y += 2) for (var x = 0; x < w; x += 2) {
        var a = data[4*(y*w+x)+3];
        if (a > 8) { weight += a; sx += x*a; sy += y*a; }
      }
      if (!weight) return;
      var dx = ((w-1)/2-sx/weight)*100/w, dy = ((h-1)/2-sy/weight)*100/h;
      img.style.transform = "translate("+dx+"%,"+dy+"%)";
    }

    // The preview only reads fixed desktop artwork. It never emits session events or sounds.
    function Preview({t, draft}) {
      var [mode, setMode] = react.useState("IDLE");
      var [step, setStep] = react.useState(0);
      var [frames, setFrames] = react.useState(null);
      var [attempt, retry] = react.useState(0);
      var timer = react.useRef(null);
      function stop() { clearTimeout(timer.current); }
      react.useEffect(() => {
        var alive = true;
        setFrames(null);
        fetch(CONFIG_URL + "?preview=1").then(r => r.ok ? r.json() : null)
          .then(data => { if (alive) setFrames(data?.closed ? data : false); })
          .catch(() => { if (alive) setFrames(false); });
        return () => { alive = false; stop(); };
      }, [attempt]);
      function show(next, n) { stop(); setMode(next); setStep(n); }
      function walk() {
        var steps = [["THINKING",0,400],["WORKING",1,600],["WORKING",2,600],["WORKING",3,600],
          ["WORKING",4,600],["WAITING",0,900],["SUCCESS",5,700],["IDLE",0,0]];
        function next() {
          var [s,n,ms] = steps.shift();
          show(s,n);
          if (ms) timer.current = setTimeout(next,ms);
        }
        next();
      }
      var colors = { IDLE:"white", THINKING:"blue", WORKING:"blue", WAITING:"orange", SUCCESS:"green", ERROR:"red", DISCONNECTED:"closed" };
      var shade = colors[mode];
      var tone = { white:"#10b981", blue:"#60a5fa", green:"#10b981", red:"#f87171", orange:"#f59e0b", closed:"#94a3b8" }[shade];
      var glow = draft.petShowLamp && mode !== "DISCONNECTED";
      var frame = mode === "IDLE" || mode === "DISCONNECTED" ? "closed" : glow ? shade : "white";
      return card("preview",t("previewTab"),
        h("div", {className:"scene"}, frames === false ? button(t("retryPreview"), () => retry(attempt+1))
          : !frames ? t("loadingPreview") : h("div", {
            className:"orb" + (glow ? " glow" + (["blue","orange"].includes(shade) ? " pulse" : "") : ""),
            style:{"--tone":tone, "--beat":mode==="WAITING"?"850ms":"2200ms", filter:mode==="DISCONNECTED"?"grayscale(1) brightness(.75)":"none"}
          }, h("img",{key:frame,src:frames[frame],onLoad:e=>centerSprite(e.currentTarget),alt:t(mode.toLowerCase())}),
          step && draft.petShowProgress ? h("svg",{viewBox:"0 0 112 112","aria-hidden":true},
            h("circle",{cx:56,cy:56,r:52,fill:"none",stroke:tone,strokeWidth:4,strokeLinecap:"round",pathLength:100,strokeDasharray:(step*20)+" 100"})) : null)),
        h("label",{className:"line"},h("span",null,t("simulate")),
          h("select",{value:mode,onChange:e => show(e.target.value,e.target.value==="DISCONNECTED" ? 0 : step)},
            Object.keys(colors).map(k => h("option",{key:k,value:k},t(k.toLowerCase()))))),
        h("label",{className:"line"},h("span",null,t("simulateProgress")),
          h("select",{value:step,disabled:mode==="DISCONNECTED",onChange:e=>show(mode,Number(e.target.value))},
            [0,1,2,3,4,5].map(n => h("option",{key:n,value:n},n?n+"/5":t("noProgress"))))),
        h("div",{className:"inline equal"},button(t("walk"),walk),button(t("rewind"),()=>show("IDLE",0))));
    }

    // DSH embeds settings in a scrollable dialog, whose viewport is shorter than the window.
    function fitSettings(body) {
      var shell = body.parentElement;
      var ancestors = [];
      for (var parent = shell.parentElement.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        ancestors.push(parent);
      }
      function fit() {
        var hosts = ancestors.filter(el => /auto|scroll|hidden|clip/.test(getComputedStyle(el).overflowY));
        var top = shell.getBoundingClientRect().top;
        var height = window.innerHeight - Math.max(0,top) - (hosts.length ? 0 : 48);
        for (var host of hosts) {
          if (!host.clientHeight) continue;
          var rect = host.getBoundingClientRect();
          var padding = parseFloat(getComputedStyle(host).paddingBottom) || 0;
          var space = rect.top + host.clientTop + host.clientHeight - top - host.scrollTop - padding;
          if (space > 0) height = Math.min(height,space);
        }
        var value = Math.floor(height) + "px";
        var compact = String(height < 740);
        if (shell.dataset.compact !== compact) shell.dataset.compact = compact;
        if (shell.style.getPropertyValue("--available") !== value) shell.style.setProperty("--available",value);
      }
      var frame = 0;
      function schedule() {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(fit);
      }
      var observer = new ResizeObserver(schedule);
      ancestors.forEach(host=>observer.observe(host));
      window.addEventListener("resize",schedule);
      fit();
      return () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        window.removeEventListener("resize",schedule);
      };
    }

    function wheelMotion(body) {
      var animation = 0, target = 0, last = 0;
      var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      function cancel() { cancelAnimationFrame(animation); animation = 0; }
      function advance(time) {
        var delta = target - body.scrollTop;
        var factor = 1 - Math.exp(-Math.max(8,time-last)/47);
        last = time;
        if (Math.abs(delta)*factor < 1) { body.scrollTop = target; animation = 0; return; }
        body.scrollTop += delta * factor;
        animation = requestAnimationFrame(advance);
      }
      function wheel(e) {
        if (e.ctrlKey || e.shiftKey || e.deltaX || !e.cancelable || reduced.matches ||
            (e.deltaMode === 0 && Math.abs(e.deltaY) < 48) ||
            e.target.closest("pre,select,input[type=number]")) { cancel(); return; }
        var distance = e.deltaY * (e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? body.clientHeight : 1);
        if (!distance || body.scrollHeight <= body.clientHeight) return;
        e.preventDefault();
        if (!animation || (target-body.scrollTop)*distance < 0) target = body.scrollTop;
        target = clamp(target + distance,0,body.scrollHeight-body.clientHeight);
        if (!animation) { last = performance.now(); animation = requestAnimationFrame(advance); }
      }
      body.addEventListener("wheel",wheel,{passive:false});
      body.addEventListener("pointerdown",cancel);
      body.addEventListener("keydown",cancel);
      return () => {
        cancel();
        body.removeEventListener("wheel",wheel);
        body.removeEventListener("pointerdown",cancel);
        body.removeEventListener("keydown",cancel);
      };
    }

    function createSettingsSection() {
      function SettingsSection(props) {
        var t = props?.t || tr;
        var [page, setPage] = react.useState(0);
        var [state, setState] = react.useState(lastState);
        var [saved, setSaved] = react.useState(null);
        var [edits, setEdits] = react.useState({});
        var [busy, setBusy] = react.useState(false);
        var [notice, setNotice] = react.useState("");
        var [error, setError] = react.useState("");
        var [attempt, retry] = react.useState(0);
        var [systemDark, setDark] = react.useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
        var body = react.useRef(null);
        var ready = react.useRef(false);
        var currentPage = react.useRef(page);
        currentPage.current = page;
        react.useLayoutEffect(() => {
          if (body.current) return fitSettings(body.current);
        }, [!!saved]);
        react.useLayoutEffect(() => {
          if (!body.current) return;
          body.current.scrollTop = 0;
          return wheelMotion(body.current);
        }, [page,!!saved]);
        react.useEffect(() => {
          var media = window.matchMedia("(prefers-color-scheme: dark)");
          var update = () => setDark(media.matches);
          media.addEventListener("change", update);
          update();
          return () => media.removeEventListener("change", update);
        }, []);
        react.useEffect(() => {
          var alive = true;
          ready.current = false;
          setError("");
          loadConfig().then(value => {
            if (!alive) return;
            if (!value) { setError("unavailable"); return; }
            ready.current = true;
            setSaved(value);
          });
          var off = onState(next => {
            if (!alive) return;
            setState(prev => currentPage.current === 3 || prev?.version !== next.version ||
              prev?.snapshot?.state !== next.snapshot?.state ? next : prev);
            if (ready.current && next.config) {
              var fresh = readConfig();
              setSaved(prev => prev && CONFIG_KEYS.every(k=>prev[k] === fresh[k]) ? prev : fresh);
            }
          });
          return () => { alive = false; off(); };
        }, [attempt]);
        react.useEffect(() => {
          if (page === 3) setState(lastState);
          setNotice("");
        }, [page]);

        var draft = Object.assign({}, saved || CONFIG_DEFAULTS, edits);
        var dark = draft.settingsTheme === "dark" || (draft.settingsTheme === "system" && systemDark);
        var font = clamp(Math.round(draft.settingsFontSize),11,18);
        var root = {className:"__dwb_root", "data-dark":String(dark), "data-large":String(font>14),
          style:{"--pearl-font":font+"px","--pearl-meta":Math.max(11,font-1)+"px"}};
        if (!saved) return h("div",root,h("div",{className:"fallback",role:"status"},
          error ? t(error) : t("loading"),error ? button(t("retry"),()=>retry(attempt+1)) : null));

        function change(next) { setEdits(next); setNotice(""); setError(""); }
        function set(key, val) {
          change(prev => {
            var next = Object.assign({},prev,{[key]:val});
            if (val === saved[key]) delete next[key];
            return next;
          });
        }
        function normalizeSize(v) { return v === "" ? saved.petSize : clamp(Math.round(Number(v)),28,256); }
        async function save() {
          if (busy) return;
          var patch = {};
          for (var key of CONFIG_KEYS) {
            var value = key === "petSize" ? normalizeSize(draft[key]) : draft[key];
            if (value !== saved[key]) patch[key] = value;
          }
          setBusy(true);
          setNotice("");
          setError("");
          try {
            if (Object.keys(patch).length) {
              if (!await applyConfigPatch(patch)) throw new Error("config update rejected");
              setSaved(readConfig());
            }
            setEdits({});
            setNotice("saved");
          } catch { setError("conflict"); }
          finally { setBusy(false); }
        }

        function toggle(key, text, disabled) {
          return h("label",{className:key.startsWith("petSoundOn")?"line event-option":"line",key},h("span",null,text || t(key)),
            h("input",{type:"checkbox",role:"switch",checked:!!draft[key],disabled,
              onChange:e=>set(key,e.target.checked)}));
        }
        function range(key, text, disabled) {
          var size = key === "petSize";
          var min = size ? 28 : 0, max = size ? 256 : 100;
          var value = size ? normalizeSize(draft[key]) : Math.round(100*draft[key]);
          return h("div",{className:"line",key},h("span",null,text),
            h("div",{className:"inline"},
              h("input",{type:"range",min,max,step:1,value,disabled,"aria-label":text,
                style:{"--fill":100*(value-min)/(max-min)+"%"},onChange:e=>set(key, Number(e.target.value)/(size?1:100))}),
              size ? h("label",{className:"pixels"},h("input",{type:"number",min,max,step:1,disabled,value:draft.petSize,
                "aria-label":text+" px", onChange:e=>set(key,e.target.value),onKeyDown:e=>{ if(e.key==="Enter") e.currentTarget.blur(); },onBlur:e=>set(key,normalizeSize(e.target.value))}),"px")
                : h("span",{className:"amount muted"},value+"%")));
        }
        var desktopOff = !draft.petEnabled;
        var muted = !draft.enabled;
        var silent = muted || desktopOff || !draft.petSoundEnabled;
        var kinds = ["Success","Error","Waiting"];
        var snap = state?.snapshot || {};
        var online = !!snap.state && snap.state !== "DISCONNECTED";
        function appearance() {
          return [
            card("palette",t("theme"),h("div",{className:"grid modes",role:"group","aria-label":t("theme")},
              ["system","light","dark"].map(k=>button(t(k),()=>set("settingsTheme",k),{key:k,"aria-pressed":draft.settingsTheme===k},k))),
              h("label",{className:"line"},h("span",null,t("settingsFontSize")),
                h("span",{className:"inline"},h("input",{type:"range",min:11,max:18,step:1,value:font,
                  "aria-label":t("settingsFontSize"),"aria-valuetext":font+" px",style:{"--fill":100*(font-11)/7+"%"},
                  onChange:e=>set("settingsFontSize",Number(e.target.value))}),
                  h("span",{className:"amount muted"},font+" px")))),
            card("shell",t("display"),toggle("enabled"),toggle("petEnabled"),range("petSize",t("petSize"),desktopOff),
              ...["petShowLamp","petShowProgress","petShowBubble"].map(k => toggle(k,t(k),desktopOff)))
          ];
        }
        async function listen(k) {
          setError(await playSound(k.toLowerCase(),draft,true) ? "" : "silent");
        }
        function sounds() {
          return [
            card("sound",t("desktopSounds"),range("soundVolume",t("soundVolume"),muted),
              h("p",{className:"muted"},t("masterHint")),toggle("petSoundEnabled",null,muted || desktopOff),
              ...kinds.flatMap(k => {
                var key="petSound"+k+"File";
                var name=String(draft[key]||"").split(/[\\/]/).pop() || t("petSoundBuiltin");
                return [toggle("petSoundOn"+k,t("soundOn"+k),silent),
                  range("petSound"+k+"Volume",t("soundOn"+k)+t("eventVolume"),muted),
                  h("div",{className:"inline",key},h("span",{className:"muted grow file",title:name},name),
                    button(t("defaultSound"),()=>set(key,""),{disabled:muted || !draft[key],"aria-label":t("soundOn"+k)+" "+t("defaultSound")}),
                    button(t("preview"),()=>listen(k),{"aria-label":t("soundOn"+k)+" "+t("preview"),disabled:muted || !draft.soundVolume || !draft["petSound"+k+"Volume"]}))];
              }), h("p",{className:"muted"},t("petSoundFileHint"))),
            card("bell",t("groupSound"),toggle("soundEnabled",null,muted),...kinds.map(k=>toggle("soundOn"+k,null,muted || !draft.soundEnabled)),
              h("div",{className:"inline wrap"},h("span",null,t("preview")),kinds.map(k=>button(t("preview"+k),()=>listen(k),
                {key:k,disabled:muted || !draft.soundVolume || !draft["petSound"+k+"Volume"]}))))
          ];
        }
        function advanced() {
          var events = (state?.events || []).slice(0,10);
          var progress = snap.progress;
          function kv(name, value) {
            return h("div",{className:"line"},h("span",{className:"muted"},t(name)), h("span",null,value));
          }
          return [
            card("advanced",t("session"),toggle("includeSubagents"),toggle("debugLog")),
            card("activity",t("diagnosis"),
              kv("port",location.port || "—"),kv("dbgState",t((snap.state||"DISCONNECTED").toLowerCase())),
              kv("dbgSeq",state?.soundSeq ?? 0),
              kv("dbgProgress",progress ? [progress.completed+"/"+progress.total,progress.current].filter(Boolean).join(" · ") : "—"),
              h("p",{className:"muted"},t("dbgSnapshot")),
              h("p",{className:"events"},[snap.title,snap.detail,snap.phase].filter(Boolean).join(" · ") || "—"),
              h("p",{className:"muted"},t("dbgEvents")),
              h("div",{className:"events"},events.length ? events.map((e,i) => h("div",{key:e.seq??i},
                [fmtClock(e.at),t(e.kind || "disconnected"),e.title,e.detail,e.sound===false?"":t("soundFlag")].filter(Boolean).join(" · "))) : t("noEvents")),
              h("p",{className:"muted"},t("dbgLog")),h("pre",null,(state?.log||[]).slice(-12).join("\n") || t("noLog")))
          ];
        }
        var tabs = ["appearance","sounds","previewTab","groupAdvanced"];
        return h("div", root, h("div",{className:"shell"},
          h("div",{className:"head"},h("h2",null,t("title")),
            state?.version ? h("span",{className:"meta"},"v"+state.version) : null,
            h("span",{className:"meta connection"+(online?"":" off")},t(online?"online":"disconnected"))),
          h("div",{className:"grid nav",role:"group","aria-label":t("title")},
            tabs.map((k,i)=>button(t(k),()=>setPage(i),{key:k,"aria-pressed":page===i}))),
          h("div",{className:"body",ref:body},
            h("fieldset",{disabled:busy,"aria-label":t(tabs[page])},
              [appearance,sounds,()=>h(Preview,{t,draft}),advanced][page]())),
          h("footer",null,
            button(t("reset"),()=>change({...CONFIG_DEFAULTS}),{className:"plain",disabled:busy}),
            h("span",{className:"status "+(error?"error":notice?"success":""),role:"status"},error?t(error):notice?t(notice):""),
            button(t("cancel"),()=>change({}),{disabled:busy}),
            button(t(busy?"saving":"save"),save,{className:"primary",disabled:busy}))));
      }
      return SettingsSection;
    }

    // ── apply / inject ────────────────────────────────────────────────────
    function injectCss() {
      try {
        if (typeof document === "undefined") return;
        if (document.querySelector("style[data-plugin-css=" + JSON.stringify(CSS_TAG_ID) + "]") !== null) return;
        var tag = document.createElement("style");
        tag.dataset.plugin = PLUGIN_ID;
        tag.dataset.pluginCss = CSS_TAG_ID;
        tag.textContent = CSS;
        document.head.appendChild(tag);
      } catch (e) {
        console.error(LOG + " style injection failed:", errText(e));
      }
    }

    function apply(ctx) {
      // Everything plugin-local lives inside one try/catch: a throw escaping
      // apply into the host's plugin loader is far worse than a missing ball.
      try {
        injectCss();
        try {
          lang = detectLang();
        } catch (e) {
          /* keep default */
        }
        var teardown = [];
        // Bound translator: prefers the host locale service (so the tab label
        // and panel text follow the ACTIVE locale), falls back to the local
        // table when `locale` is missing.
        var t = tr;
        try {
          teardown.push(
            ctx.locale.register(NS, { zh: STRINGS.zh, en: STRINGS.en })
          );
          if (ctx.locale && typeof ctx.locale.bind === "function") {
            var bound = ctx.locale.bind(NS);
            if (typeof bound === "function") t = bound;
          }
        } catch (e) {
          console.error(LOG + " locale registration skipped:", errText(e));
        }

        // 1) polling + config bootstrap.
        try {
          startPoller();
          teardown.push(stopPoller);
          loadConfig();
          var onVisible = function () {
            // Re-evaluate the hidden/visible cadence immediately on transition.
            stopPoller();
            startPoller();
          };
          document.addEventListener("visibilitychange", onVisible);
          teardown.push(function () {
            document.removeEventListener("visibilitychange", onVisible);
          });
        } catch (e) {
          console.error(LOG + " poller setup failed:", errText(e));
        }

        // 2) settings page — a top-level "珍珠贝悬浮球" entry in Settings.
        //
        // 2026-10-19: 这里原本注册 `settings.plugins.tab`（Settings → 内置插件
        // 里的二级 tab），实机上一直看不到：该 slot 由 ui-settings-plugins 的
        // "settings.section" 条目通过 children 表声明，声明时机晚于本插件的
        // 首次投影，懒注册没有真正落地（宿主侧 bundle 已确认被服务、Node 仿真
        // 里 apply() 也返回 registrations: 1，所以不是代码语法问题）。
        //
        // 改成注册 `settings.section`：这是同 profile 下 dsh-self-improved
        // （order:27）与 dsh-theme-endfield（order:35）都在用、且实机确认能显示
        // 成左侧一级导航项的稳定模式。`settings.section` 由 ui-settings-general
        // 声明，本插件同样用 ctx.slots.inject() 等它挂载后再注册。
        //
        // 注意：
        // - `label` 是 thunk，宿主每次投影都会重新读，所以文案跟随当前语言，
        //   不需要因为切换语言而重新注册。
        // - `id` 必须是本插件专属（"pearl-shell"），复用宿主的 "plugins" 会顶掉
        //   宿主自带的「内置插件」页面。
        // - 回调 props 只保证给到 slot 声明的 hooks；`t` 通过 inject 显式注入，
        //   SettingsSection 内部也有 `props.t ?? tr` 兜底。
        try {
          var SettingsSection = createSettingsSection();
          ctx.slots.inject("settings.section", function () {
            return ctx.slots.register(
              {
                name: "settings.section",
                id: SETTINGS_ENTRY_ID,
                order: 60,
                label: function () {
                  return t("nav");
                },
                locale: NS,
                inject: function () {
                  return { t: t };
                }
              },
              function (props) {
                return h(SettingsSection, props);
              }
            );
          });
        } catch (e) {
          console.error(LOG + " settings section registration failed:", errText(e));
        }

        ctx.effect(function () {
          return function () {
            for (var i = teardown.length - 1; i >= 0; i -= 1) {
              try {
                if (typeof teardown[i] === "function") teardown[i]();
              } catch (e) {
                console.error(LOG + " teardown step failed:", errText(e));
              }
            }
            teardown.length = 0;
            lastState = null;
            lastSoundSeq = null;
            lastEventSeq = null;
            disposeAudio();
          };
        }, PLUGIN_ID + ": teardown");
      } catch (e) {
        // Absolute last resort: keep a quiet small dot rather than a blank page.
        console.error(LOG + " plugin disabled after error:", errText(e));
        try {
          if (typeof document !== "undefined" && document.body && !document.querySelector(".dsh-whale-dot-degraded")) {
            var dot = document.createElement("div");
            dot.className = "dsh-whale-dot-degraded";
            dot.style.cssText = "position:fixed;left:auto;right:18px;bottom:96px;width:14px;height:14px;border-radius:50%;background:#9aa4b2;opacity:.6;z-index:2147482000";
            dot.title = PLUGIN_ID + " degraded";
            document.body.appendChild(dot);
          }
        } catch (inner) {
          /* nothing left to do */
        }
      }
    }

    var inject = ["slots", "locale"];

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});
