# 素材來源與授權狀態

| 素材 | 來源 | 授權 |
|---|---|---|
| `assets/branding/icon-1024.png` | 本專案自有商標（原存於舊 Flutter 版 APK 的 `assets/icon/app-icon.png`） | 同本專案 MIT |
| `src/assets/fonts/NotoTC-{Regular,Bold}.otf` | Noto Sans CJK TC 子集（267 字符，由 `scripts/font_build.py` 生成） | SIL Open Font License 1.1 |
| `src/assets/fonts/NotoSym-{Regular,Bold}.ttf` | DejaVu Sans 子集（只有 `✕` `✦`） | Bitstream Vera / Arev licence |
| `src/assets/sfx/*.m4a` | **待確認**：取自作者早前的 TSP（TrimUI Smart Pro）版 `Ports/24Points/game/sfx/`，原本是 `.wav`，此處轉為 AAC 48 kbps 單聲道 | 未確認 |

## 音效的處理建議

五個檔案（`select_change` / `select_confirm` / `get_item` / `mission_clear` / `mission_fail`）
是從早前的 pygame 移植版沿用，該版把音效描述為「Bomberman-fan-game 複製模式」，來源沒有隨附授權說明。

若要公開發佈，建議二選一：

1. **換成自製合成音**：用 `ffmpeg` 產生五個短音（正弦／方波 + 包絡），完全自有，約 2 分鐘工作。
2. **保留**：若你能確認原素材來自可再發佈的免費素材包，把授權寫在上面表格即可。

遊戲程式碼本身不依賴這五個檔案的內容，換檔不會影響任何行為或計分。
