# Global TrustDrive 7.0
### AI document-summary demo · Powered by VaultSage

> Built for the **NURIE.AI Visionary AI 2026 Competition** `#vaultsage`

> **示範資料，未查驗文件。** This is a hackathon demo. It does **not** verify documents, and nothing it outputs is a certificate, an approval or a compliance decision.

---

## The Problem

People applying for overseas study, work visas or licences have to collect many documents and often do not know what is missing.

## What the demo does

- Uploads files to VaultSage and shows an AI-written summary
- Asks the AI to suggest documents that may be missing (Gap Advisor)
- Creates a share page and a printable page, both labelled as demo output

## 限制（請先讀）

- **沒有查驗任何文件**：不驗簽章、不驗身分、不向發證機關查詢，也看不出偽造。
- **沒有實作任何標準**：不做 FHIR、ISO 20022、FATF、Open Badges、WES 等比對或換算；信任分數、IAL、標準與換算指標一律空白（`null`）。
- **報告與分享連結沒有防竄改**：沒有數位簽章。設定了上鏈金鑰時，只會把檔案雜湊寫到 Sepolia 測試網；那只證明某個時間有過這個雜湊，不代表文件為真。
- **AI 摘要可能出錯**，包含缺件建議、主管機關與辦理時間；請以官方公告為準。
- **不要上傳真實個資**：檔案會送到第三方 VaultSage；遮蔽只靠簡單的文字規則，會漏。

---

## Stack

| Layer    | Technology |
|----------|-----------|
| Backend  | Node.js · Express (`index.js`); a Python 3.11 · FastAPI version is in `backend/` |
| Frontend | React 18 · Vite · Tailwind CSS |
| AI       | VaultSage API (upload, process, chat, share) |
| Storage  | Vercel KV (Node) or JSON file (Python), 7-day TTL |
| i18n     | English · 中文 · 한국어 |

---

## VaultSage API Usage

| Feature | Endpoint | Usage |
|---------|----------|-------|
| File Upload | `POST /files/` | Upload credential documents |
| Processing Status | `POST /files/processing-status` | Poll until AI processing completes |
| AI Analysis | `POST /chat/message/v2` | Document summary |
| Gap Advisor | `POST /chat/message/v2` | Suggested missing documents |
| AI Chat | `POST /chat/message/v2` | Follow-up Q&A on credentials |
| Share | `POST /share/` | Create share links |

---

## Quick Start

### Backend (Python)
```bash
cd backend
pip install -r requirements.txt
cp ../.env.example ../.env
# Edit .env → add VAULTSAGE_API_KEY
uvicorn main:app --reload --port 8000
```

### Frontend (React)
```bash
cd frontend
npm install
npm run dev          # dev server at http://localhost:5173
# or
npm run build        # build → backend serves at http://localhost:8000
```

### Test
```bash
npm install && npm test   # no network, no real key needed
```

---

## Features

### AI summary
Upload files (PDF, JPEG, PNG, DOCX, TXT) and get an AI-written summary. No verdict or score is given.

### Gap Advisor
AI suggests documents that may be missing for the chosen goal and country. The output is not checked against official sources.

### SmartDrop™ Viewer
Share page with AI chat, a QR code that only opens the page, and a 7-day expiry.

### Trust Passport
One-click printable page, marked as a demo printout. It is not a certificate and not for official submission.

### Multi-Language
Full UI in English, 中文 (Traditional Chinese), and 한국어 (Korean).

---

## Selectable countries and goals

These are menu options passed to the AI prompt; there are no built-in rules for any of them.

**Countries:** USA · Germany · Singapore · UK · Taiwan · South Korea · Japan · Canada · Australia

**Goals:** University Study · Employment · Healthcare License · Digital Nomad Visa · Talent Pass · Skilled Migration Visa · Exchange Program · Banking Setup

---

## Social Media

[![#vaultsage](https://img.shields.io/badge/%23vaultsage-VaultSage-38bdf8)](https://vaultsage.ai)

Built with ❤️ for NURIE.AI Visionary AI 2026
