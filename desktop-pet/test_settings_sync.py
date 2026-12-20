# -*- coding: utf-8 -*-
"""设置界面对齐与保存链路的离线校验（2026-11-16）。

背景：主人反馈「右键打开的设置界面和 harness 里的设置界面不同步，差的版本有点多」。
这里把「两边必须是同一份配置」这件事变成可跑的断言：

1. 插件 schema（client.js 的 CONFIG_DEFAULTS）里的**桌面球相关键**，
   每一个都能从桌宠设置页回写（core.PetConfig.remote_patch）；
   两端共用主题、提示音开关、进程提示音及桌面球选项。
2. 设置页保存后，cfg 里的值跟界面上的值一致（含 1px 球径、每音效音量/文件）。
3. 版本号能读到（与 package.json 同一个数）。

用法：python test_settings_sync.py
"""
from __future__ import annotations

import os
import re
import sys
import tempfile

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

from PySide6.QtWidgets import QApplication  # noqa: E402

import core  # noqa: E402
import settings_ui  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
CLIENT_JS = os.path.join(HERE, "..", "client.js")

fails: list[str] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    print(f"  {name:<46} {'OK' if ok else 'FAIL'}{('  ' + detail) if detail else ''}")
    if not ok:
        fails.append(name + (": " + detail if detail else ""))


def client_keys() -> set[str]:
    with open(CLIENT_JS, encoding="utf-8") as fh:
        text = fh.read()
    m = re.search(r"var CONFIG_DEFAULTS = \{(.*?)\n    \};", text, re.S)
    if not m:
        return set()
    return set(re.findall(r"^\s*(\w+):", m.group(1), re.M))


