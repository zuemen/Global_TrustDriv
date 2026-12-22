import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { I18nProvider } from './hooks/useI18n'
import MainPage from './pages/MainPage'
import SharePage from './pages/SharePage'

export default function App() {
  return (
    <I18nProvider>
      {/* 固定在每一頁底部（首頁結果、公開報告頁都看得到），不能被關掉 */}
      <div
        role="note"
        data-testid="demo-label"
        className="fixed inset-x-0 bottom-0 z-[60] bg-amber-400 px-4 py-2 text-center text-sm font-black text-slate-950"
      >
        示範資料，未查驗文件 — Demo data. Documents are NOT verified.
      </div>
      <BrowserRouter>
        <Routes>
          <Route path="/"              element={<MainPage />} />
          <Route path="/share/:docId" element={<SharePage />} />
        </Routes>
      </BrowserRouter>
    </I18nProvider>
  )
}
