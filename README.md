# 24 點 全牌挑戰 — 多平台版

一套 TypeScript 原始碼，四個可出貨的形態：

| 目標 | 產物 | 怎麼開 |
|---|---|---|
| 網頁直接玩 | `dist/` | 任何靜態伺服器（GitHub Pages／itch.io／Gitea Pages） |
| 離線單檔 | `dist-single/index.html`（約 270KB） | **雙擊即玩**，桌面與手機都行 |
| 離線手機 App | `android/app/build/outputs/apk/debug/app-debug.apk` | 側載安裝（另可加到主畫面當 PWA） |
| 離線桌面 | `out/24points-linux-x64/`（tar.gz 102MB）<br>`out/24points-win32-x64/24points.exe`（zip 110MB） | 解壓即用，不需安裝、不需網路 |

規則與操作以 **TSP 版（TrimUI Smart Pro）** 為準，全文在 [`RULES.md`](./RULES.md)。這一版不再有「哪個版本才是對」的問題：其他版本的行為若與 `RULES.md` 不同，就是那個版本要改。

## 快速開始

```bash
npm install --include=dev      # 注意：本機 npm 設了 omit=dev，要明寫
npm run icons                  # 生成 PNG／ICO／Android 圖示
npm run dev                    # http://localhost:5173 熱更新

npm run build                  # → dist/（web / PWA / Android / 桌面共用）
npm run build:single           # → dist-single/index.html（離線單檔）
npm run build:all

npm test                       # 邏輯測試
npm run test:parity            # 與 TSP Python 原版對照（1820 手牌全表）
npm run shot                   # 瀏覽器冒煙測試 + 截圖（evidence/）
npm run shot:single            # 同一套檢查跑 file:// 單檔版

npm run font:check             # 每個會畫出的字元都在內嵌字型裡
npm run gate:geometry          # 幾何／mm／觸控目標門檻
npm run gate:fit               # 中英 × 精細/觸控 × 4 解析度的逐字貼合
npm run gate:behaviour         # 死輸入／靜音可見／裝置提示／結算防誤觸

npm run verify                 # 以上全部（CI 跑同一串）
```

桌面與手機殼：

```bash
npm run desktop:linux          # out/24points-linux-x64/ + .tar.gz
npm run desktop:win            # out/24points-win32-x64/ + .zip（不需 wine）
npm run android:add            # 一次性：scaffold android/
npm run android:sync           # 把最新 dist/ 複製進 APK 專案
npm run android:apk            # 需要 JDK 17 + Android SDK
```

沒有 JDK／SDK／rust 的機器上：`android:apk` 交給 CI；桌面版用 `@electron/packager`，它只下載目標平台的 Electron runtime，Linux 上可以直接做出 Windows 版 exe。

## 目錄

```
src/core/        純邏輯，零 DOM：cards / builder / parser / solver / game / i18n / rng
src/platform/    storage（localStorage+fallback）/ audio（WebAudio 解鎖）/ input（鍵盤+手掣+pointer）
src/view/        layout（橫向 1280×720、直向 720×1280）/ draw（Canvas 2D）/ screens（狀態機）
src/assets/      TSP 的字型與音效（音效已轉 AAC 48k 單聲道）
shells/electron/ 桌面板唯一的檔（main.cjs），零遊戲邏輯
android/         Capacitor 專案（webDir=dist）
scripts/         parity（Python 對照）/ shot（Playwright）/ desktop / android / icons
tests/           邏輯測試（node --test，直接跑 .ts）
```

## 設計約定（四平台共用的硬規則）

1. **只有一份 `dist/`。** 桌面殼、APK、PWA 都是它的容器；任何平台分叉都視為 bug。
2. **執行期零網路。** 字型、音效全部內嵌或隨包；桌面殼用 `onBeforeRequest` 取消所有 http(s)。
3. **存檔一層抽象。** localStorage + schema 版本 + 壞值退回預設；不可用時在標題頁明示「不保存」。
4. **輸入抽象成動作。** 鍵盤、手掣、觸控都只產生 `confirm/back/remove/pause/mute/submit/undo/clear/上下左右`，遊戲邏輯永不認識裝置。
5. **固定參考版面 + 等比居中。** 不靠自適應排版，避免桌面→手機版面崩壞。
6. **音訊在手勢後解鎖**，失敗即靜音，永不影響遊戲。
7. **`?seed=N` 決定牌序**，讓 bug、截圖、對照可重現。

## 驗證狀態

| 項目 | 結果 |
|---|---|
| 邏輯測試（11 項） | 全過 |
| 版面／字級回歸（中英 × 觸控精細 × 4 解析度，272 個標籤） | 0 溢出；報告見 `03-deliverables/docs/24points/ui-controls-review-1.0.md` |
| 字型覆蓋 | 269/269 字元都在內嵌字型（NotoTC 子集 + NotoSym 符號） |
| 與 TSP 原版對照 | 1820/1820 手牌一致、19/19 求值例子一致 |
| 網頁 `dist/` 冒煙（19 檢查） | 全過，`evidence/01…11` |
| 單檔 `file://` 冒煙 | 同一套檢查全過（不含 service worker 那 3 項） |
| PWA 離線 | 裝好 SW 後**斷網重載仍可玩**，`evidence/11-offline-pwa.png` |
| Linux 桌面版實際啟動 | 已用 xvfb 跑起，`evidence/10-desktop-linux.png` |
| Windows exe | 已打包（含 .ico），**未在 Windows 機器上啟動過** |
| Android APK | 已編譯並上傳 release（正名版 + 並存版，各 1.98 MB，`assembleRelease` 簽章）；manifest／簽章／內嵌 web assets／自適應圖示已驗，**兩個 APK 均已在實機側載安裝成功（2026-12-07，使用者確認）**；遊戲畫面未由我驗證 |

