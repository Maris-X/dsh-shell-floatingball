"""由 test_host_bridge.mjs --quit 启动。用离屏 Qt 菜单和临时配置验证进程退出码。"""
import marshal
import os
from pathlib import Path
import sys
import tempfile
import types
from unittest.mock import patch


def run(action, exe):
    os.environ["QT_QPA_PLATFORM"] = "offscreen"
    if exe:
        from PyInstaller.archive.readers import CArchiveReader
        pet = types.ModuleType("pet")
        pet.__file__ = str(Path(__file__).with_name("pet.py"))
        exec(marshal.loads(CArchiveReader(exe).extract("pet")), vars(pet))
    else:
        import pet

    app = pet.QApplication([])
    app.setQuitOnLastWindowClosed(False)
    with tempfile.TemporaryDirectory() as tmp:
        config = Path(tmp) / "pet-config.json"
        pet.config_path = lambda: config
        # 保留真实 QAction 和信号，只模拟系统托盘和用户的菜单选择。
        with patch.object(pet, "QSystemTrayIcon") as tray, patch.object(pet.subprocess, "Popen") as popen:
            ball = pet.WhaleBall(pet.PetConfig(), pet.StateClient(1))
            ball._anim.stop()
            def choose():
                if action == "tray":
                    menu = tray.return_value.setContextMenu.call_args.args[0]
                    next(a for a in menu.actions() if a.text() == "退出").trigger()
                else:
                    label = {"menu": "退出悬浮球", "restart": "重启悬浮球"}[action]
                    class TestMenu(pet.QMenu):
                        def exec(self, pos):
                            return next(a for a in self.actions() if a.text() == label)

                    with patch.object(pet, "QMenu", TestMenu):
                        ball._show_menu(pet.QPoint())

            pet.QTimer.singleShot(0, choose)
            pet.QTimer.singleShot(3000, lambda: app.exit(99))
            code = app.exec()
            assert config.is_file()
            tray.return_value.hide.assert_called_once()
            popen.assert_not_called()
            return code


if __name__ == "__main__":
    sys.exit(run(*sys.argv[1:]))
