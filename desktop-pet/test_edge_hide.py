"""离屏实测贴边计时、动画、绘制与鼠标操作，不接入本机 DSH。"""
import os
from pathlib import Path
import tempfile
from unittest.mock import patch

os.environ["QT_QPA_PLATFORM"] = "offscreen"

from PySide6.QtCore import QPoint, QRect, Qt
from PySide6.QtTest import QTest
import pet


def check(ball):
    left = Qt.MouseButton.LeftButton
    area = ball.screen().availableGeometry()
    assert ball._edge_idle.interval() == 3000
    assert ball._edge_idle.isSingleShot()
    width = ball.width()
    mid = width // 2
    x, y = area.center().x() - mid, area.center().y() - mid
    right = area.right() - width + 1
    bottom = area.bottom() - width + 1
    ball.move(x, y)
    ball._tuck_edge()
    assert ball._edge_offset.isNull()
    # 副屏在主屏左侧，底边留有任务栏。
    assert ball._nearest_edge(QRect(-100, 100, 100, 100), QRect(-1600, 0, 1600, 940)) == (0, 1, 0)
    assert ball._nearest_edge(QRect(-800, 840, 100, 100), QRect(-1600, 0, 1600, 940)) == (0, 0, 1)

    for home, click in (
        (QPoint(area.left(), y), QPoint(5, mid)),
        (QPoint(right, y), QPoint(width - 5, mid)),
        (QPoint(x, area.top()), QPoint(mid, 5)),
        (QPoint(x, bottom), QPoint(mid, width - 5)),
    ):
        ball.move(home)
        ball._tuck_edge()
        slide = ball._edge_slide
        slide.setCurrentTime(slide.duration() // 2)
        assert 0.45 < ball._edge_progress < 0.55
        slide.setCurrentTime(slide.duration())
        image = ball.grab().toImage()
        assert 96 <= image.pixelColor(click * image.devicePixelRatio()).alpha() <= 105
        # 从对应屏幕边缘沿直径数不透明像素，排除光晕与透明窗口留白。
        horizontal = click.y() == mid
        span = sum((image.pixelColor(i, image.height() // 2) if horizontal else
                    image.pixelColor(image.width() // 2, i)).alpha() > 50
                   for i in range(image.width()))
        assert abs(span / image.devicePixelRatio() - ball._size * 0.60) <= 1
        assert ball.pos() == home
        ball._save_position()
        assert (ball.cfg.x, ball.cfg.y) == home.toTuple()
        QTest.mouseClick(ball, left, pos=click)
        slide.setCurrentTime(round(slide.duration() * 0.7))
        assert -0.10 < ball._edge_progress < 0
        slide.setCurrentTime(slide.duration())
        assert ball._edge_offset.isNull() and ball._edge_idle.isActive()
        assert ball._panel is None and ball.pos() == home

    # 真正拖到距边 6 px，松手吸附，计时后自动收起。
    ball.move(x, y)
    QTest.mousePress(ball, left, pos=QPoint(mid, mid))
    QTest.mouseMove(ball, QPoint(mid - x + area.left() + 6, mid))
    ball._tuck_edge()
    assert ball._dragging and ball._edge_offset.isNull()
    QTest.mouseRelease(ball, left, pos=QPoint(mid, mid))
    assert ball.x() == area.left() and ball._edge_idle.isActive()
    ball._edge_idle.start(40)
    QTest.qWait(160)
    assert 0 < ball._edge_progress < 1
    ball._edge_idle.setInterval(3000)
    QTest.mouseClick(ball, left, pos=QPoint(mid, mid))
    QTest.qWait(460)
    assert ball._edge_progress == 0 and ball._panel is None
    QTest.mouseClick(ball, left)
    assert ball._panel.isVisible()
    ball._edge_idle.stop()
    ball._tuck_edge()
    assert ball._edge_offset.isNull()
    ball._panel.hide()
    assert ball._edge_idle.isActive()
    ball._show_menu(ball.pos())
    ball._tuck_edge()
    assert ball._edge_offset.isNull()
    ball._menu.hide()

    with patch("soft_ui.reduced_motion", return_value=True):
        ball._tuck_edge()
        assert ball._edge_progress == 1.0
        QTest.mouseClick(ball, left, pos=QPoint(5, mid))
        assert ball._edge_offset.isNull()
        ball._tuck_edge()
        ball.hide_to_tray()
        assert not ball.isVisible() and not ball._edge_idle.isActive()
        ball.toggle_visibility()
        assert ball.isVisible() and ball._edge_progress == 0
        ball._tuck_edge()
        ball._on_screens_changed()
        assert ball._edge_offset.isNull() and ball._edge_idle.isActive()
        ball._tuck_edge()
        ball.cfg.ball_size = 28
        ball._apply_size()
        assert ball._edge_offset.isNull()
        ball._tuck_edge()
        assert abs(ball._edge_offset.x()) == round((ball.width() + 28) / 2 - 17)


def check_reminders(ball):
    client = ball.client
    client.online = True
    ball.cfg.show_bubble = False
    ball.cfg.plugin_enabled = False
    ball.cfg.ball_size = 60
    ball._apply_size()
    ball.move(ball.screen().availableGeometry().left(), 100)
    home = ball.pos()
    slide = ball._edge_slide

    def tick(state, seq=5):
        client.latest = {"snapshot": {"state": state}, "soundSeq": seq,
                         "events": [{"sound": False, "kind": "success"}]}
        ball._tick()

    def finish():
        slide.setCurrentTime(slide.duration())

    # 首次快照含历史事件；开始任务后弹出，展开动画中切换状态不会重播。
    ball._tuck_edge()
    finish()
    tick("IDLE")
    assert ball._edge_progress == 1
    tick("THINKING")
    slide.setCurrentTime(100)
    tick("WORKING")
    assert slide.currentTime() == 100
    finish()
    assert ball._edge_idle.interval() == 4000 and ball._edge_idle.isActive()
    assert not ball._panel.isVisible() and ball.pos() == home
    QTest.qWait(320)
    tick("WORKING")
    assert ball._edge_idle.remainingTime() < 3950
    tick("WAITING")
    assert ball._edge_idle.remainingTime() > 3750 and ball._edge_offset.isNull()

    # 收起动画可被任务打断。另一会话静音完成时，主状态不变也能提醒一次。
    ball._tuck_edge()
    slide.setCurrentTime(180)
    tick("ERROR")
    assert 0.45 < ball._edge_progress < 0.55
    finish()
    assert ball._edge_idle.interval() == 4000
    with patch("soft_ui.reduced_motion", return_value=True):
        ball._tuck_edge()
        tick("ERROR", 6)
        assert ball._edge_offset.isNull() and ball._edge_idle.interval() == 4000
        ball._tuck_edge()
        tick("ERROR", 6)
        tick("IDLE", 6)
        client.online = False
        tick("IDLE", 6)
        client.online = True
        tick("WORKING", 6)
        assert ball._edge_progress == 1
        tick("SUCCESS", 7)
        assert ball._edge_progress == 0 and ball.pos() == home
        ball._edge_idle.start(50)
        QTest.qWait(120)
        assert ball._edge_progress == 1 and ball.pos() == home
        ball.hide_to_tray()
        tick("THINKING", 7)
        assert not ball.isVisible() and not ball._edge_idle.isActive()
        ball.toggle_visibility()
        QTest.mousePress(ball, Qt.MouseButton.LeftButton)
        tick("WORKING", 7)
        assert ball._dragging and not ball._edge_idle.isActive()
        ball.hide()
        ball.move(ball.screen().availableGeometry().center())
        ball.show()
        tick("SUCCESS", 8)
        ball._tuck_edge()
        assert ball._edge_offset.isNull() and ball._edge_progress == 0


if __name__ == "__main__":
    app = pet.QApplication([])
    app.setQuitOnLastWindowClosed(False)
    with tempfile.TemporaryDirectory() as tmp, patch.object(pet, "QSystemTrayIcon"), \
            patch("soft_ui.reduced_motion", return_value=False), \
            patch.object(pet, "config_path", return_value=Path(tmp) / "pet-config.json"):
        ball = pet.WhaleBall(pet.PetConfig(ball_size=60), pet.StateClient(1))
        ball._anim.stop()
        ball.show()
        check(ball)
        check_reminders(ball)
        ball.hide()
        print("PASS edge hide")
