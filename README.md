# Starfall Survivor · 星尘幸存者

A flat 2D arena-survival game in the browser, in the spirit of the
survivor-like mini-games popular on GitHub and itch.io. Kite the horde
while your weapon auto-fires, gather XP gems, pick 1-of-3 upgrades,
dash out of surrounds, beat elites and the Starfall Colossus, and
survive five minutes till dawn.

🎮 **在线试玩 Play online:** https://qubao-games.github.io/starfall-survivor/

手机、电脑打开即玩，无需安装。虚拟摇杆走位、武器自动攻击、升级三选一、
冲刺突围，撑过 5 分钟或击败星尘巨像。9 种语言、完整新手教程、设置中心。

## Guided tutorial (first launch)

Six hands-on steps in the real arena: move, gather XP gems, level up and
pick an upgrade, dash, clear a wave, beat an elite. Spotlight highlight +
prompt card + progress (1/6…6/6); each step only advances when performed.
Pause, skip and replay (menu / pause / settings); completion saved locally.

## How to play

- **Move** WASD / arrows, touch buttons, or drag virtual joystick.
- Weapon auto-fires at the nearest enemy. Kills drop XP gems (magnetised).
- Level up: choose 1 of 3 upgrades (damage, fire rate, multishot, speed,
  magnet, vitality, orbit blades, nova).
- **Dash** Space / ⚡ with brief invincibility.
- On level-up, keys 1 / 2 / 3 pick a card.
- Elites every minute; boss at 4:00; survive 5:00 or kill the boss to win.
- Best time and kills remembered.

## Settings centre

Tabbed (Audio / Display / Controls / Gameplay / Data) from menu, pause or
in-game gear; opening pauses. Master/music/effects volume + switches,
quality, fullscreen, language, sensitivity, control scheme, touch swap,
rebindable keys, animations, vibration, hints, difficulty (spawn rate /
enemy HP), tutorial replay, auto-save, restore defaults, double-confirmed
save erase. Persisted locally, in nine languages.

## Languages

简体中文 / 繁體中文 / English / 日本語 / 한국어 / Français / Deutsch /
Español / Русский — auto-detected, switchable, tutorial included.

## Run locally

```sh
python3 -m http.server 8000   # open http://localhost:8000
node tools/build-single.mjs   # dist/starfall-survivor.html (single file)
node tools/smoke-test.mjs     # headless tutorial + settings tests
```

## Design references

See [REFERENCES.md](REFERENCES.md). No assets or code from referenced games.

## License

MIT — see [LICENSE](LICENSE). No third-party libraries or assets;
character/logo art is AI-generated for this project (assets/sprites), audio is generated procedurally.

## 支持作者 Support

觉得好玩的话，欢迎为爱发电支持一下（1–5 元自选），你的支持是我继续做小游戏和开源插件的动力。

- ❤️ 爱发电（点进去直接捐款）：https://afdian.com/a/qu_bao/plan
- 💬 微信赞赏码：

<img src="assets/support/wechat-reward.png" alt="微信赞赏码" width="240">

## 💬 小游戏交流群 Community

反馈、许愿新游戏、晒成绩，欢迎进群聊：

- Telegram 小游戏群：https://t.me/qubao_games
