# HANDOFF BÀN GIAO DỰ ÁN — CĂN 3 STUDY GROUP

> **Cam kết an toàn:** Toàn bộ quá trình tạo tài liệu handoff chỉ đọc mã nguồn để kiểm tra — **không chỉnh sửa bất kỳ file mã nguồn, cấu hình hay dữ liệu web hiện có nào**. Tệp `HANDOFF.md` này là tài liệu độc lập duy nhất được thêm ở thư mục gốc để dễ xem và tải về.

---

## 1. Thông tin chung & Môi trường
- **Tên ứng dụng:** Căn 3 Study Group (`Hội ae Căn 3`)
- **Mô tả:** Ứng dụng học từ vựng tiếng Anh offline-first với thuật toán FSRS-6, 9 dạng game ôn tập, Đấu Trường Tu Tiên 2D, Gia sư AI (Gemini proxy server-side) và đồng bộ đám mây Firebase REST.
- **Dev URL:** https://ais-dev-q4yw3x3lkrnwxi445sdkuv-498671253055.asia-southeast1.run.app
- **Shared URL:** https://ais-pre-q4yw3x3lkrnwxi445sdkuv-498671253055.asia-southeast1.run.app
- **Ngày kiểm tra & xuất:** 2026-12-20
- **Kiểm tra kiểu (`npm run lint` / `tsc --noEmit`):** **PASS (0 lỗi)**
- **Quy mô mã nguồn:** **76 file TypeScript** (75 file `.ts`/`.tsx` trong `src/` + `server.ts`), tổng ~70.206 dòng (`wc -l`: 69.944).

---

## 2. Stack công nghệ & Cấu hình
- **Frontend:** React 19, Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), TypeScript 7, `lucide-react`, `jszip`.
- **Backend:** Express 4 (`server.ts`, chạy dev bằng `tsx server.ts`), `@google/genai`, `dotenv`.
  - Model Gemini chính: `gemini-4-hydrogen`
  - Model Gemini dự phòng: `gemini-3.5-flash-lite`
- **Scripts (`package.json`):**
  - `dev`: `tsx server.ts`
  - `start`: `node server.ts` *(xem cảnh báo ở mục 6.2)*
  - `build`: `vite build`
  - `preview`: `vite preview`
  - `clean`: `rm -rf dist server.js`
  - `lint`: `tsc --noEmit`
- **Biến môi trường (`.env.example`):**
  - `GEMINI_API_KEY`: khóa Gemini API phía server cho toàn bộ `/api/ai/*`.
  - `APP_URL`: URL host dịch vụ Cloud Run.
- **Cấu hình client (`src/config.ts`):**
  - Bundle từ vựng mặc định: `public/data/lexicon_bundle.json` (có biến `REMOTE_LEXICON_BUNDLE_URL` dự phòng, hiện để trống `''`).
  - Firebase Auth & Realtime Database REST API:
    - `FIREBASE_DB_URL`: `https://can3-study-group-default-rtdb.asia-southeast1.firebasedatabase.app`
    - `FIREBASE_API_KEY`: đang đặt trực tiếp trong `src/config.ts` *(xem lưu ý bảo mật mục 6.3)*.

---

## 3. Dữ liệu kho từ & Tài nguyên (`public/`)

### 3.1. `public/data/lexicon_bundle.json`
- **Số lượng:** **2.000 mục từ** (`2.594.180 bytes`, `custom: 0`).
- **Phân bổ CEFR:** `B1: 130` · `B2: 706` · `C1: 844` · `C2: 320`.
- **Phân bổ nhóm từ:** `COLLOCATION: 1.080` · `SINGLE_WORD: 504` · `PHRASAL_VERB: 238` · `IDIOM: 178`.
- **Phân bổ 10 chuyên đề:** `CĐ 1`: 208 · `CĐ 2`: 208 · `CĐ 3`: 208 · `CĐ 4`: 208 · `CĐ 5`: 198 · `CĐ 6`: 198 · `CĐ 7`: 198 · `CĐ 8`: 198 · `CĐ 9`: 188 · `CĐ 10`: 188.
- **Phân bổ nhãn Vật lý (`physics_tag`):** `Từ: 525` · `Nhiệt: 515` · `Khí: 515` · `Hạt nhân: 445`.
- **Mức độ phủ trường bổ sung:**
  - Có `confusion_set_ids`: **662 / 2.000** mục từ.
  - Có `ipa`: **0 / 2.000** (chỉ sinh/lưu khi tạo thẻ AI tùy chỉnh hoặc import thêm).
  - Có `example_vi`: **0 / 2.000**.
  - Có `physics_example_vi`: **0 / 2.000**.

