# Test Report · 测试报告

Date: 2026-12-30. Headless Node with stubbed DOM/canvas (no real browser
in the build environment — see limitations). The previous realistic-3D
build was abandoned after the owner reported it barely opened on their
phone; this flat 2D build has zero dependencies.

## Automated tests (all passing)

`node tools/smoke-test.mjs` — 27 assertions:
- Tutorial: auto-start 1/6; moving, gem collection, level-up choice
  (3 cards offered), dash, wave clear and elite kill each complete only
  on performance; completion screen + persistence; pause/resume; skip.
- Run mode starts and spawns enemies.
- Settings: language switch immediate; volumes/toggles; quality;
  sensitivity; difficulty; key rebinding captures and the rebound key
  actually moves the player; fullscreen disabled when unsupported;
  auto-save off stops persistence; restore defaults keeps records;
  clear save wipes.
- i18n: 9 languages, identical 85-key sets incl. tutorial/settings/upgrades.

Single-file build: self-contained HTML (~120 KB), no external requests.

## Known limitations

- No real-browser visual verification was possible here; canvas drawing
  executes headlessly without errors, but exact visuals on real devices
  are unverified. Performance load is light (2D canvas, capped DPR).
- Fullscreen/vibration depend on device support and degrade gracefully.
- Not published anywhere, per owner instruction: delivery first,
  GitHub only after explicit approval.

## 本次优化 · 2026-12-30

- `smoke-test.mjs` 新增 3 项（暂停后 Boss 胜利、整局跑完、掉落物上限），共 31 项通过。
- 单文件构建成功。仍未在真实浏览器/手机上验证画面、手感和声音。
- 删除了无法运行的旧脚本 `tools/autopilot-test.mjs`（属于之前版本的游戏）。