def main() -> int:
    app = QApplication.instance() or QApplication(sys.argv)   # noqa: F841

    print("── 1) 两个设置界面的键对齐 ──")
    keys = client_keys()
    check("读到 client.js 的配置键", len(keys) >= 20, "%d 个" % len(keys))
    patch = set(core.PetConfig().remote_patch())
    missing = keys - patch
    check("桌面球相关键都能从设置页回写", not missing, str(sorted(missing)))
    extra = patch - keys
    check("回写的键插件都认识", not extra, str(sorted(extra)))
    print("── 2) 版本号 ──")
    ver = core.app_version()
    pkg = os.path.join(HERE, "..", "package.json")
    want = ""
    if os.path.isfile(pkg):
        import json
        want = str(json.load(open(pkg, encoding="utf-8")).get("version") or "")
    check("版本号与 package.json 一致", bool(ver) and ver == want, "%s / %s" % (ver, want))

    print("── 3) 设置页保存 ──")
    tmpdir = tempfile.mkdtemp()
    settings_ui.config_path = lambda: __import__("pathlib").Path(tmpdir) / "pet-config.json"
    try:
        cfg = core.PetConfig()
        cfg.ball_size = 70
        dlg = settings_ui.SettingsDialog(cfg, type("C", (), {"port": 1, "state": "IDLE",
                                                             "online": True})())
        check("球径控件按 1px 步长", dlg.sp_size.singleStep() == 1,
              "step=%d" % dlg.sp_size.singleStep())
        check("初始球径来自配置", dlg.sp_size.value() == 70, str(dlg.sp_size.value()))
        # 三个音效各有一组 开关/文件/音量/试听
        check("三个音效行都在", set(dlg._snd_vol) == {"success", "error", "waiting"},
              str(sorted(dlg._snd_vol)))

        check("两端所有可编辑项一致", set(dlg._draft()) == keys)
        dlg.modes["dark"].click()
        check("深色即时预览，不污染保存值", dlg.colors is settings_ui.DARK and cfg.settings_theme == "system")
        dlg.modes["light"].click()
        check("浅色即时预览", dlg.colors is settings_ui.LIGHT)
        dlg.modes["system"].click()
        cfg.apply_remote({"settingsTheme": "dark", "petSoundOnError": False, "soundVolume": 0,
                          "soundOnWaiting": False, "enabled": False})
        dlg.sp_size.setValue(73)
        dlg.sync_config()
        check("远端切深色，保留本机草稿", dlg.colors is settings_ui.DARK and dlg.sp_size.value() == 73)
        check("关闭值保持布尔值", cfg.sound_on_error is False and not dlg._snd_check["error"].isChecked())
        check("零音量往返", not dlg.sl_vol.value() and dlg._draft()["soundVolume"] == 0)
        check("静音时仍启用悬浮球", not dlg.cb_global.isChecked() and dlg.cb_enabled.isChecked()
              and not dlg._checks["soundOnWaiting"].isChecked())
        check("两个开关名称", dlg.cb_global.text() == "启用提示音" and dlg.cb_enabled.text() == "启用悬浮球")
        check("静音不影响外观", dlg.sp_size.isEnabled() and not dlg.cb_web.isEnabled() and not dlg.cb_sound.isEnabled())
        dlg.cb_enabled.setChecked(False)
        check("两个开关同时关闭仍能操作", dlg.cb_enabled.isEnabled() and dlg.cb_global.isEnabled())
        dlg.cb_global.setChecked(True)
        check("关闭悬浮球仍可配置进程提示音", dlg.cb_web.isEnabled() and dlg.sl_vol.isEnabled()
              and not dlg.cb_sound.isEnabled() and not dlg.sp_size.isEnabled())
        check("静音保留各自的提醒类型", not dlg._draft()["petSoundOnError"] and not dlg._draft()["soundOnWaiting"])
        dlg._load(core.PetConfig().remote_patch())
        check("恢复默认不提前保存", dlg._draft()["settingsTheme"] == "system" and cfg.settings_theme == "dark")
        dlg.modes["light"].click()
        dlg.font_size.setValue(18)
        check("字号预览不覆盖保存值", dlg.cb_global.font().pixelSize() == 18 and cfg.settings_font_size == 13)
        dlg.sp_size.setValue(65)                     # 奇数，验证不再被规整
        dlg.sl_vol.setValue(55)
        dlg._snd_vol["error"].setValue(40)
        dlg._snd_file["waiting"] = r"E:\tmp\custom_waiting.wav"
        dlg.cb_enabled.setChecked(True)
        dlg.cb_subagents.setChecked(True)
        dlg.cb_debuglog.setChecked(False)
        dlg._save()

        check("字号保存后重新加载", core.PetConfig.load(settings_ui.config_path()).settings_font_size == 18)
        check("主题保存后重新加载", core.PetConfig.load(settings_ui.config_path()).settings_theme == "light")
        check("球径 65 原样存下（1px）", cfg.ball_size == 65, str(cfg.ball_size))
        check("总音量 0.55", abs(cfg.sound_volume - 0.55) < 1e-6, "%.2f" % cfg.sound_volume)
        check("出错音效音量 0.40", abs(cfg.sound_error_volume - 0.40) < 1e-6,
              "%.2f" % cfg.sound_error_volume)
        check("等待音效文件被记住", cfg.sound_waiting_file.endswith("custom_waiting.wav"),
              cfg.sound_waiting_file)
        check("子代理开关跟随界面", cfg.include_subagents is True)
        check("调试日志开关跟随界面", cfg.debug_log is False)

        import json
        saved = json.load(open(os.path.join(tmpdir, "pet-config.json"), encoding="utf-8"))
        check("写盘内容与内存一致", saved["ball_size"] == 65 and
              abs(saved["sound_error_volume"] - 0.40) < 1e-6,
              "ball_size=%s" % saved["ball_size"])

        # 拦截实际播放和网络请求，验证两个菜单入口与静音行为。
        from unittest.mock import Mock, patch
        import pet

        with patch.object(pet, "config_path", settings_ui.config_path), patch.object(pet, "QSystemTrayIcon"):
            ball = pet.WhaleBall(core.PetConfig(), core.StateClient(1))
            ball._anim.stop()
            ball._push_config = Mock()
            ball._sound.play = Mock()
            ball.show_bubble = Mock()
            ball._seen_sound_seq = 0

            ball.show()
            ball._prepare_menu()
            menu = ball._tray.setContextMenu.call_args.args[0]
            check("右键和托盘共用四项菜单", menu is ball._menu and
                  [a.text() for a in menu.actions()] == ["设置", "隐藏", "重启", "退出"])
            check("紧凑菜单保留可点击行高", menu.sizeHint().width() <= 130 and
                  all(menu.actionGeometry(a).height() >= 26 for a in menu.actions()))
            menu.actions()[1].trigger()
            ball._prepare_menu()
            check("隐藏后可从托盘恢复", not ball.isVisible() and menu.actions()[1].text() == "显示")
            menu.actions()[1].trigger()
            check("托盘恢复显示", ball.isVisible())
            check("总音量与分项音量步进 1%", all(sl.singleStep() == 1 and sl.pageStep() == 1
                  for sl in (dlg.sl_vol, *dlg._snd_vol.values())))

            def notify(seq, kind, silent=False):
                ball.client.latest = {"soundSeq": seq, "events": [
                    {"kind": kind, "sound": False if silent else kind}]}
                ball._handle_sound()

            with patch.object(ball.cfg, "plugin_enabled", False):
                notify(1, "success")
                check("静音只改变提示音总开关", not ball.cfg.plugin_enabled and ball.cfg.enabled
                      and ball.cfg.sound_enabled and ball.cfg.web_sound and not ball._sound.play.called)
                ball.cfg.plugin_enabled = True
                notify(2, "waiting", silent=True)
                check("取消静音不补响，气泡照常显示", not ball._sound.play.called and ball.show_bubble.call_count == 2)
                ball.cfg.sound_on_error = False
                notify(3, "error")
                ball.cfg.web_success = False
                notify(4, "success")
                notify(4, "success")
                ball._sound.play.assert_called_once_with("success")
                check("两端分别筛选音效，重复轮询不重复弹泡", ball.show_bubble.call_count == 4)
    finally:
        import shutil
        shutil.rmtree(tmpdir, ignore_errors=True)

    print()
    if fails:
        print(f"结果：{len(fails)} 项失败")
        for f in fails:
            print("  -", f)
        return 1
    print("结果：全部通过")
    return 0


if __name__ == "__main__":
    sys.exit(main())
