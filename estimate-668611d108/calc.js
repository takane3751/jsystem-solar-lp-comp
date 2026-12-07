/* 概算シート：計算ロジックと係数の初期値
 * 係数の「状態」
 *   model  … 提案資料「AiGlies+太陽光_提案書」のモデル店舗の前提から取った値（J・システムの確認が必要）
 *   temp   … こちらで置いた仮の値（J・システムから実際の値をもらって差し替える）
 *   ok     … J・システムが確認済み
 * ブラウザでは window.JCalc、Node では module.exports で使う。 */
(function (root) {
  'use strict';

  const SETTINGS = [
    // ---- 電気料金
    { key: 'baseRate', group: '電気料金', label: '基本料金単価', unit: '円/kW・月', value: 1800, status: 'model',
      note: '提案資料のデマンド削減額（20kWで43.2万円/年）から逆算。実際は契約・電力会社で異なる。請求書の値があれば案件側で上書き' },
    { key: 'escalation', group: '電気料金', label: '電気料金の上昇率', unit: '%/年', value: 0, status: 'temp',
      note: '保守的に0%。上昇を見込む場合のみ変更' },
    // ---- 太陽光
    { key: 'pvDensity', group: '太陽光', label: '屋根1㎡あたりの設置容量', unit: 'kW/㎡', value: 0.133, status: 'model',
      note: '提案資料のモデル店舗（屋根約1,500㎡に200kW）から。屋根の形状・方位・影で変わる' },
    { key: 'pvYield', group: '太陽光', label: '年間発電量', unit: 'kWh/kW・年', value: 1100, status: 'model',
      note: '提案資料のモデル店舗（自家消費198MWh÷90%÷200kW）から。地域・方位で変わる' },
    { key: 'pvSync', group: '太陽光', label: '自家消費率の上限', unit: '%', value: 90, status: 'model',
      note: '提案資料のモデル店舗。発電した電気のうち、その場で使い切れる割合の上限' },
    { key: 'degradation', group: '太陽光', label: 'パネルの出力低下', unit: '%/年', value: 0.5, status: 'temp', note: '一般的な目安として仮置き' },
    { key: 'surplusPrice', group: '太陽光', label: '余剰電力の単価', unit: '円/kWh', value: 0, status: 'temp',
      note: '自家消費型では売電しない前提で0。売電・自己託送などを使う場合に設定' },
    { key: 'dayShare_weekday', group: '太陽光', label: '昼間の使用割合：平日の日中のみ稼働', unit: '%', value: 80, status: 'temp', note: '年間使用量のうち、発電する時間帯に使う割合の目安' },
    { key: 'dayShare_six', group: '太陽光', label: '昼間の使用割合：平日＋土曜の日中', unit: '%', value: 80, status: 'temp', note: '' },
    { key: 'dayShare_daily', group: '太陽光', label: '昼間の使用割合：毎日日中稼働（店舗など）', unit: '%', value: 75, status: 'temp', note: '' },
    { key: 'dayShare_24h', group: '太陽光', label: '昼間の使用割合：24時間稼働', unit: '%', value: 50, status: 'temp', note: '' },
    { key: 'pvCostLow', group: '太陽光', label: '施工費（下限）', unit: '円/kW', value: 150000, status: 'temp', note: '★J・システムの実績単価に差し替え' },
    { key: 'pvCostHigh', group: '太陽光', label: '施工費（上限）', unit: '円/kW', value: 250000, status: 'temp', note: '★同上' },
    { key: 'pvOM', group: '太陽光', label: '保守・点検費', unit: '円/kW・年', value: 2000, status: 'temp', note: '★保守契約の実額に差し替え' },
    { key: 'pcsYear', group: '太陽光', label: 'パワコン交換の時期', unit: '年目', value: 15, status: 'temp', note: '' },
    { key: 'pcsCost', group: '太陽光', label: 'パワコン交換費', unit: '円/kW', value: 20000, status: 'temp', note: '★' },
    // ---- Ai-Glies
    { key: 'acShare', group: 'Ai-Glies', label: '空調の電力比率（標準）', unit: '%', value: 45, status: 'model', note: '提案資料のモデル店舗。案件側で上書きできる' },
    { key: 'aiRate', group: 'Ai-Glies', label: '空調の使用量削減率（標準）', unit: '%', value: 10, status: 'model',
      note: '提案資料の標準ケース。幅は保守5%〜高効果15%' },
    { key: 'aiDemandPerUnit', group: 'Ai-Glies', label: 'デマンド削減（室外機1台あたり）', unit: 'kW/台', value: 2, status: 'temp',
      note: '提案資料は店舗全体で20kW（保守10〜高効果30kW）。台数換算は仮。案件側でkWを直接入力も可' },
    { key: 'aiCostLow', group: 'Ai-Glies', label: '導入費（下限）', unit: '円/台', value: 150000, status: 'temp', note: '★メーカー見積・工事費に差し替え' },
    { key: 'aiCostHigh', group: 'Ai-Glies', label: '導入費（上限）', unit: '円/台', value: 300000, status: 'temp', note: '★' },
    { key: 'aiRunning', group: 'Ai-Glies', label: 'ランニング費（通信・保守）', unit: '円/台・年', value: 12000, status: 'temp', note: '★' },
    // ---- ポリウレア
    { key: 'puCostLow', group: 'ポリウレア', label: '施工費（下限）', unit: '円/㎡', value: 8000, status: 'temp', note: '★J・システムの施工単価に差し替え。太陽光を載せる範囲に施工する前提' },
    { key: 'puCostHigh', group: 'ポリウレア', label: '施工費（上限）', unit: '円/㎡', value: 15000, status: 'temp', note: '★' },
    { key: 'reinstallCost', group: 'ポリウレア', label: '屋根改修時のパネル脱着・再設置費（参考）', unit: '円/kW', value: 30000, status: 'temp',
      note: 'ポリウレアで避けられる可能性がある費用。収支には入れず参考として表示' },
    // ---- 導入方式（PPA・リース）
    { key: 'ppaPrice', group: '導入方式', label: 'PPAの電気料金単価', unit: '円/kWh', value: 15, status: 'temp',
      note: '★PPA事業者の提示単価に差し替え。PPAは太陽光の部分だけが対象（Ai-Glies・ポリウレアは購入）' },
    { key: 'ppaYears', group: '導入方式', label: 'PPAの契約期間', unit: '年', value: 20, status: 'temp',
      note: '期間中は事業者が保守・パワコン交換を負担し、終了後は無償で譲り受ける想定' },
    { key: 'leaseRate', group: '導入方式', label: 'リースの月額料率', unit: '%/月（設備費に対して）', value: 1.0, status: 'temp',
      note: '★リース会社の料率に差し替え。設備一式（太陽光・Ai-Glies・ポリウレア）が対象' },
    { key: 'leaseYears', group: '導入方式', label: 'リース期間', unit: '年', value: 10, status: 'temp', note: '' },
    { key: 'releaseMonths', group: '導入方式', label: '再リース料（年額）', unit: 'か月分', value: 1, status: 'temp',
      note: 'リース期間終了後に払う年額を「月額リース料の何か月分」で表す' },
    // ---- 共通
    { key: 'years', group: '共通', label: '評価期間', unit: '年', value: 20, status: 'temp', note: '' },
    { key: 'co2', group: '共通', label: 'CO₂排出係数', unit: 'kg-CO₂/kWh', value: 0.4, status: 'model', note: '提案資料のCO₂削減量（88t）から逆算。電力会社の係数に差し替え' },
  ];

  const PATTERN_OPTIONS = [
    { key: 'weekday', label: '平日の日中のみ稼働' },
    { key: 'six', label: '平日＋土曜の日中稼働' },
    { key: 'daily', label: '毎日日中稼働（店舗など）' },
    { key: '24h', label: '24時間稼働' },
  ];

  const COMBOS = [
    { key: 'pv', name: '太陽光のみ', pv: 1, ai: 0, pu: 0 },
    { key: 'ai', name: 'Ai-Gliesのみ', pv: 0, ai: 1, pu: 0 },
    { key: 'pvai', name: '太陽光＋Ai-Glies', pv: 1, ai: 1, pu: 0 },
    { key: 'pvpu', name: '太陽光＋ポリウレア', pv: 1, ai: 0, pu: 1 },
    { key: 'all', name: '太陽光＋Ai-Glies＋ポリウレア', pv: 1, ai: 1, pu: 1 },
  ];

  const SCEN = { low: 0.5, std: 1, high: 1.5 }; // Ai-Glies の保守／標準／高効果（提案資料：5%/10%/15%、10/20/30kW）

  function defaults() { const o = {}; SETTINGS.forEach(s => { o[s.key] = { value: s.value, status: s.status, note: s.note }; }); return o; }
  function num(v) { const n = parseFloat(String(v ?? '').replace(/[,，円]/g, '')); return isFinite(n) ? n : null; }

  /* c: 案件データ, st: 係数 {key:{value}} */
  function calc(c, st) {
    const S = k => { const v = st && st[k] ? num(st[k].value) : null; if (v !== null) return v; const d = SETTINGS.find(s => s.key === k); return d ? d.value : 0; };
    const warn = [];
    const use = num(c.annualKwh), bill = num(c.annualBill);
    if (!use || !bill) return { ready: false, missing: ['年間使用電力量', '年間電気料金'].filter((_, i) => i ? !bill : !use) };

    const contract = num(c.contractKw);
    const baseRate = num(c.baseRate) ?? S('baseRate');
    let energyPrice, baseAnnual = null;
    if (contract) {
      baseAnnual = contract * baseRate * 12;
      energyPrice = (bill - baseAnnual) / use;
      if (energyPrice <= 5) { warn.push('基本料金の推定が請求額に対して大きすぎます。契約電力・基本料金単価を確認してください（平均単価で計算しています）'); energyPrice = bill / use; baseAnnual = null; }
    } else {
      energyPrice = bill / use;
      warn.push('契約電力が未入力のため、電力量単価を平均単価（基本料金込み）で計算しています。削減額がやや大きめに出ます');
    }

    const dayShare = S('dayShare_' + (c.pattern || 'weekday')) / 100;
    const acShare = (num(c.acShare) ?? S('acShare')) / 100;
    const units = num(c.acUnits) || 0;
    const roof = num(c.roofArea) || 0;
    const yieldK = S('pvYield'), sync = S('pvSync') / 100, density = S('pvDensity');

    // 太陽光の容量：入力があればそれ、なければ「屋根の上限」と「昼間の使用量で使い切れる容量」の小さい方
    const kwByRoof = roof * density;
    const kwByDemand = use * dayShare / (yieldK * sync);
    let pvKw = num(c.pvKw), pvKwReason = '入力値';
    if (!pvKw) {
      if (!roof) { pvKw = 0; pvKwReason = '屋根面積が未入力'; }
      else if (kwByRoof <= kwByDemand) { pvKw = kwByRoof; pvKwReason = '屋根面積で決まる上限'; }
      else { pvKw = kwByDemand; pvKwReason = '昼間の使用量で使い切れる容量に抑制'; }
      pvKw = Math.floor(pvKw * 10) / 10;
    }
    const pvArea = density ? pvKw / density : 0;

    const demandStd = num(c.aiDemandKw) ?? units * S('aiDemandPerUnit');
    if (!units) warn.push('室外機の台数が未入力のため、Ai-Gliesの費用・デマンド削減を計算できません');

    const yrs = Math.round(S('years')), deg = S('degradation') / 100, esc = S('escalation') / 100;
    const subsidy = num(c.subsidy) || 0;

    function one(cb, scen) {
      const f = SCEN[scen];
      const aiKwh = cb.ai ? use * acShare * (S('aiRate') / 100) * f : 0;
      const aiDemand = cb.ai ? demandStd * f : 0;
      const gen = cb.pv ? pvKw * yieldK : 0;
      const self = cb.pv ? Math.min(gen * sync, (use - aiKwh) * dayShare) : 0;
      const surplus = gen - self;
      const savePv = self * energyPrice + surplus * S('surplusPrice');
      const saveAiUse = aiKwh * energyPrice;
      const saveAiDem = aiDemand * baseRate * 12;
      const save = savePv + saveAiUse + saveAiDem;

      const initLow = (cb.pv ? pvKw * S('pvCostLow') : 0) + (cb.ai ? units * S('aiCostLow') : 0) + (cb.pu ? pvArea * S('puCostLow') : 0);
      const initHigh = (cb.pv ? pvKw * S('pvCostHigh') : 0) + (cb.ai ? units * S('aiCostHigh') : 0) + (cb.pu ? pvArea * S('puCostHigh') : 0);
      const sub = cb.pv ? subsidy : 0;
      const running = (cb.pv ? pvKw * S('pvOM') : 0) + (cb.ai ? units * S('aiRunning') : 0);
      const pcs = cb.pv && S('pcsYear') <= yrs ? pvKw * S('pcsCost') : 0;

      let cumSave = 0;
      for (let t = 0; t < yrs; t++) cumSave += savePv * Math.pow(1 - deg, t) * Math.pow(1 + esc, t) + (saveAiUse + saveAiDem) * Math.pow(1 + esc, t);
      const net = save - running;
      const pay = x => net > 0 ? Math.max(0, x - sub) / net : null;
      const cum = x => cumSave - running * yrs - pcs - Math.max(0, x - sub);
      return {
        gen, self, surplus, aiKwh, aiDemand, savePv, saveAiUse, saveAiDem, save, initLow, initHigh, subsidy: sub, running, pcs,
        paybackLow: pay(initLow), paybackHigh: pay(initHigh), cumLow: cum(initHigh), cumHigh: cum(initLow),
        co2: (self + aiKwh) * S('co2') / 1000,
        reinstallAvoid: cb.pu ? pvKw * S('reinstallCost') : 0,
        billAfter: bill - save,
      };
    }

    /* 導入方式ごとの収支（標準ケースで計算）
     *   buy   … 購入（自己所有）。one() の結果そのまま
     *   ppa   … 太陽光の部分だけ PPA（初期費用0・使った分だけ PPA 単価を払う・保守とパワコン交換は事業者）。
     *            Ai-Glies・ポリウレアは購入。契約期間後は無償譲渡され、保守は自社
     *   lease … 設備一式をリース（初期費用0・月額＝設備費の中央値×料率）。補助金は使わない前提。保守は自社 */
    function methods(cb, r) {
      const out = { buy: { init: [Math.max(0, r.initLow - r.subsidy), Math.max(0, r.initHigh - r.subsidy)], net1: r.save - r.running,
        cum: [r.cumLow, r.cumHigh], payback: [r.paybackLow, r.paybackHigh] } };
      const g = t => Math.pow(1 + esc, t), d = t => Math.pow(1 - deg, t);
      if (cb.pv) {
        const pY = Math.round(S('ppaYears')), pP = S('ppaPrice');
        const aiInitL = (cb.ai ? units * S('aiCostLow') : 0) + (cb.pu ? pvArea * S('puCostLow') : 0);
        const aiInitH = (cb.ai ? units * S('aiCostHigh') : 0) + (cb.pu ? pvArea * S('puCostHigh') : 0);
        const aiRun = cb.ai ? units * S('aiRunning') : 0;
        let cum = 0, net1 = null;
        for (let t = 0; t < yrs; t++) {
          const selfT = r.self * d(t);
          const pvPart = t < pY ? selfT * (energyPrice * g(t) - pP) : selfT * energyPrice * g(t) + r.surplus * d(t) * S('surplusPrice') - pvKw * S('pvOM');
          const y = pvPart + (r.saveAiUse + r.saveAiDem) * g(t) - aiRun;
          if (t === 0) net1 = y;
          cum += y;
        }
        if (S('pcsYear') > pY && S('pcsYear') <= yrs) cum -= pvKw * S('pcsCost');
        out.ppa = { init: [aiInitL, aiInitH], net1, cum: [cum - aiInitH, cum - aiInitL], years: pY, price: pP,
          payback: net1 > 0 ? [aiInitL / net1, aiInitH / net1] : [null, null], unitGap: energyPrice - pP, pay: r.self * pP };
      }
      {
        const lY = Math.round(S('leaseYears')), mid = (r.initLow + r.initHigh) / 2;
        const monthly = mid * S('leaseRate') / 100, annual = monthly * 12, re = monthly * S('releaseMonths');
        let cum = 0, net1 = null;
        for (let t = 0; t < yrs; t++) {
          const save = r.savePv * d(t) * g(t) + (r.saveAiUse + r.saveAiDem) * g(t);
          const y = save - r.running - (t < lY ? annual : re);
          if (t === 0) net1 = y;
          cum += y;
        }
        cum -= r.pcs;
        out.lease = { init: [0, 0], net1, cum: [cum, cum], monthly, annual, years: lY, release: re, base: mid };
      }
      return out;
    }

    const combos = COMBOS.map(cb => {
      const r = { ...cb, std: one(cb, 'std') };
      r.methods = methods(cb, r.std);
      if (cb.ai) { r.low = one(cb, 'low'); r.high = one(cb, 'high'); }
      r.available = !(cb.pv && !pvKw) && !(cb.ai && !units);
      return r;
    });

    return {
      ready: true, warn, energyPrice, baseAnnual, baseRate, dayShare, acShare, pvKw, pvKwReason, kwByRoof, kwByDemand, pvArea,
      demandStd, units, years: yrs, combos,
      tempKeys: SETTINGS.filter(s => (st && st[s.key] ? st[s.key].status : s.status) !== 'ok').map(s => s.key),
    };
  }

  const api = { SETTINGS, PATTERN_OPTIONS, COMBOS, defaults, calc, num };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.JCalc = api;
})(this);
