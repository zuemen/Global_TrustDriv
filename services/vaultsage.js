const axios = require('axios');
const crypto = require('crypto');
const FormData = require('form-data');

const API_BASE = 'https://api.vaultsage.ai/api/v1';

// 本專案沒有查驗文件的能力：不比對標準、不換算成績、不判定合規。
// 舊版依用途回傳固定的標準名稱（FHIR、ISO 20022…）與固定指標，會被誤讀成查驗結果，已移除。
const DEMO_LABEL = '示範資料，未查驗文件';
const DEMO_STANDARD = { name: DEMO_LABEL, code: null };
const DEMO_METRICS  = { val: null, system: null, detail: DEMO_LABEL };

function _h(apiKey) {
  return { 'x-api-key': apiKey };
}

async function _uploadFile(apiKey, buffer, filename, mimeType) {
  const form = new FormData();
  form.append('files', buffer, { filename, contentType: mimeType || 'application/octet-stream' });

  const res = await axios.post(`${API_BASE}/files/`, form, {
    headers: { ..._h(apiKey), ...form.getHeaders() },
    params: { conflict_resolution: 'keep' },
    timeout: 120000,
  });
  return String(res.data.file_id);
}

async function _pollStatus(apiKey, fileId, maxWaitMs = 180000) {
  const terminal = new Set(['completed', 'failed', 'skipped']);
  const deadline = Date.now() + maxWaitMs;

  while (Date.now() < deadline) {
    const res = await axios.post(
      `${API_BASE}/files/processing-status`,
      { file_ids: [fileId] },
      { headers: { ..._h(apiKey), 'Content-Type': 'application/json' }, timeout: 30000 }
    );
    const rows = res.data.results || res.data.result || [];
    const row = rows[0];
    if (row && terminal.has(row.task_summary_status) && terminal.has(row.task_snapshot_status)) {
      return row;
    }
    await new Promise(r => setTimeout(r, 2500));
  }
  throw new Error('VaultSage file processing timeout');
}

async function _chatFirstTurn(apiKey, fileIds, question) {
  const res = await axios.post(
    `${API_BASE}/chat/message/v2`,
    {
      messages: [{ actor: 'user', content: question, file_ids: fileIds }],
      persist: true,
    },
    { headers: { ..._h(apiKey), 'Content-Type': 'application/json' }, timeout: 120000 }
  );
  const msgs = Array.isArray(res.data.messages) ? res.data.messages : [];
  const aiMsg = [...msgs].reverse().find(m => m.actor !== 'user');
  return {
    chatId: res.data.new_chat_id,
    content: aiMsg?.content ?? res.data.response ?? 'Analysis complete.',
  };
}

async function chatFollowUp(apiKey, chatId, message) {
  const res = await axios.post(
    `${API_BASE}/chat/message/v2`,
    {
      messages: [{ actor: 'user', content: message }],
      chat_id: chatId,
      persist: true,
    },
    { headers: { ..._h(apiKey), 'Content-Type': 'application/json' }, timeout: 120000 }
  );
  const msgs = Array.isArray(res.data.messages) ? res.data.messages : [];
  const aiMsg = [...msgs].reverse().find(m => m.actor !== 'user');
  return aiMsg?.content ?? res.data.response ?? 'No response from VaultSage.';
}

async function _createShare(apiKey, fileIds) {
  const res = await axios.post(
    `${API_BASE}/share/`,
    { file_ids: fileIds, directory_ids: null, emails: null, message: null, password: null, expire_at: null },
    { headers: { ..._h(apiKey), 'Content-Type': 'application/json' }, timeout: 30000 }
  );
  const d = res.data;
  return d.share_url ?? d.url ?? (d.token ? `https://vaultsage.ai/share/${d.token}` : null);
}

/**
 * 產生分享用文件識別碼的亂數尾碼。
 *
 * docId 就是分享連結的唯一憑證（/share/:docId 與 /api/share-data/:docId 都只憑
 * 它取用整份文件分析結果），所以它必須是不可預測的。舊版用
 * Math.random().toString(36).substr(2, 6) —— Math.random 不是密碼學安全亂數
 * 且只有 6 碼，等於可被列舉／預測，任何人都能撈到別人上傳的護照、財力證明分析。
 * 改用 crypto.randomBytes：96 bits 熵。
 */
function newDocSuffix() {
  return crypto.randomBytes(12).toString('hex').toUpperCase();
}

