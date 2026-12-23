const { DEMO_LABEL } = require('./vaultsage');

// 舊版的分數來自檔名關鍵字與永遠為真的簽章，等級還借用了 EAL（共同準則的產品評估等級）。
// 沒有任何查驗可以支撐分數，所以一律回 null，並附上標示文字。
const trustEngine = {
  calculateCredibility() {
    return { score: null, level: DEMO_LABEL, ial: null };
  },

  evaluateAdvantage() {
    return { stars: null, analysis: DEMO_LABEL };
  },
};

module.exports = trustEngine;
