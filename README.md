<p align="center">
  <img src="src/renderer/src/assets/hubflow-icon-card.png" width="128" alt="HubFlow Logo" />
</p>

<h1 align="center">HubFlow</h1>

<p align="center">
  <b>Developer Workflow Platform</b> — Deploy bài tập lên GitHub chỉ trong vài giây
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Electron-39-blue?logo=electron" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript" />
  <img src="https://img.shields.io/badge/TailwindCSS-4-06B6D4?logo=tailwindcss" />
</p>

---

## ✨ Tính năng

- 🔐 **Xác thực GitHub an toàn** — Token được mã hóa và lưu trữ cục bộ qua `electron-store`
- 📁 **Kéo thả thư mục** — Hỗ trợ kéo thả nhiều folder cùng lúc để deploy
- 🏢 **Hỗ trợ Organization** — Deploy lên tài khoản cá nhân hoặc Organization
- 📋 **Xem danh sách Repo** — Duyệt repo hiện có (có phân trang) để tránh trùng tên
- 🚀 **Deploy tự động** — Tự tạo repo, init git, commit và push chỉ với 1 click
- 🎨 **Giao diện Twilight Indigo** — Thiết kế tối hiện đại, dễ nhìn

---

## 📸 Giao diện

| Đăng nhập | Trang chính |
|:-:|:-:|
| Nhập GitHub Token để kết nối | Kéo thả folder để deploy |

---

## 🛠️ Yêu cầu hệ thống

| Công cụ | Phiên bản |
|---------|-----------|
| **Node.js** | >= 18.x |
| **npm** | >= 9.x |
| **Git** | >= 2.x (cài sẵn trên máy) |
| **GitHub Token** | Personal Access Token với quyền `repo` |

---

## 🚀 Bắt đầu nhanh

### 1. Clone dự án

```bash
git clone https://github.com/your-username/HubFlow.git
cd HubFlow
```

### 2. Cài đặt dependencies

```bash
npm install
```

### 3. Chạy Development

```bash
npm run dev
```

Ứng dụng sẽ mở cửa sổ Electron với hot-reload.

---

## 📦 Build ứng dụng

### Chuẩn bị trước khi build

Icon ứng dụng được đặt tại thư mục `build/`:

```
build/
├── icon.png          # Icon gốc (1024x1024) — dùng cho tất cả platform
├── icon.icns         # Icon macOS (tự động tạo từ icon.png)
├── icon.ico          # Icon Windows (electron-builder tự convert từ icon.png)
└── entitlements.mac.plist
```

> **Lưu ý:** `electron-builder` sẽ tự động tìm file icon trong thư mục `build/` theo tên `icon.png`, `icon.icns`, `icon.ico`.

---

### 🍎 Build cho macOS

```bash
npm run build:mac
```

**Output:** File `.dmg` trong thư mục `dist/`

**Lưu ý quan trọng cho macOS:**
- Nếu build trên macOS cho macOS → sẽ tạo file `.dmg` có thể cài đặt trực tiếp
- File output: `dist/hubflow-1.0.0.dmg`
- Nếu muốn ký (code sign) để phân phối, cần Apple Developer Certificate

---

### 🪟 Build cho Windows

```bash
npm run build:win
```

**Output:** File `.exe` installer trong thư mục `dist/`

**Lưu ý quan trọng cho Windows:**
- Có thể build trên macOS cho Windows (cross-compile), nhưng cần cài **Wine**:
  ```bash
  brew install --cask wine-stable
  ```
- Hoặc build trực tiếp trên máy Windows
- File output: `dist/hubflow-1.0.0-setup.exe`
- Icon `.ico` sẽ được tự động convert từ `build/icon.png` nếu chưa có file `.ico`

---

### 🐧 Build cho Linux

```bash
npm run build:linux
```

**Output:** File `.AppImage`, `.snap`, `.deb` trong thư mục `dist/`

---

