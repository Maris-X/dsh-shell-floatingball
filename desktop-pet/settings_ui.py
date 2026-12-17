"""Native settings dialog. Edits stay in a draft until the user saves."""
from __future__ import annotations

import os
from PySide6.QtCore import Qt, QTimer
from PySide6.QtGui import QGuiApplication, QFont, QFontDatabase
from PySide6.QtWidgets import (
    QAbstractSpinBox, QButtonGroup, QDialog, QFileDialog, QFrame,
    QHBoxLayout, QLabel, QMessageBox, QScrollArea, QSizePolicy, QSlider,
    QSpinBox, QVBoxLayout, QWidget,
)

from core import STATE_LABEL, PetConfig, app_version, config_path
from preview_ui import PreviewPanel
from soft_ui import Card, SoftButton, Switch, LIGHT, DARK

SOUND_ROWS = (
    ("success", "任务完成", "Success"),
    ("error", "任务失败", "Error"),
    ("waiting", "等待确认", "Waiting"),
)
PREVIEW_BALL_SIZE = 96


def label(text, name="", wrap=False):
    item = QLabel(text)
    item.setObjectName(name)
    item.setTextFormat(Qt.TextFormat.PlainText)
    item.setWordWrap(wrap)
    return item


def row(*items, gap=16):
    box = QHBoxLayout()
    box.setSpacing(gap)
    for item in items:
        if item is None:
            box.addStretch()
        else:
            box.addWidget(item)
    return box


def button(text, action, **kwargs):
    item = SoftButton(text, **kwargs)
    item.clicked.connect(action)
    return item


class PixelBox(QSpinBox):
    # The Windows QSS spinbox style can reserve the entire field for hidden arrows.
    def resizeEvent(self, event):
        super().resizeEvent(event)
        self.lineEdit().setGeometry(self.rect().adjusted(6, 4, -6, -4))

    def changeEvent(self, event):
        super().changeEvent(event)
        if self.lineEdit() is not None:
            self.lineEdit().setGeometry(self.rect().adjusted(6, 4, -6, -4))