function redactPII(text) {
  if (!text) return text;
  return text
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '***-**-****')
    .replace(/\b[\w.-]+@[\w.-]+\.\w{2,4}\b/g, '[EMAIL REDACTED]')
    .replace(/\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/g, '****-****-****-****')
    .replace(/\b(?:\+\d{1,3}[\s-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[PHONE REDACTED]')
    .replace(/\$[\d,]+(?:\.\d{2})?/g, '[AMOUNT REDACTED]');
}

async function process(apiKey, files, context) {
  const { targetCountry, goal } = context;
  // 1. Upload to VaultSage
  console.log(`[VaultSage] Uploading ${files.length} file(s)...`);
  const fileIds = [];
  for (const file of files) {
    const id = await _uploadFile(apiKey, file.buffer, file.originalname, file.mimetype);
    fileIds.push(id);
    console.log(`[VaultSage] Uploaded ${file.originalname} → ${id}`);
  }

  // 2. Wait for AI processing
  console.log('[VaultSage] Waiting for processing...');
  await Promise.all(fileIds.map(id => _pollStatus(apiKey, id)));
  console.log('[VaultSage] Processing complete.');

  // 3. Analyze with VaultSage AI (real LLM call)
  const fileCount = files.length;
  const prompt =
    `You are an assistant writing an informal summary of uploaded files. You cannot verify authenticity.\n` +
    `Analyze ${fileCount > 1 ? 'the ' + fileCount + ' uploaded credential documents' : 'the uploaded credential document'} ` +
    `for the purpose of "${goal}" in "${targetCountry}".\n` +
    `Provide a structured summary:\n` +
    `1. DOCUMENT SUMMARY: What the files actually contain (say so plainly if they are unrelated to ${goal})\n` +
    `2. RELEVANCE: Which files look relevant to ${goal} in ${targetCountry}\n` +
    `3. GAPS: Missing elements or concerns (if any)\n\n` +
    `Do not approve, certify, score, or state that any document is authentic or compliant. Be concise.`;

  console.log('[VaultSage] Running AI analysis chat...');
  const { chatId, content: analysisText } = await _chatFirstTurn(apiKey, fileIds, prompt);
  console.log(`[VaultSage] Analysis done. chatId=${chatId}`);

  // 4. Create VaultSage share link (non-critical)
  let vaultShareUrl = null;
  try {
    vaultShareUrl = await _createShare(apiKey, fileIds);
    console.log(`[VaultSage] Share URL: ${vaultShareUrl}`);
  } catch (e) {
    console.warn('[VaultSage] Share creation failed (non-critical):', e.message);
  }

  // 5. Build response
  const redactedCredentials = files.map(f => ({
    name: f.originalname,
    content: `[${DEMO_LABEL}｜AI 摘要 — ${f.originalname}]\n\n${redactPII(analysisText)}`,
  }));

  return {
    docId: 'VS-GTD-' + newDocSuffix(),
    standard_info: DEMO_STANDARD,
    converted_metrics: DEMO_METRICS,
    advantage_analysis: `[${DEMO_LABEL}]\n\n${analysisText}`,
    redacted_credentials: redactedCredentials,
    vaultFileIds: fileIds,
    vaultChatId: chatId,
    vaultShareUrl,
  };
}

async function analyzeGaps(apiKey, fileIds, goal, targetCountry) {
  const prompt =
    `You are an expert international credential advisor specializing in ${targetCountry} requirements.\n\n` +
    `TASK: Perform a complete DOCUMENT GAP ANALYSIS for a person applying for "${goal}" in "${targetCountry}".\n\n` +
    `## DOCUMENTS DETECTED\n` +
    `List each uploaded document, its type, and whether it appears valid/expired/incomplete.\n\n` +
    `## REQUIRED DOCUMENTS (${targetCountry} Official Requirements)\n` +
    `List ALL documents officially required for ${goal} in ${targetCountry} with their exact names.\n\n` +
    `## GAPS FOUND\n` +
    `For each missing or incomplete document provide:\n` +
    `- Document Name\n` +
    `- Why It Is Required\n` +
    `- Where to Obtain It (official authority / website)\n` +
    `- Estimated Processing Time\n\n` +
    `## TOP 3 PRIORITY ACTIONS\n` +
    `Ordered by urgency. Be specific and actionable.\n\n` +
    `## ESTIMATED TOTAL TIMELINE\n` +
    `Realistic completion timeline if the person starts today.\n\n` +
    `Use official document names specific to ${targetCountry}. Be concise and practical.`;

  const { chatId, content } = await _chatFirstTurn(apiKey, fileIds, prompt);
  return { content, chatId };
}

module.exports = { process, chatFollowUp, analyzeGaps, redactPII, DEMO_LABEL, DEMO_STANDARD, DEMO_METRICS };