## [Tải project ở link đây !](https://drive.google.com/drive/u/0/folders/1Q1Bt9IMAfsF4D33lwbGzhFP87dQgiFCh)

## 📖 Hướng dẫn sử dụng

### Bước 1: Tạo GitHub Token

1. Truy cập [GitHub Settings → Developer Settings → Personal Access Tokens](https://github.com/settings/tokens)
2. Chọn **"Generate new token (classic)"**
3. Đặt tên token (ví dụ: `HubFlow`)
4. Chọn quyền **`repo`** (tích toàn bộ ô)
5. Chọn quyền **`admin`** (tích toàn bộ ô)
6. Chọn quyền **`user`** (tích `read:user`)
7. Nhấn **Generate token** và copy token

### Bước 2: Kết nối với GitHub

1. Mở HubFlow
2. Dán token vào ô **"GitHub Personal Access Token"**
3. Nhấn **"Kết nối"**
4. Khi hiển thị avatar và tên → kết nối thành công ✅

### Bước 3: Thiết lập nộp bài

- **Tài khoản cá nhân**: Repo sẽ được tạo dưới tài khoản GitHub cá nhân
- **Organization**: Nhập tên Organization chính xác → hệ thống tự động validate

> 💡 Nhấn **"Xem repo cá nhân"** hoặc **"Xem repo trong {org}"** để kiểm tra repo đã tồn tại, tránh trùng tên.

### Bước 4: Deploy

1. **Kéo thả** thư mục vào vùng DropZone (hoặc nhấn để chọn)
2. Hỗ trợ nhiều folder cùng lúc
3. Tùy chỉnh **nội dung Commit** (mặc định: `"init"`)
4. Nhấn **"Deploy tất cả"** 🚀

### Bước 5: Kiểm tra kết quả

- Mỗi folder sẽ hiển thị trạng thái: ⏳ Pending → 🔄 Deploying → ✅ Success / ❌ Error
- Nhấn icon 📋 để copy link repo đã tạo
- Nhấn icon 🔗 để mở repo trên trình duyệt

---

## 🗂️ Cấu trúc dự án

```
HubFlow/
├── build/                    # Icon & resources cho build
├── src/
│   ├── main/                 # Electron main process
│   │   └── index.ts          # Cửa sổ, IPC handlers, token encryption
│   ├── preload/              # Preload scripts (IPC bridge)
│   └── renderer/             # React frontend
│       └── src/
│           ├── App.tsx       # Component chính
│           ├── assets/       # Logo, CSS
│           ├── providers/    # GitHub & Git services
│           ├── shared/       # Utility functions
│           └── types/        # TypeScript interfaces
├── electron-builder.yml      # Build configuration
├── electron.vite.config.ts   # Vite config cho Electron
└── package.json
```

---

## 🔧 Scripts

| Script | Mô tả |
|--------|-------|
| `npm run dev` | Chạy development với hot-reload |
| `npm run build` | Build source code (typecheck + vite build) |
| `npm run build:mac` | Build app cho macOS (.dmg) |
| `npm run build:win` | Build app cho Windows (.exe) |
| `npm run build:linux` | Build app cho Linux (.AppImage, .deb) |
| `npm run lint` | Kiểm tra ESLint |
| `npm run format` | Format code với Prettier |
| `npm run typecheck` | Kiểm tra TypeScript types |

---

## 🛡️ Bảo mật

- Token được **mã hóa** bằng `safeStorage` của Electron trước khi lưu
- Token **không bao giờ** được lưu dạng plaintext
- Dữ liệu lưu trữ cục bộ qua `electron-store`, không gửi lên server nào

---

## 📝 Tech Stack

- **Electron** 39 — Desktop app framework
- **React** 19 — UI library
- **TypeScript** 5.9 — Type safety
- **Tailwind CSS** 4 — Styling
- **Vite** 7 — Bundler (via electron-vite)
- **Octokit** — GitHub REST API client
- **Sonner** — Toast notifications
- **Lucide React** — Icon library

---

## 📄 License

MIT © DinhLuIT
