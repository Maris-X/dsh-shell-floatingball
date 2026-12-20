"""Soft UI controls scoped to the settings window. No changes to the application palette."""
from __future__ import annotations

import re
from functools import lru_cache
from PySide6.QtCore import Qt, QRectF, QSize, QVariantAnimation, QEasingCurve
from PySide6.QtGui import QColor, QPainter, QPainterPath, QPen
from PySide6.QtWidgets import (
    QCheckBox, QFrame, QGraphicsDropShadowEffect, QHBoxLayout, QLabel,
    QPushButton, QSizePolicy, QVBoxLayout, QWidget,
)

LIGHT = dict(canvas="#f1f5f9", card="#ffffff", ink="#1f2937", muted="#64748b",
             quiet="#e7edf6", track="#cbd5e1", icon="#6366f1", well="#efefff",
             focus="#a5b4fc", link="#4f46e5", danger="#be185d")
DARK = dict(canvas="#141a29", card="#212a3e", ink="#f1f5ff", muted="#b6c2d8",
            quiet="#303c54", track="#53627e", icon="#b6b8ff", well="#373e67",
            focus="#a5b4fc", link="#bfc5ff", danger="#f9a8d4")
PRIMARY = "#6366f1"

# Same 24-unit line icons as the web settings. Only absolute M/L/C/Z paths.
ICONS = {
    "palette": "M12 2 C6 2 2 6 2 12 C2 18 7 22 12 22 C16 22 14 19 14 17 C14 14 17 15 19 15 C25 15 22 2 12 2 Z M6 12 L6.5 12 M8 7.5 L8.5 7.5 M13 6 L13.5 6 M17 9 L17.5 9",
    "shell": "M8 21 L3 15 C0 11 2 8 4 8 C4 5 6 4 8 5 C9 1 15 1 16 5 C18 4 20 5 20 8 C22 8 24 11 21 15 L16 21 Z M8 5 L10 15 M16 5 L14 15 M9 21 L8 22 M15 21 L16 22",
    "system": "M4 4 L20 4 C21 4 22 5 22 6 L22 16 C22 17 21 18 20 18 L4 18 C3 18 2 17 2 16 L2 6 C2 5 3 4 4 4 Z M12 18 L12 21 M8 21 L16 21",
    "light": "M17 12 C17 19 7 19 7 12 C7 5 17 5 17 12 Z M12 1 L12 3 M12 21 L12 23 M1 12 L3 12 M21 12 L23 12 M4 4 L5.5 5.5 M18.5 18.5 L20 20 M4 20 L5.5 18.5 M18.5 5.5 L20 4",
    "dark": "M21 13 C20 21 10 25 4 17 C0 11 4 4 10 3 C7 11 14 17 21 13 Z",
    "sound": "M3 9 L7 9 L12 4 L12 20 L7 15 L3 15 Z M16 8 C18 10 18 14 16 16 M19 5 C23 9 23 15 19 19",
    "bell": "M3 17 C6 14 5 12 6 8 C7 1 17 1 18 8 C19 12 18 14 21 17 Z M10 21 C11 22 13 22 14 21",
    "preview": "M22 12 C22 25 2 25 2 12 C2 -1 22 -1 22 12 Z M10 8 L16 12 L10 16 Z",
    "advanced": "M3 6 L8 6 M12 6 L21 6 M8 4 L12 4 L12 8 L8 8 Z M3 17 L13 17 M17 17 L21 17 M13 15 L17 15 L17 19 L13 19 Z",
    "hide": "M3 12 L21 12",
    "show": "M3 12 C7 3 17 3 21 12 C17 21 7 21 3 12 Z M15 12 C15 16 9 16 9 12 C9 8 15 8 15 12 Z",
    "restart": "M4 10 C6 2 18 2 20 10 C23 20 9 24 5 16 M4 4 L4 10 L10 10",
    "quit": "M12 2 L12 12 M6 5 C-2 12 4 22 12 22 C20 22 26 12 18 5",
    "activity": "M2 12 L7 12 L10 4 L14 20 L17 12 L22 12"
}