### 3.2. `public/assets/aistudio/` (8 tệp PDF tham khảo)
- `Co_Nguyet_Phuong_Nguyen_5_Dang_MoRong_Chibi__1__ab2ac6e7.pdf`
- `Co_Nguyet_Phuong_Nguyen_Chibi_Canvas2D_72d2f1a7.pdf`
- `Goi_1_Boss_TuSi_SoTrungCap_5bad91d3.pdf`
- `Goi_2_Boss_TuSi_CaoCap_ThienKiep_7502644b.pdf`
- `Goi_4_Boss_HuyenThoai_CuThu_73356fa9.pdf`
- `Goi_4_Boss_HuyenThoai_CuThu__1__73356fa9.pdf` *(trùng tên bản gốc)*
- `Goi_5_Background_DauTruong_2D_fb750b7b.pdf`
- `Goku_Chibi_Goi_2_Form_5_8_32a29bb6.pdf`

---

## 4. Kiến trúc mã nguồn chi tiết

### 4.1. Gốc dự án & Server
- `server.ts` (1.697 dòng): Express server + 9 route proxy Gemini AI có timeout, fallback model, chuẩn hóa JSON + Vite dev middleware / serve `dist/` ở production.
- `vite.config.ts`: Plugin React, Tailwind v4, copy `src/assets` sang `dist/src/assets`, tắt HMR/watch khi `DISABLE_HMR=true`.
- `index.html`: Metadata SEO/OpenGraph tiếng Việt, font `Be Vietnam Pro`, `JetBrains Mono`, `Lora`.
- `metadata.json`: Khai báo tên/mô tả và `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`.

### 4.2. Lõi ứng dụng (`src/` & `src/engine/` & `src/utils/`)
- `src/App.tsx` (1.924 dòng): Điều phối state, hydrate IndexedDB/bundle, auto-sync Firebase, Undo, Onboarding Tour, User Guide, Level Mode Modal, Cloud Account Modal, Selection AI Lookup và 7 tab điều hướng.
- `src/types.ts` (207 dòng): Toàn bộ kiểu dữ liệu TypeScript (`LexicalItem`, `UserItemState`, `ReviewLog`, `AppSettings`, `TabId`, `GameMode`, `FourGatesState`…).
- `src/data/seedLexicon.ts`: Dữ liệu mẫu khởi tạo khi chưa tải được `lexicon_bundle.json`.
- `src/engine/`:
  - `fsrs6.ts` (774 dòng): Thuật toán FSRS-6 (21 weights mặc định, `retrievability`, `nextInterval`, `initS0`/`initD0`, `nextD`, `nextS_recall`, fuzz/load balance, Exam Countdown Cap 45 ngày, 4 Gates `F1`–`F4`).
  - `queue.ts` (1.682 dòng): Hàng đợi học/ôn (rollover 04:00 AM), lọc cấp độ `FOUNDATION` (Noob B1+), `UNIVERSITY` (Pro B2+), `GOAT` (Hacker C1+ với `c1_to_c2` / `c2_direct`), Luyện Sâu 3 dạng game, Boss Leech & Mastery.
  - `grader.ts` (366 dòng): Chấm điểm chính tả/đáp án (`EXACT` / `MINOR_TYPO` / `WRONG`) và gắn nhãn lỗi.
  - `gamification.ts` (1.072 dòng): Retrieval-Weighted Anti-Grind XP, streak thích ứng + khiên bảo vệ, nhiệm vụ ngày, cột mốc và phân tích True Retention.
  - `cloudSync.ts` (969 dòng): Đăng ký/đăng nhập username (`<username>@can3.app`), auto-refresh token, merge theo từng mục từ (`mergeUserItemStatePair`, `mergeReviewLogsUnique`, bảo toàn `customMnemonic`, giới hạn 3.000 log), phát hiện/gợi ý xử lý xung đột local vs cloud.
  - `aiTutor.ts` (1.272 dòng): Client gọi `/api/ai/*`, LRU cache `localStorage`, lịch sử Micro-Reading và CustomEvents toàn cục.
  - `xianxiaBosses.ts` (373 dòng): Cấu hình 11 boss Tu Tiên (`outer_disciple`, `steward`, `core_disciple`, `elder`, `demon_lord`, `heavenly_tribulation`, `giant_ape`, `nine_tailed_fox`, `azure_dragon`, `sun_wukong`, `atomic_kaiju`), combo skill và lưu kỷ lục.
  - `bossSkillAudio.ts` (1.223 dòng) & `duelAudio.ts` (1.695 dòng): Tổng hợp âm thanh chiến đấu & chiêu thức.