class SettingsDialog(QDialog):
    def __init__(self, cfg: PetConfig, client, parent: QWidget | None = None):
        super().__init__(parent)
        self.cfg, self.client = cfg, client
        self._version = app_version()
        self.setWindowTitle("珍珠贝悬浮球 · 设置")
        self.setWindowFlag(Qt.WindowType.WindowStaysOnTopHint, True)
        self.colors = LIGHT
        self.setObjectName("pearlSettings")
        font = QFont([name for name in ("Inter", "Microsoft YaHei UI", "Segoe UI") if name in QFontDatabase.families()] or ["sans-serif"])
        font.setPixelSize(16)
        self.setFont(font)
        self._snd_check, self._snd_file, self._snd_name = {}, {}, {}
        self._snd_vol, self._snd_vol_label = {}, {}
        self._checks, self._sliders = {}, {}
        self._cards = [[], [], [], []]
        self._page = 0
        self._baseline = cfg.remote_patch()

        layout = QVBoxLayout(self)
        layout.setContentsMargins(0, 24, 0, 20)
        layout.setSpacing(0)
        self.lb_online = label("", "meta")
        head = row(label("珍珠贝悬浮球", "title"), label("v" + self._version, "meta"),
                   None, self.lb_online, gap=12)
        head.setContentsMargins(32, 0, 32, 16)
        layout.addLayout(head)
        self.tabs = QButtonGroup(self)
        nav = row(gap=8)
        nav.setContentsMargins(24, 0, 24, 0)
        for index, text in enumerate(("外观", "声音", "状态预览", "高级")):
            b = SoftButton(text, elevated=True)
            b.setCheckable(True)
            self.tabs.addButton(b, index)
            nav.addWidget(b, 1)
        self.tabs.idClicked.connect(self._select_page)
        layout.addLayout(nav)

        self._scroll = QScrollArea()
        self._scroll.setFrameShape(QFrame.Shape.NoFrame)
        self._scroll.setWidgetResizable(True)
        self._scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        self._content = QWidget()
        self._content.setObjectName("canvas")
        self._body = QVBoxLayout(self._content)
        self._body.setContentsMargins(24, 16, 24, 28)
        self._body.setSpacing(16)  # each card reserves another 8 px for hover
        self._appearance()
        self._sounds()
        self._preview_page()
        self._advanced()
        self._body.addStretch()
        self._scroll.setWidget(self._content)
        layout.addWidget(self._scroll, 1)

        reset = button("恢复默认", lambda: self._load(PetConfig().remote_patch()), plain=True)
        cancel = button("取消", self.reject)
        save = button("保存", self._save, primary=True, elevated=True)
        save.setDefault(True)
        for item in (reset, cancel, save):
            item.setFixedWidth(104)
        footer = row(reset, None, cancel, save, gap=12)
        footer.setContentsMargins(24, 4, 24, 0)
        layout.addLayout(footer)
        self._select_page(0)
        self._load(self._baseline)
        QGuiApplication.styleHints().colorSchemeChanged.connect(self._theme)
        self._refresh_debug()
        self._timer = QTimer(self)
        self._timer.timeout.connect(self._refresh_debug)
        self._timer.start(1000)
        self.finished.connect(self._timer.stop)
        self.finished.connect(self.preview.view._anim.stop)
        self.finished.connect(self.preview._walk_timer.stop)
        self.setMinimumSize(464, 380)
        geo = self.screen().availableGeometry()
        self.resize(min(680, geo.width()-48), min(960, geo.height()-72))

    def _card(self, page, title, icon):
        card = Card(title, icon)
        self._cards[page].append(card)
        self._body.addWidget(card)
        return card.content

    def _select_page(self, index):
        self._page = index
        self._refresh_debug()
        self.tabs.button(index).setChecked(True)
        for page, cards in enumerate(self._cards):
            for card in cards:
                card.setVisible(page == index)
        self._scroll.verticalScrollBar().setValue(0)
        if index == 2:
            self.preview.view._anim.start()
        else:
            self.preview.view._anim.stop()
            self.preview._walk_timer.stop()

    def _check(self, box, key, text):
        item = Switch(text)
        self._checks[key] = item
        box.addWidget(item)
        return item

    def _slider(self, box, key, text, *, size=False):
        slider = QSlider(Qt.Orientation.Horizontal)
        slider.setRange(*((28, 256) if size else (0, 100)))
        slider.setSingleStep(1 if size else 5)
        slider.setAccessibleName(text)
        slider.setMinimumHeight(32)
        slider.setCursor(Qt.CursorShape.PointingHandCursor)
        self._sliders[key] = slider
        name = label(text)
        name.setMinimumWidth(110)
        name.setMaximumWidth(200)
        name.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Preferred)
        if size:
            value = self.sp_size = PixelBox()
            value.setAccessibleName(text)
            value.setRange(28, 256)
            value.setSuffix(" px")
            value.setButtonSymbols(QAbstractSpinBox.ButtonSymbols.NoButtons)
            value.setAlignment(Qt.AlignmentFlag.AlignCenter)
            value.setFixedSize(96, 48)
            value.valueChanged.connect(slider.setValue)
            slider.valueChanged.connect(value.setValue)
        else:
            value = label("0%", "value")
            value.setMinimumWidth(56)
            value.setAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
            slider.valueChanged.connect(lambda v: value.setText(f"{v}%"))
        controls = row(name, slider, value)
        controls.setStretch(0, 1)
        controls.setStretch(1, 2)
        box.addLayout(controls)
        return slider, value

    def _appearance(self):
        theme = self._card(0, "界面主题", "palette")
        self.modes = {}
        self.themes = QButtonGroup(self)
        choices = row(gap=8)
        for key, text in (("system", "跟随系统"), ("light", "浅色"), ("dark", "深色")):
            b = SoftButton(text, icon=key)
            b.setCheckable(True)
            self.themes.addButton(b)
            self.modes[key] = b
            choices.addWidget(b, 1)
        theme.addLayout(choices)
        self.themes.buttonClicked.connect(self._theme)

        display = self._card(0, "悬浮球显示", "shell")
        self.cb_global = self._check(display, "enabled", "启用悬浮球")
        self.cb_enabled = self._check(display, "petEnabled", "启用桌面悬浮球")
        self.sl_size, _ = self._slider(display, "petSize", "悬浮球大小", size=True)
        self.cb_lamp = self._check(display, "petShowLamp", "显示状态光晕")
        self.cb_progress = self._check(display, "petShowProgress", "显示进度环")
        self.cb_bubble = self._check(display, "petShowBubble", "显示气泡提示")

    def _sounds(self):
        box = self._card(1, "桌面提示音", "sound")
        self.sl_vol, self.lb_vol = self._slider(box, "soundVolume", "总音量")
        box.addWidget(label("总音量同时影响桌面提示音和进程提示音。", "meta", True))
        self.cb_sound = self._check(box, "petSoundEnabled", "播放状态提示音")
        self._sound_tools = []
        for kind, text, suffix in SOUND_ROWS:
            self._snd_check[kind] = self._check(box, "petSoundOn"+suffix, text)
            self._snd_vol[kind], self._snd_vol_label[kind] = self._slider(
                box, "petSound"+suffix+"Volume", text+"音量")
            name = label("", "meta")
            name.setSizePolicy(QSizePolicy.Policy.Ignored, QSizePolicy.Policy.Preferred)
            self._snd_name[kind] = name
            tools = [button("选择…", lambda _=False, k=kind: self._pick_sound(k)),
                     button("默认", lambda _=False, k=kind: self._reset_sound(k)),
                     button("试听", lambda _=False, k=kind: self._preview(k))]
            for item in tools:
                item.setFixedWidth(76)
                item.setAccessibleName(text + item.text())
            self._sound_tools.extend(tools)
            controls = row(name, *tools, gap=8)
            controls.setStretch(0, 1)
            box.addLayout(controls)
        self.lb_snd_hint = label("自定义音频将转为 WAV，响度统一为 −19.5 LUFS。", "meta", True)
        box.addWidget(self.lb_snd_hint)
        web = self._card(1, "进程提示音", "bell")
        self.cb_web = self._check(web, "soundEnabled", "启用进程提示音")
        for _, text, suffix in SOUND_ROWS:
            self._check(web, "soundOn"+suffix, text)
        web.addWidget(label("在 DSH 设置页的“声音”中可试听进程提示音。", "meta", True))
        for item in (self.cb_enabled, self.cb_sound, self.cb_web):
            item.toggled.connect(self._dependencies)

    def _dependencies(self):
        desktop = self.cb_enabled.isChecked()
        enabled = desktop and self.cb_sound.isChecked()
        for obj in (self.cb_lamp, self.cb_progress, self.cb_bubble, self.sp_size, self.sl_size, self.cb_sound):
            obj.setEnabled(desktop)
        for item in (*self._snd_check.values(), *self._snd_vol.values(), *self._sound_tools):
            item.setEnabled(enabled)
        for _, _, suffix in SOUND_ROWS:
            self._checks["soundOn"+suffix].setEnabled(self.cb_web.isChecked())

    def _preview_page(self):
        box = self._card(2, "状态预览", "preview")
        self.preview = PreviewPanel(ball_size=PREVIEW_BALL_SIZE)
        box.addWidget(self.preview)
        self.cb_lamp.toggled.connect(self.preview.view.set_show_glow)
        self.cb_progress.toggled.connect(self.preview.view.set_show_progress)

    def _advanced(self):
        box = self._card(3, "会话与日志", "advanced")
        self.cb_subagents = self._check(box, "includeSubagents", "进度计入子代理")
        self.cb_debuglog = self._check(box, "debugLog", "记录调试日志")
        info = self._card(3, "连接与诊断", "activity")
        self.lb_port, self.lb_state = label(""), label("")
        self._debug = {}
        for key, text in (("port", "DSH 端口"), ("state", "当前状态"), ("soundSeq", "声音序号"),
                          ("progress", "进度"), ("snapshot", "快照"), ("events", "最近事件"), ("log", "宿主日志")):
            value = {"port": self.lb_port, "state": self.lb_state}.get(key) or label("", "detail", True)
            value.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)
            self._debug[key] = value
            if key in ("events", "log", "snapshot"):
                info.addWidget(label(text, "meta"))
                info.addWidget(value)
            else:
                info.addLayout(row(label(text, "meta"), None, value))

    def _mode(self):
        return next((key for key, b in self.modes.items() if b.isChecked()), "system")

    def _theme(self, *_):
        mode = self._mode()
        system_dark = QGuiApplication.styleHints().colorScheme() == Qt.ColorScheme.Dark
        c = self.colors = DARK if mode == "dark" or (mode == "system" and system_dark) else LIGHT
        self.setStyleSheet("""
            QDialog#pearlSettings, QScrollArea, QWidget#canvas { background: %(canvas)s; }
            QWidget { color: %(ink)s; font-family: "Microsoft YaHei UI"; font-size: 16px; }
            QFrame#surface { background: %(card)s; border-radius: 24px; }
            QLabel { background: transparent; }
            QLabel#title { font-size: 28px; font-weight: 600; }
            QLabel#heading { font-size: 20px; font-weight: 600; }
            QLabel#meta, QLabel#value { color: %(muted)s; font-size: 14px; }
            QSpinBox, QLabel#value { font-family: "Segoe UI"; }
            QLabel#detail { font-size: 14px; }
            QPushButton { font-weight: 500; }
            QSpinBox, QComboBox {
                background: %(canvas)s; padding: 0 12px; min-height: 40px;
                border: 4px solid transparent; border-radius: 16px;
            }
            QSpinBox QLineEdit { background: transparent; color: %(ink)s; }
            QComboBox QAbstractItemView {
                background: %(card)s; color: %(ink)s; selection-background-color: #6366f1;
                selection-color: white; padding: 8px; border: none;
            }
            QSpinBox:focus, QComboBox:focus { border-color: rgba(99,102,241,52); background: %(card)s; }
            QSlider { border: 3px solid transparent; border-radius: 16px; padding: 0 4px; }
            QSlider:focus { border-color: rgba(99,102,241,80); }
            QSlider::groove:horizontal { height: 6px; border-radius: 3px; background: %(track)s; }
            QSlider::sub-page:horizontal { background: #6366f1; border-radius: 3px; }
            QSlider::handle:horizontal {
                width: 16px; margin: -7px 0; border-radius: 10px;
                background: white; border: 2px solid #818cf8;
            }
            QSlider::sub-page:horizontal:disabled, QSlider::handle:horizontal:disabled {
                background: %(track)s; border-color: %(track)s;
            }
            QSpinBox:disabled, QLabel:disabled { color: %(muted)s; }
            QScrollBar:vertical { width: 8px; background: transparent; }
            QScrollBar::handle:vertical { background: %(track)s; min-height: 32px; border-radius: 4px; }
            QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical { height: 0; }
            QScrollBar::add-page:vertical, QScrollBar::sub-page:vertical { background: transparent; }
        """ % c)
        for group in self._cards:
            for card in group:
                card.lift(card.motion.currentValue())
        self.update()

    def _load(self, values):
        self.lb_snd_hint.setText("自定义音频将转为 WAV，响度统一为 −19.5 LUFS。")
        for key, cb in self._checks.items():
            cb.setChecked(values[key])
        for key, sl in self._sliders.items():
            sl.setValue(values[key] if key == "petSize" else round(values[key] * 100))
        for kind, _, suffix in SOUND_ROWS:
            path = values["petSound"+suffix+"File"]
            self._snd_file[kind] = path
            self._snd_name[kind].setText(self._file_label(path))
            self._snd_name[kind].setToolTip(path or "内置音效")
        self.preview.view.set_show_glow(self.cb_lamp.isChecked())
        self.preview.view.set_show_progress(self.cb_progress.isChecked())
        self._dependencies()
        self.modes[values["settingsTheme"]].setChecked(True)
        self._theme()

    def _draft(self):
        vals = {key: cb.isChecked() for key, cb in self._checks.items()}
        for key, sl in self._sliders.items():
            vals[key] = sl.value() if key == "petSize" else sl.value()/100
        for kind, _, suffix in SOUND_ROWS:
            vals["petSound"+suffix+"File"] = self._snd_file[kind]
        vals["settingsTheme"] = self._mode()
        return vals

    def sync_config(self):
        # Keep in-progress edits. Pull only untouched fields from the other view.
        fresh = self.cfg.remote_patch()
        changes = {k: v for k, v in self._draft().items() if v != self._baseline[k]}
        self._baseline = fresh
        self._load({**fresh, **changes})

    def _refresh_debug(self):
        client = self.client
        online = bool(getattr(client, "online", False))
        self.lb_online.setTextFormat(Qt.TextFormat.RichText)
        self.lb_online.setText('<span style="color:%s">●</span>  %s' %
                               (("#10b981", "已连接") if online else ("#f59e0b", "未连接")))
        self.lb_port.setText(str(getattr(client, "port", "—")))
        state = getattr(client, "state", "DISCONNECTED") if online else "DISCONNECTED"
        self.lb_state.setText(STATE_LABEL.get(state, state))
        if self._page != 3:
            return
        data = getattr(client, "latest", {}) or {}
        snap = data.get("snapshot") or {}
        prog = snap.get("progress") or {}
        self._debug["soundSeq"].setText(str(data.get("soundSeq", 0)))
        count = f"{prog.get('completed', 0)}/{prog.get('total', 0)}" if prog else "—"
        self._debug["progress"].setText(count + (" · " + str(prog["current"]) if prog.get("current") else ""))
        self._debug["snapshot"].setText(" · ".join(str(snap[k]) for k in ("title", "detail", "phase") if snap.get(k)) or "—")
        events = (data.get("events") or [])[:10]
        self._debug["events"].setText("\n".join(" · ".join(str(e[k]) for k in ("title", "detail") if e.get(k))
                                                   or str(e.get("kind", "")) for e in events) or "暂无事件")
        self._debug["log"].setText("\n".join((data.get("log") or [])[-12:]) or "暂无日志")

    def _save(self):
        self.sp_size.interpretText()
        self.cfg.apply_remote(self._draft())
        self.cfg.save(config_path())
        self.accept()

    @staticmethod
    def _file_label(path: str) -> str:
        if not path:
            return "内置"
        return os.path.basename(path) or path

    def _pick_sound(self, kind: str) -> None:
        path, _ = QFileDialog.getOpenFileName(
            self, "选择提示音", "", "音频文件 (*.wav *.ogg *.mp3 *.m4a *.flac);;所有文件 (*.*)")
        if not path:
            return
        from sound import import_audio

        try:
            self.setCursor(Qt.CursorShape.WaitCursor)
            wav, msg = import_audio(path, kind)
        finally:
            self.unsetCursor()
        if not wav:
            QMessageBox.warning(self, "没法用这个文件", msg)
            return
        self._snd_file[kind] = wav
        self._snd_name[kind].setText(self._file_label(wav))
        self._snd_name[kind].setToolTip(wav)
        self.lb_snd_hint.setText(msg)

    def _reset_sound(self, kind: str) -> None:
        self._snd_file[kind] = ""
        self._snd_name[kind].setText("内置")
        self._snd_name[kind].setToolTip("内置音效")
        self.lb_snd_hint.setText("已恢复内置音效")

    def _preview(self, kind: str) -> None:
        """试听：用界面上**当前**的设置播，而不是配置里存的那份。"""
        try:
            from sound import SoundPlayer

            sp = SoundPlayer()
            sp.volume = self.sl_vol.value() / 100.0
            sp.set_file(kind, self._snd_file.get(kind, ""))
            sp.set_kind_volume(kind, self._snd_vol[kind].value() / 100.0)
            sp.play(kind, force=True)
        except Exception:
            self.lb_snd_hint.setText("无法播放，请检查音频文件。")