誠實標註：Windows 與 Android 兩個產物是「打包得出來」而不是「在這台機器上跑過」。第一次在真機／真 Windows 上開，請當作首測。

## Android 建置實測（本機可重現）

```bash
# 一次性
apt-get install -y openjdk-21-jdk-headless
curl -sSL -o cmdtools.zip https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip
python3 -c "import zipfile;zipfile.ZipFile('cmdtools.zip').extractall('/opt/android-sdk/cmdline-tools')"
chmod -R +x /opt/android-sdk/cmdline-tools/latest/bin
yes | sdkmanager --licenses
sdkmanager 'platform-tools' 'platforms;android-37.0' 'build-tools;37.0.0'

# 每次
export ANDROID_HOME=/opt/android-sdk JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
printf 'sdk.dir=/opt/android-sdk\n' > android/local.properties
npm run build && npx cap sync android
cd android && ./gradlew --no-daemon assembleDebug   # 48 s
# -> android/app/build/outputs/apk/debug/app-debug.apk
```

兩個坑：平台套件名是 `platforms;android-37.0`（不是 `android-37`）；`local.properties` 不入庫（已在 `.gitignore`）。

## 品牌圖示

全部圖示（PWA 192/512、apple-touch、Electron PNG/ICO、Android 五個密度 + 自適應前景）都由同一個檔生成：

```
assets/branding/icon-1024.png     # 沿用的霓虹像素風「24 + 四張牌」商標
npm run icons                     # 重新生成所有尺寸
```

那張原圖原本藏在舊 Flutter APK 的 `assets/flutter_assets/assets/icon/app-icon.png`（1024×1024），現已入庫成為唯一來源；TSP 掌機版的 300×300 圖示另存 `assets/branding/icon-tsp-port-300.png` 作參考。

Android 自適應圖示：前景取圖示的 76% 置中（留邊避免圓形遮罩切到紅框），背景色 `#052651`（由原圖取樣）。

## 簽章與安裝

Android APK 用固定的 release keystore 簽章（RSA 4096，效期至 2054）。keystore 本身**不入庫**，
放在 repo 之外，由 `android/keystore.properties` 指向（該檔亦已 gitignore）：

```properties
storeFile=/absolute/path/to/24points-release.jks
storePassword=...
keyAlias=24points
keyPassword=...
```

```bash
export ANDROID_HOME=/path/to/android-sdk JAVA_HOME=/path/to/jdk
npm run build && npx cap sync android
cd android

# 正名版本（套件 com.kurolam.points24；舊版若換過簽章需先卸載）
./gradlew --no-daemon assembleRelease

# 並存版本（套件 com.kurolam.points24.web；與其他同類套件共存、不會撞）
./gradlew --no-daemon assembleRelease -PappId=com.kurolam.points24.web -Pvc=1
```

兩個 id 由同一份源碼出，差別只在 `appId` / `vc` 這兩個 gradle property（見 `android/app/build.gradle`）。

**為甚麼需要兩個**：舊版佔用了 `com.kurolam.points24` 但簽章不同時，Android 會拒絕跨簽章覆蓋
（`INSTALL_FAILED_UPDATE_INCOMPATIBLE`＝「套件與現有的套件發生衝突」）。要嘛卸載舊版，要嘛換套件名並存。

## 圖示的坑（已修）

`ic_launcher_foreground.png` 最初是全黑的方塊：`scripts/icons.mjs` 在合成自適應圖示時，把
`[0:v]`（透明畫布）當成原圖來縮放，原圖其實是 `[1:v]`。結果 Android 8+ 的桌面圖示全黑。
現在已用 `[1:v]`，並在 APK 內驗證前景層含 logo（顏色分佈：navy / 白卡 / 紅框）。

## 素材來源## 素材來源

- 圖示：`assets/branding/icon-1024.png`（沿用中的商標，由舊 Flutter APK 取回）
- 字型：`src/assets/fonts/` 四個檔 —— `NotoTC-{Regular,Bold}.otf`（Noto Sans CJK TC 子集，含全角標點）與 `NotoSym-{Regular,Bold}.ttf`（DejaVu 子集，只有 ♠♥♦♣ ✓ ✕ ✦）；由 `npm run font:build` 從「原始碼會畫出的字元」重新生成
- 音效：`select_change / select_confirm / get_item / mission_fail / mission_clear`（TSP 版 WAV，已轉 AAC）— 授權狀態見 [`docs/ASSET-PROVENANCE.md`](docs/ASSET-PROVENANCE.md)
- 色票：TSP `constants.py` 的 Flutter 主題（深藍 #1a1a2e／金 #ffd54f／綠 #43a047…）

## 與舊版（GB／PICO-8／Batocera／Flutter）的關係

舊版各自有細節差異。此版只認 `RULES.md`；GB 版因硬體限制採不同輸入（實體按鍵、單色），屬「介面受限的移植」而不是規則分叉。日後要改規則，改 `RULES.md` + `src/core/*` + 重跑 `test:parity`，四個產物一起重建。

## 授權

程式碼與商標：MIT（見 [LICENSE](LICENSE)）。內附字型與音效的授權狀態見 [docs/ASSET-PROVENANCE.md](docs/ASSET-PROVENANCE.md)。