- `src/utils/`:
  - `storage.ts` (1.929 dòng): Wrapper `IndexedDB` (`can3_study_group_vocab_db` v1) gồm `LexiconStore`, `UserItemStateStore`, `ReviewLogStore`; fallback `localStorage` → memory; Undo, fast-track "Đã biết", import merge/replace, export bundle, backup/restore JSON, seed/clear demo.
  - `bundle.ts` (179 dòng): Tải, khử trùng theo lowercase `term` và gọi `autoEnrich`.
  - `importer.ts` (1.447 dòng): Parse dữ liệu import, chuẩn hóa 10 chủ đề chuẩn theo STT và `autoEnrich`.
  - `sound.ts` (323 dòng): Âm thanh UI và phát âm TTS (`en-GB` / `en-US`).

### 4.3. Giao diện (`src/components/`)

#### 7 tab đang hoạt động trong `src/App.tsx`
| Tab ID | Nhãn | Component chính | Chức năng |
|---|---|---|---|
| `today` | Hôm nay | `TodayView.tsx` (771 dòng) | Tổng quan, streak, XP, nhiệm vụ ngày, cột mốc, hàng đợi |
| `learn` | Học mới | `LearnNewView.tsx` (2.100 dòng) | Nạp từ theo chủ đề, chọn level Noob/Pro/Hacker, fast-track "Đã biết" |
| `arena` | Ôn tập | `ReviewArenaView.tsx` (2.980 dòng) | 3 sub-tab (`new_drill`, `daily_review`, `fluency_loop`) + 9 game `G1`–`G9` |
| `practice` | Games | `SpeedDuelArena.tsx` (4.170 dòng) + `DuelCanvas2D.tsx` (5.749 dòng) | Đấu Trường Tu Tiên 2D: 2 hero (`goku`, `sword_cultivator`), 11 boss |
| `lexicon` | Kho từ | `LexiconView.tsx` (1.308 dòng) | Tra cứu, lọc, sổ tay, `ItemDetailModal.tsx`, `ImportModal.tsx` |
| `analytics` | Phân tích | `AnalyticsView.tsx` (932 dòng) | Thống kê ghi nhớ, heatmap & `FsrsVerificationPanel.tsx` |
| `settings` | Cài đặt | `SettingsView.tsx` (1.157 dòng) | Cài đặt FSRS, giọng đọc, ngày thi, Easy Days, demo, backup, cloud sync |

#### 9 game ôn tập (`src/components/games/`)
- `Game1Reflex.tsx` — G1 · Phản xạ Chữ–Nghĩa
- `Game2AudioSpy.tsx` — G2 · Nghe & Bắt âm
- `Game3ChunkMatch.tsx` — G3 · Ghép cặp tốc độ
- `Game4WordleRecall.tsx` — G4 · Gõ từ & Truy hồi
- `Game5DualCloze.tsx` — G5 · Điền khuyết Ngữ cảnh kép
- `Game6TrapBuster.tsx` — G6 · Phát hiện Bẫy đề thi
- `Game7SynonymShowdown.tsx` — G7 · Đối chiếu Cận đồng nghĩa
- `Game8SentenceArchitect.tsx` — G8 · Sắp xếp Câu
- `Game9ParaphraseForge.tsx` — G9 · Chuyển giao & Paraphrase
- Hỗ trợ chung: `AudioControls.tsx`, `BossLeechPanel.tsx`, `CanvasConfetti.tsx`, `ImmediateExplanationBox.tsx`, `ReviewCardShell.tsx`, `TermHighlight.tsx`.

