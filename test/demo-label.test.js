// 最小測試：檔名再像學歷或護照，都不可以得到核准或任何查驗結果。
// 不連網：axios 換成假回應；金鑰是假字串，上鏈相關設定清空。
process.env.VAULTSAGE_API_KEY = 'test-only-not-a-key';
process.env.DEPLOYER_PRIVATE_KEY = '';
process.env.ANCHOR_CONTRACT_ADDRESS = '';

const test   = require('node:test');
const assert = require('node:assert/strict');
const axios  = require('axios');

const calls = [];
axios.post = async (url) => {
  calls.push(url);
  if (url.endsWith('/files/'))            return { data: { file_id: 'f1' } };
  if (url.endsWith('/processing-status')) return { data: { results: [{ task_summary_status: 'completed', task_snapshot_status: 'completed' }] } };
  if (url.endsWith('/share/'))            return { data: { share_url: null } };
  return { data: { new_chat_id: 'c1', messages: [{ actor: 'ai', content: '這是一份早餐店菜單，與申請用途無關。' }] } };
};

const app = require('../index');
const LABEL = '示範資料，未查驗文件';
const FAKE_APPROVAL = /APPROVED|Authenticated|Fully compliant|IAL Level|EAL\d|GOV_CERTIFIED|EDU_VERIFIED|FHIR|ISO 20022|3\.92/i;

let server, base;
test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

test('檔名含 NCCU 的無關文件：不走快速通道，也拿不到核准', async () => {
  const form = new FormData();
  form.append('documents', new Blob(['蛋餅 35 元、豆漿 20 元']), 'NCCU_Academic_passport.txt');
  form.append('targetCountry', 'Germany');
  form.append('goal', 'Healthcare License');

  const res  = await fetch(`${base}/api/trust-notary`, { method: 'POST', body: form });
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.ok(calls.some((url) => url.endsWith('/files/')), '必須真的送去分析，不能看檔名就回答');
  assert.doesNotMatch(JSON.stringify(body), FAKE_APPROVAL);
  assert.equal(body.notice, LABEL);
  assert.equal(body.trust_info.score, null);
  assert.equal(body.trust_info.ial, null);
  assert.equal(body.trust_info.level, LABEL);
  assert.equal(body.analysis.converted_metrics.val, null);
  assert.ok(body.analysis.advantage_analysis.startsWith(`[${LABEL}]`));
});

test('公開範例報告：有標示，沒有假核准與假簽章', async () => {
  const body = await (await fetch(`${base}/api/share-data/VS-GTD-DEMO-TCIW`)).json();

  assert.equal(body.notice, LABEL);
  assert.equal(body.data.trust_info.signatureValid, false);
  assert.doesNotMatch(JSON.stringify(body), FAKE_APPROVAL);
});