@lru_cache
def icon_path(key):
    path = QPainterPath()
    tokens = iter(re.findall(r"[MLCZ]|-?[0-9.]+", ICONS[key]))
    for op in tokens:
        n = {"M": 2, "L": 2, "C": 6, "Z": 0}[op]
        method = {"M": path.moveTo, "L": path.lineTo, "C": path.cubicTo, "Z": path.closeSubpath}[op]
        method(*(float(next(tokens)) for _ in range(n)))
    return path


def draw_icon(p, name, color, x, y, size):
    p.save()
    p.translate(x, y)
    p.scale(size / 24, size / 24)
    p.setBrush(Qt.BrushStyle.NoBrush)
    p.setPen(QPen(QColor(color), 1.8, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap,
                  Qt.PenJoinStyle.RoundJoin))
    p.drawPath(icon_path(name))
    p.restore()


def reduced_motion():
    # Windows exposes “Animation effects” separately from the color scheme.
    try:
        import ctypes
        flag = ctypes.c_int()
        if ctypes.windll.user32.SystemParametersInfoW(0x1042, 0, ctypes.byref(flag), 0):
            return not flag.value
    except (AttributeError, OSError):
        pass
    return False


def animate(widget, duration, callback):
    animation = QVariantAnimation(widget)
    animation.setDuration(duration)
    animation.setEasingCurve(QEasingCurve.Type.OutCubic)
    animation.setStartValue(0.)
    animation.setEndValue(1.)
    animation.valueChanged.connect(callback)
    return animation


def transition(animation, on):
    animation.stop()
    animation.setStartValue(float(animation.currentValue()))
    animation.setEndValue(1. if on else 0.)
    if reduced_motion():
        animation.setCurrentTime(animation.duration())
    else:
        animation.start()


def shadow(widget):
    effect = QGraphicsDropShadowEffect(widget)
    widget.setGraphicsEffect(effect)
    return effect


class Chip(QWidget):
    def __init__(self, name):
        super().__init__()
        self.name = name
        self.zoom = 0.
        self.setFixedSize(28, 28)

    def paintEvent(self, event):
        c = self.window().colors
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(QColor(c["well"]))
        p.drawRoundedRect(self.rect(), 8, 8)
        if self.underMouse():
            p.setBrush(QColor(99, 102, 241, 16))
            p.drawRoundedRect(self.rect(), 8, 8)
        side = 17 * (1 + self.zoom * .06)
        draw_icon(p, self.name, c["icon"], 14-side/2, 14-side/2, side)

    def enterEvent(self, e):
        self.update()

    def leaveEvent(self, e):
        self.update()


class Card(QWidget):
    """Keep large panels stationary while scrolling. Animate only the small glyph."""
    def __init__(self, title, icon):
        super().__init__()
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Fixed)
        self.wrap = QVBoxLayout(self)
        self.wrap.setContentsMargins(0, 0, 0, 0)
        self.panel = QFrame()
        self.panel.setObjectName("surface")
        self.wrap.addWidget(self.panel)
        self.content = QVBoxLayout(self.panel)
        self.content.setSpacing(10)
        self.content.setContentsMargins(18, 15, 18, 15)
        head = QHBoxLayout()
        head.setSpacing(9)
        self.chip = Chip(icon)
        head.addWidget(self.chip)
        label = QLabel(title)
        label.setObjectName("heading")
        head.addWidget(label, 1)
        self.content.addLayout(head)
        self.motion = animate(self, 175, self.lift)

    def lift(self, amount):
        # Avoid reflow and a full-panel blur on every animation frame.
        self.chip.zoom = amount
        self.chip.update()

    def enterEvent(self, event):
        transition(self.motion, not reduced_motion())

    def leaveEvent(self, event):
        transition(self.motion, False)