#### Renderer Đấu Trường Tu Tiên
- `arenaBackgroundRenderer.ts` (1.008 dòng)
- `fangYuanCanvasRenderer.ts` (1.270 dòng) & `fangYuanExtraFormsRenderer.ts` (1.826 dòng)
- `gokuCanvasRenderer.ts` (1.781 dòng) & `gokuExtraFormsRenderer.ts` (1.155 dòng)
- `src/components/bosses/`: `cultivatorHighBossRenderer.ts` (2.251 dòng), `cultivatorLowBossRenderer.ts` (1.983 dòng), `legendaryBossRenderer.ts` (1.317 dòng), `mythicBeastBossRenderer.ts` (1.526 dòng).

#### AI & Modal toàn cục
- `SelectionAiLookup.tsx` (991 dòng): Bôi đen tra từ AI nhanh, hỏi đáp nối tiếp, lưu thẻ FSRS tùy chỉnh (`CUSTOM_*`), nút "Luyện đặt câu".
- `AiCompareBox.tsx` (222 dòng): So sánh cặp từ dễ nhầm lẫn.
- `AiMnemonicWidget.tsx` (629 dòng): Tạo và ghim mẹo nhớ AI.
- `CloudAccountModal.tsx`, `LevelModeModal.tsx`, `LevelModeSwitcher.tsx`, `OnboardingTour.tsx`, `UserGuideModal.tsx`, `Sidebar.tsx`, `MobileNav.tsx`, `CozyFilterSheet.tsx`.

---

## 5. API Endpoints (`server.ts`)
| Method | Route | Chức năng |
|---|---|---|
| `GET` | `/api/ai/status` | Kiểm tra `GEMINI_API_KEY` đã cấu hình và trả tên model |
| `POST` | `/api/ai/lookup` | Tra cứu từ/cụm theo 4 mode: `quick` (JSON), `detail`, `family`, `exam` |
| `POST` | `/api/ai/chat` | Hỏi đáp nối tiếp (tối đa 6 lượt history gần nhất) |
| `POST` | `/api/ai/test` | Health check kết nối Gemini API |
| `POST` | `/api/ai/generate-card` | Tạo 1 thẻ `LexicalItem` tùy chỉnh (`CUSTOM_*`) cho FSRS |
| `POST` | `/api/ai/compare` | So sánh cặp từ dễ nhầm (`wrongTerm` vs `correctTerm`) |
| `POST` | `/api/ai/mnemonic` | Sinh mẹo nhớ ngắn (hỗ trợ cứu từ lì/Leech) |
| `POST` | `/api/ai/micro-reading` | Sinh đoạn đọc hiểu 120–160 từ + 3 câu MCQ bẫy THPT |
| `POST` | `/api/ai/sentence-upgrade` | Chấm điểm câu + bản nâng cấp Pro (B2) & Hacker (C1–C2) |
| `ALL` | `/api/*` | Trả JSON `404 NOT_FOUND` cho route không tồn tại |

---

## 6. Lưu trữ cục bộ (Offline Storage Keys)
- **IndexedDB:** `can3_study_group_vocab_db` (v1) — stores: `LexiconStore`, `UserItemStateStore`, `ReviewLogStore`.
- **localStorage (`can3_*`):**
  - Fallback & cài đặt: `can3_vocab_v1_lexicon`, `can3_vocab_v1_user_state`, `can3_vocab_v1_review_log`, `can3_vocab_v1_settings`, `can3_vocab_v1_demo_backup`.
  - Cloud sync: `can3_vocab_v1_cloud_session`, `can3_vocab_v1_cloud_last_synced_at`, `can3_vocab_v1_local_updated_at`, `can3_vocab_v1_local_settings_updated_at`.
  - AI cache & lịch sử: `can3_ai_tutor_cache_v1` (max 200), `can3_ai_compare_cache_v1` (max 150), `can3_ai_mnemonic_cache_v1` (max 150), `can3_ai_sentence_cache_v1` (max 120), `can3_micro_reading_history_v1` (max 5 bài).
  - Đấu Trường Tu Tiên: `can3_duel_hero`, `can3_endless_duel_save`, `can3_xianxia_boss_records`.
  - Học mới: `can3_learn_selected_topic_v1`, `can3_learn_stage1_congrats_v1`.

---

## 7. Rủi ro, điểm tồn đọng & việc ưu tiên khi tiếp quản
1. **AI Lab (`MicroReadingLab` / `SentenceUpgradeLab`) hiện chưa được gắn vào `App.tsx`:**
   - Tab `practice` đang render trực tiếp `SpeedDuelArena`, khiến `PracticeLabView.tsx`, `MicroReadingLab.tsx`, `SentenceUpgradeLab.tsx` và `PlaceholderView.tsx` hiện không được mount ở bất kỳ tab nào.
   - **Hệ quả:** Nút **"Luyện đặt câu"** trong `SelectionAiLookup.tsx` (dòng 726) vẫn gọi `dispatchSentenceUpgrade(...)` (`can3:open-sentence-upgrade`), nhưng trong `src/` hiện không có listener nào xử lý `OPEN_SENTENCE_UPGRADE_EVENT_NAME` hoặc `OPEN_MICRO_READING_EVENT_NAME`. Bấm nút sẽ chỉ đóng modal tra cứu mà chưa mở phòng luyện câu.
   - **Đề xuất:** Gắn lại `MicroReadingLab` / `SentenceUpgradeLab` làm sub-tab trong `practice` (hoặc tab riêng), hoặc ẩn/chuyển hướng nút đó.
2. **Script production `package.json`:**
   - `"start": "node server.ts"` cần kiểm tra runtime Node.js trên môi trường deploy có hỗ trợ chạy trực tiếp TypeScript không, nếu không cần bước biên dịch `server.ts` ra `.js` trước khi chạy.
3. **Bảo mật Firebase Realtime Database:**
   - `FIREBASE_API_KEY` và `FIREBASE_DB_URL` đang nằm trực tiếp trong `src/config.ts`. Cần đảm bảo Realtime Database Rules chỉ cho phép user đọc/ghi đúng nhánh `/users/$uid/progress`.
4. **Dữ liệu bundle & file tham khảo:**
   - `lexicon_bundle.json` hiện có `0/2.000` mục có `ipa`, `example_vi`, `physics_example_vi` (chỉ có ở thẻ AI tùy chỉnh hoặc dữ liệu import bổ sung).
   - Thư mục `public/assets/aistudio/` có 1 tệp PDF bị nhân bản: `Goi_4_Boss_HuyenThoai_CuThu_73356fa9.pdf` và `Goi_4_Boss_HuyenThoai_CuThu__1__73356fa9.pdf`.
5. **File lớn cần cẩn trọng khi chỉnh sửa:**
   - `DuelCanvas2D.tsx` (5.749 dòng), `SpeedDuelArena.tsx` (4.170 dòng), `ReviewArenaView.tsx` (2.980 dòng), `cultivatorHighBossRenderer.ts` (2.251 dòng), `LearnNewView.tsx` (2.100 dòng), `cultivatorLowBossRenderer.ts` (1.983 dòng), `storage.ts` (1.929 dòng), `App.tsx` (1.924 dòng), `server.ts` (1.697 dòng).
6. **Chưa có kiểm thử tự động:**
   - Hiện chỉ có `npm run lint` (`tsc --noEmit`), chưa có unit/integration test cho FSRS-6, `queue.ts`, `grader.ts` và merge `cloudSync.ts`.

---

## 8. Checklist kiểm thử gợi ý cho người nhận bàn giao
- [ ] Khởi chạy app lần đầu → xác nhận tự tải đủ 2.000 từ từ `public/data/lexicon_bundle.json` vào IndexedDB.
- [ ] Kiểm tra 3 chế độ cấp độ (`Noob B1+`, `Pro B2+`, `Hacker C1+`) và biến thể `c1_to_c2` / `c2_direct`.
- [ ] Học từ mới ở Tab `learn` → kiểm tra chuyển sang `new_drill` và hoàn thành 3/3 dạng game ở Tab `arena`.
- [ ] Kiểm tra 9 game `G1`–`G9`, nút Undo, Boss Leech và âm thanh TTS (`en-GB` / `en-US`).
- [ ] Kiểm tra Đấu Trường Tu Tiên (`practice`) với cả 2 hero (`goku` / `sword_cultivator`), Endless save và lưu kỷ lục boss.
- [ ] Bôi đen tra từ AI (`SelectionAiLookup`) với đủ 4 mode (`quick`, `detail`, `family`, `exam`), chat nối tiếp và lưu thẻ `CUSTOM_*`.
- [ ] Kiểm tra đăng nhập/đồng bộ/xử lý xung đột local vs cloud qua Firebase REST (cả online & offline).
- [ ] Xử lý gắn lại hoặc gỡ nút "Luyện đặt câu" dẫn tới `SentenceUpgradeLab` (mục 7.1).