class SoftButton(QPushButton):
    def __init__(self, text, *, icon=None, primary=False, plain=False, elevated=False):
        super().__init__(text)
        self.setAutoDefault(False)
        self.glyph = icon
        self.primary = primary
        self.plain = plain
        self.setMinimumHeight(38)
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Fixed)
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.motion = animate(self, 165, self._lift)
        self.effect = shadow(self) if elevated else None
        self.toggled.connect(self.refresh)
        self.pressed.connect(self.refresh)
        self.released.connect(self.refresh)
        self.refresh()

    def sizeHint(self):
        return QSize(self.fontMetrics().horizontalAdvance(self.text()) + (36 if self.glyph else 24), 38)

    def minimumSizeHint(self):
        return QSize(self.fontMetrics().horizontalAdvance(self.text()) + 12, 38)

    def refresh(self):
        self._lift(self.motion.currentValue())

    def _lift(self, amount):
        if self.effect:
            self.effect.setEnabled(self.isEnabled() and not self.isDown() and (self.primary or self.isChecked()))
            self.effect.setBlurRadius(10)
            self.effect.setOffset(0, 3)
            self.effect.setColor(QColor(99, 102, 241, 38))
        self.update()

    def enterEvent(self, e):
        transition(self.motion, True)

    def leaveEvent(self, e):
        transition(self.motion, False)

    def paintEvent(self, event):
        c = self.window().colors
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        active = self.primary or self.isChecked()
        v = self.motion.currentValue() if self.isEnabled() else 0.
        down = self.isDown()
        fg = "#ffffff" if active else c["ink"] if not self.plain else c["muted"]
        bg = (QColor(99-int(20*v), 102-int(32*v), 241-int(12*v)) if active
              else QColor(c["quiet"]) if not self.plain or v else QColor("transparent"))
        if not self.isEnabled():
            p.setOpacity(.5)
        if active and self.glyph:
            fg, bg = c["link"], QColor(c["well"])
        shift = 0 if down or reduced_motion() else v
        rect = QRectF(2, 3-shift, self.width()-4, self.height()-5)
        if down and not reduced_motion():
            p.translate(rect.center())
            p.scale(.96, .96)
            p.translate(-rect.center())
        p.setPen(QPen(QColor(c["focus"]), 2) if self.hasFocus() else Qt.PenStyle.NoPen)
        p.setBrush(bg)
        if active and self.glyph and not self.hasFocus():
            p.setPen(QPen(QColor(c["icon"]), 1))
        p.drawRoundedRect(rect, 9, 9)
        if down:
            p.setBrush(Qt.BrushStyle.NoBrush)
            for i in range(4):
                p.setPen(QPen(QColor(67, 56, 202, 65-i*8), 1.5))
                p.drawRoundedRect(rect.adjusted(i, i, -i, -i), 9-i, 9-i)
        width = self.fontMetrics().horizontalAdvance(self.text())
        if self.glyph and rect.width() >= width + 26:
            draw_icon(p, self.glyph, fg, rect.center().x() - (width+22)/2, rect.center().y()-8, 16)
            rect.adjust(22, 0, 0, 0)
        p.setPen(QColor(fg))
        p.drawText(rect, Qt.AlignmentFlag.AlignCenter, self.text())


class Switch(QCheckBox):
    def __init__(self, label):
        super().__init__(label)
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Fixed)
        self.motion = animate(self, 165, lambda _: self.update())
        self.toggled.connect(self._toggle)

    def _toggle(self, on):
        if self.isVisible():
            transition(self.motion, on)
        else:
            self.motion.stop()
            self.motion.setStartValue(float(on))
            self.motion.setEndValue(float(on))
            self.motion.setCurrentTime(self.motion.duration())

    def sizeHint(self):
        return QSize(self.fontMetrics().horizontalAdvance(self.text()) + 54, 28)

    def minimumSizeHint(self):
        return self.sizeHint()

    def hitButton(self, pt):
        return self.rect().contains(pt)

    def paintEvent(self, event):
        c = self.window().colors
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        if not self.isEnabled():
            p.setOpacity(.55)
        p.setPen(QColor(c["ink"]))
        p.drawText(self.rect(), Qt.AlignmentFlag.AlignVCenter, self.text())
        x = self.width()-38
        y = (self.height()-20)/2
        p.setPen(QPen(QColor(c["focus"]), 2) if self.hasFocus() else Qt.PenStyle.NoPen)
        v = self.motion.currentValue()
        a, b = QColor(c["track"]), QColor(PRIMARY)
        p.setBrush(QColor(*(round(x + (y-x)*v) for x, y in zip(a.getRgb(), b.getRgb()))))
        p.drawRoundedRect(QRectF(x, y, 36, 20), 10, 10)
        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(QColor("#ffffff"))
        p.drawEllipse(QRectF(x+3+16*v, y+3, 14, 14))
