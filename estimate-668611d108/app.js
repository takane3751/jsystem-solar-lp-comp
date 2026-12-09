/* 概算シート：画面と保存
 * 保存先は2通り。起動時に api/health が応答すれば Cloudflare（D1）、応答しなければこのブラウザ（localStorage）。 */
(function () {
  'use strict';
  const J = window.JCalc;
  const $app = document.getElementById('app');
  const LS_CASES = 'jsys-estimate-cases', LS_SET = 'jsys-estimate-settings';

  const STATUSES = ['ヒアリング中', '概算提示済', '資料待ち', '現地調査', '見積提示済', '受注', '保留・失注'];
  const CHANNELS = ['Web面談', '対面（口頭で聞き取り）', '電話', '問い合わせフォーム', '紹介'];
  const ROOFS = ['折板屋根', 'スレート屋根', '陸屋根（防水）', '瓦・その他'];
  const ROOF_COND = ['良好', '一部に傷み', '改修が必要', '不明'];
  const VOLT = ['高圧', '低圧', '不明'];
  const INTERESTS = ['太陽光', 'Ai-Glies（空調制御）', 'ポリウレア（屋根）', '蓄電池', '補助金・税制'];
  const DOCS = [['bill', '電気料金請求書（直近1年分）'], ['demand30', '30分値データ（デマンドデータ）'], ['drawing', '建物の図面・屋根伏図'], ['photo', '屋根・受電設備の写真']];
  const STATUS_LABEL = { model: '提案資料の値', temp: '仮置き', ok: '確認済み' };

  // ------------------------------------------------------------ 保存
  const Store = {
    mode: 'local',
    async init() {
      try {
        const r = await fetch('api/health', { cache: 'no-store' });
        if (r.ok && (await r.json()).ok) this.mode = 'api';
      } catch (e) { /* ローカル */ }
    },
    _lc() { try { return JSON.parse(localStorage.getItem(LS_CASES) || '{}'); } catch (e) { return {}; } },
    _lw(o) { try { localStorage.setItem(LS_CASES, JSON.stringify(o)); } catch (e) { alert('ブラウザに保存できませんでした'); } },
    async _j(url, opt) { const r = await fetch(url, opt); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); },
    async list() {
      if (this.mode === 'api') return this._j('api/cases');
      return Object.values(this._lc());
    },
    async get(id) {
      if (this.mode === 'api') { try { return await this._j('api/cases/' + id); } catch (e) { return null; } }
      return this._lc()[id] || null;
    },
    async save(c) {
      c.updatedAt = new Date().toISOString();
      if (this.mode === 'api') return this._j('api/cases/' + c.id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(c) });
      const o = this._lc(); o[c.id] = c; this._lw(o); return c;
    },
    async del(id) {
      if (this.mode === 'api') return this._j('api/cases/' + id, { method: 'DELETE' });
      const o = this._lc(); delete o[id]; this._lw(o);
    },
    async getSettings() {
      let s = null;
      if (this.mode === 'api') { try { s = await this._j('api/settings'); } catch (e) { } }
      else { try { s = JSON.parse(localStorage.getItem(LS_SET) || 'null'); } catch (e) { } }
      const d = J.defaults();
      if (s) Object.keys(d).forEach(k => { if (s[k]) d[k] = { ...d[k], ...s[k] }; });
      return d;
    },
    async saveSettings(s) {
      if (this.mode === 'api') return this._j('api/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(s) });
      try { localStorage.setItem(LS_SET, JSON.stringify(s)); } catch (e) { }
    },
  };

  // ------------------------------------------------------------ 共通
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const man = v => v === null || v === undefined || !isFinite(v) ? '—' : (Math.round(v / 1e3) / 10).toLocaleString('ja-JP', { maximumFractionDigits: 1 });
  const man0 = v => v === null || v === undefined || !isFinite(v) ? '—' : Math.round(v / 1e4).toLocaleString('ja-JP');
  const range = (a, b) => (Math.round(a / 1e4) === Math.round(b / 1e4)) ? man0(a) : man0(a) + '〜' + man0(b);
  const yrs = (a, b) => (a === null || b === null) ? '回収不可' : (a.toFixed(1) === b.toFixed(1) ? a.toFixed(1) : a.toFixed(1) + '〜' + b.toFixed(1)) + '年';
  const n0 = v => v === null || !isFinite(v) ? '—' : Math.round(v).toLocaleString('ja-JP');
  const today = () => new Date().toISOString().slice(0, 10);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmtDate = s => s ? s.slice(0, 10).replace(/-/g, '/') : '';
  let SETTINGS = null;

  function newCase(extra) {
    return Object.assign({
      id: uid(), createdAt: new Date().toISOString(), company: '', person: '', tel: '', email: '', pref: '', address: '',
      building: '', channel: 'Web面談', status: 'ヒアリング中', staff: '', meetDate: today(), nextDate: '', surveyDate: '',
      annualKwh: '', annualBill: '', contractKw: '', baseRate: '', voltage: '不明', pattern: 'weekday',
      roofType: '', roofArea: '', roofAge: '', roofCond: '不明', pvKw: '',
      acUnits: '', acShare: '', aiDemandKw: '', interests: [], subsidy: '', docs: {}, memo: '', customerNote: '', selCombo: 'all',
      mode: '', chapter: 0, selMethod: 'buy', attendees: '', decider: '', issues: [], trigger: '', wantTiming: '', decisionFlow: '',
      emissionReq: '', subsidyIntent: '', wantMethod: '', recMethod: '', recReason: '', compQuote: '', compKw: '', compPrice: '',
      docSend: '', quoteMeetDate: '', unknown: [], homework: '',
    }, extra || {});
  }

  function setNav(k) { document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === k)); }

  // ------------------------------------------------------------ 一覧
  async function viewList() {
    setNav('list');
    const all = (await Store.list()).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    const q = sessionStorage.getItem('q') || '', fs = sessionStorage.getItem('fs') || '';
    $app.innerHTML = `
      <div class="row"><h1>案件一覧</h1><span class="sp"></span>
        <button class="btn pri" id="bNew">＋ 新しい案件</button></div>
      ${Store.mode === 'local' ? `<div class="alert warn" style="margin-top:14px">試作版のため、データは<b>このブラウザの中だけ</b>に保存されます。別のパソコンやスマホからは見えません。本番は Cloudflare のデータベースに保存し、社内の誰からでも同じ一覧を見られるようにします。</div>` : ''}
      <div class="tools">
        <input id="q" type="search" placeholder="会社名・担当者・メモで検索" value="${esc(q)}">
        <select id="fs"><option value="">すべてのステータス</option>${STATUSES.map(s => `<option ${s === fs ? 'selected' : ''}>${s}</option>`).join('')}</select>
      </div>
      <div id="tbl"></div>
      <div class="row" style="margin-top:18px">
        <button class="btn sm" id="bSample">サンプル案件を追加（提案資料のモデル店舗）</button>
        <span class="sp"></span>
        <button class="btn sm" id="bCsv" title="Excel で開けます">一覧をExcel用に書き出す（CSV）</button>
        <button class="btn sm" id="bExport">バックアップ（JSON）</button>
        <label class="btn sm">データを読み込む<input type="file" id="fImport" accept="application/json" hidden></label>
      </div>`;
    const draw = () => {
      const qq = document.getElementById('q').value.trim(), ff = document.getElementById('fs').value;
      sessionStorage.setItem('q', qq); sessionStorage.setItem('fs', ff);
      const rows = all.filter(c => (!ff || c.status === ff) && (!qq || [c.company, c.person, c.staff, c.memo, c.address].join(' ').includes(qq)));
      document.getElementById('tbl').innerHTML = rows.length ? `
        <table class="list"><thead><tr><th>会社名</th><th class="hide-sm">経路</th><th>ステータス</th><th class="hide-sm">次回予定</th><th style="text-align:right">概算の削減額（年）</th><th class="hide-sm">更新</th></tr></thead><tbody>
        ${rows.map(c => {
          const r = J.calc(c, SETTINGS); let best = '';
          if (r.ready) { const av = r.combos.filter(x => x.available); if (av.length) { const m = av.reduce((a, b) => a.std.save > b.std.save ? a : b); best = man0(m.std.save) + '万円 <small class="mini">' + esc(m.name) + '</small>'; } }
          return `<tr class="go" data-id="${c.id}"><td><b>${esc(c.company || '（会社名未入力）')}</b>${c.mode ? ` <span class="badge">${c.mode} ${MODES[c.mode].name}</span>` : ''}<br><span class="mini">${esc(c.person)}${c.staff ? ' ／ 担当 ' + esc(c.staff) : ''}</span></td>
          <td class="hide-sm">${esc(c.channel)}</td><td><span class="badge ${c.status === '受注' ? 'ok' : 'blue'}">${esc(c.status)}</span></td>
          <td class="hide-sm">${fmtDate(c.nextDate || c.surveyDate)}</td><td class="num">${best || '<span class="mini">入力待ち</span>'}</td><td class="hide-sm mini">${fmtDate(c.updatedAt)}</td></tr>`;
        }).join('')}</tbody></table>` : `<div class="card empty">${all.length ? '条件に合う案件がありません' : 'まだ案件がありません。「＋ 新しい案件」から作成してください。'}</div>`;
      document.querySelectorAll('tr.go').forEach(tr => tr.onclick = () => location.hash = '#/c/' + tr.dataset.id);
    };
    draw();
    document.getElementById('q').oninput = draw;
    document.getElementById('fs').onchange = draw;
    document.getElementById('bNew').onclick = async () => { const c = newCase(); await Store.save(c); location.hash = '#/c/' + c.id; };
    document.getElementById('bSample').onclick = async () => {
      const c = newCase({ mode: 'A', company: 'サンプル：モデル店舗（提案資料の試算条件）', person: '', channel: 'Web面談', building: '店舗', pattern: 'daily',
        annualKwh: '500000', annualBill: '18980000', contractKw: '300', voltage: '高圧', roofType: '折板屋根', roofArea: '1500', roofCond: '一部に傷み',
        acUnits: '10', aiDemandKw: '20', interests: ['太陽光', 'Ai-Glies（空調制御）', 'ポリウレア（屋根）'],
        memo: '提案資料「AiGlies+太陽光_提案書」のモデル店舗（年間500MWh・空調45%・屋根1,500㎡）を再現するためのサンプル。電気料金は単価25円/kWh＋基本料金になるよう逆算した値' });
      await Store.save(c); location.hash = '#/c/' + c.id;
    };
    document.getElementById('bCsv').onclick = () => downloadCsv(all);
    document.getElementById('bExport').onclick = async () => {
      const data = { exportedAt: new Date().toISOString(), cases: await Store.list(), settings: SETTINGS };
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
      a.download = '概算シート_' + today() + '.json'; a.click();
    };
    document.getElementById('fImport').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const d = JSON.parse(await f.text()); const cs = d.cases || [];
        if (!confirm(cs.length + '件の案件を読み込みます。同じIDの案件は上書きされます。よろしいですか？')) return;
        for (const c of cs) { if (c.id) await Store.save(c); }
        if (d.settings && confirm('係数・単価の設定も読み込みますか？')) { SETTINGS = d.settings; await Store.saveSettings(SETTINGS); }
        viewList();
      } catch (err) { alert('読み込めませんでした：' + err.message); }
    };
  }

  // ------------------------------------------------------------ 入力項目（3つのモードで共通）
  const DECIDER = ['', '同席している', '同席していない（後日共有）', '不明'];
  const ISSUES = ['電気代の上昇', '屋根の傷み・雨漏り', '脱炭素・取引先からの要請', '補助金を使いたい', '停電・災害への備え', '空調の効き・快適性'];
  const TIMING = ['', '半年以内', '1年以内', '1〜2年', '未定'];
  const WANT_METHOD = ['', '購入（自己所有）', 'PPA', 'リース', '比較して決めたい', '未定'];
  const REC_METHOD = ['', '購入（自己所有）', 'オンサイトPPA', 'リース', '比較検討中'];
  const YNU = ['', 'あり', 'なし', '不明'];
  const SUB_INT = ['', '使いたい', 'こだわらない', '不明'];
  const DOC_SEND = ['', 'メール', '郵送', '面談時に画面で共有', '未定'];
  const UNKNOWN = ['年間の使用電力量', '年間の電気料金', '契約電力', '稼働時間帯', '屋根の面積', '屋根の種類・状態', '室外機の台数'];
  const METHOD_LABEL = { buy: '購入', ppa: 'PPA', lease: 'リース' };

  const FIELDS = {
    company: ['会社名', { w2: 1, ph: '株式会社〇〇' }],
    person: ['ご担当者', { ph: '〇〇様' }],
    building: ['建物の種類', { select: ['', '工場', '倉庫', '店舗', '事業所・社屋', 'その他'] }],
    tel: ['電話番号', { type: 'tel' }],
    email: ['メール', { type: 'email' }],
    address: ['所在地', { w2: 1, ph: '都道府県・市区町村' }],
    channel: ['ヒアリングの経路', { select: CHANNELS, internal: 1 }],
    staff: ['J・システム担当', { ph: '担当者名' }],
    meetDate: ['ヒアリング日', { type: 'date' }],
    nextDate: ['次回の予定（Web面談など）', { type: 'date', internal: 1 }],
    attendees: ['本日の参加者', { w2: 1, ph: '例：総務部 〇〇様、工場長 〇〇様' }],
    decider: ['決裁者の同席', { select: DECIDER }],
    annualKwh: ['年間の使用電力量', { unit: 'kWh/年', req: 1, ph: '例 500000', help: '請求書12か月分の合計。わからなければ「月平均×12」でも可' }],
    annualBill: ['年間の電気料金', { unit: '円/年', req: 1, ph: '例 18000000', help: '税込の請求額の合計' }],
    contractKw: ['契約電力', { unit: 'kW', ph: '例 300', help: '請求書に記載。入れると基本料金と従量料金を分けて計算します' }],
    voltage: ['受電の種類', { select: VOLT }],
    pattern: ['稼働時間帯', { select: J.PATTERN_OPTIONS.map(p => [p.key, p.label]), w2: 1, help: '発電する昼間にどれだけ電気を使うかの目安になります' }],
    baseRate: ['基本料金単価（わかれば）', { unit: '円/kW・月', help: '空欄なら係数設定の値を使います' }],
    roofType: ['屋根の種類', { select: ['', ...ROOFS] }],
    roofArea: ['設置できそうな屋根面積', { unit: '㎡', req: 1, ph: '例 1500', help: '図面か航空写真でおおよそ。影になる部分は除く' }],
    roofAge: ['築年数', { unit: '年' }],
    roofCond: ['屋根の状態', { select: ROOF_COND }],
    pvKw: ['太陽光の容量（指定する場合）', { unit: 'kW', help: '空欄なら屋根面積と使用量から自動で決めます', w2: 1 }],
    acUnits: ['業務用エアコンの室外機の台数', { unit: '台', req: 1, help: 'Ai-Gliesを含む組み合わせの計算に必要' }],
    acShare: ['空調が電力に占める割合', { unit: '%', help: '空欄なら係数設定の標準値' }],
    aiDemandKw: ['デマンド削減の見込み（指定する場合）', { unit: 'kW', w2: 1, help: '空欄なら台数から計算（係数設定）' }],
    issues: ['いまのお困りごと・課題', { chips: ISSUES }],
    trigger: ['検討のきっかけ', { w2: 1, ph: '例：電気代が前年より2割上がった、屋根の改修を検討中' }],
    wantTiming: ['希望する導入時期', { select: TIMING }],
    decisionFlow: ['社内の検討体制・決裁の流れ', { area: 1, w2: 1, ph: '例：総務で比較 → 役員会（毎月第2週）で決定' }],
    emissionReq: ['取引先からの排出量の要請', { select: YNU }],
    subsidyIntent: ['補助金を使う意向', { select: SUB_INT }],
    subsidy: ['補助金・税制の想定額（わかる場合）', { unit: '円', w2: 1, help: '太陽光を含む組み合わせの初期費用から差し引きます（購入・PPAの場合）。適用要件は個別に確認' }],
    wantMethod: ['お客様の希望する導入方式', { select: WANT_METHOD }],
    recMethod: ['推奨する方式', { select: REC_METHOD }],
    recReason: ['推奨の理由', { area: 1, w2: 1 }],
    compQuote: ['他社の見積り・提案', { select: YNU }],
    compKw: ['他社の容量', { unit: 'kW' }],
    compPrice: ['他社の金額', { unit: '円', w2: 1 }],
    interests: ['ご関心のある内容', { chips: INTERESTS }],
    customerNote: ['お客様へのコメント（概算書に載ります）', { area: 1, w2: 1 }],
    docs: ['ご用意いただく資料（受け取ったらチェック）', { docs: 1 }],
    docSend: ['資料の送付方法', { select: DOC_SEND }],
    surveyDate: ['現地調査の日程', { type: 'date' }],
    quoteMeetDate: ['お見積りを提示するWeb面談の日程', { type: 'date' }],
    memo: ['社内メモ（お客様には表示されません）', { area: 1, w2: 1, internal: 1 }],
    unknown: ['聞き取れなかった項目（次回の宿題）', { chips: UNKNOWN }],
    homework: ['次回までの宿題・確認事項', { area: 1, w2: 1 }],
  };

  const F = (k, label, o = {}) => {
    const req = o.req ? '<span class="req">概算に必須</span>' : '';
    const cls = 'f' + (o.w2 || o.chips || o.docs ? ' w2' : '') + (o.internal ? ' hide-share' : '');
    let input;
    if (o.chips) input = `<div class="chips">${o.chips.map(v => `<label><input type="checkbox" data-arr="${k}" value="${esc(v)}">${esc(v)}</label>`).join('')}</div>`;
    else if (o.docs) input = `<div class="checks">${DOCS.map(([d, l]) => `<label><input type="checkbox" data-doc="${d}">${esc(l)}</label>`).join('')}</div>`;
    else if (o.select) input = `<select data-f="${k}">${o.select.map(v => Array.isArray(v) ? `<option value="${v[0]}">${esc(v[1])}</option>` : `<option>${esc(v)}</option>`).join('')}</select>`;
    else if (o.area) input = `<textarea data-f="${k}" placeholder="${esc(o.ph || '')}"></textarea>`;
    else if (o.unit) input = `<div class="u"><input data-f="${k}" inputmode="decimal" placeholder="${esc(o.ph || '')}"><span>${esc(o.unit)}</span></div>`;
    else input = `<input data-f="${k}" type="${o.type || 'text'}" placeholder="${esc(o.ph || '')}">`;
    return `<div class="${cls}"><label>${esc(label)}${req}</label>${input}${o.help ? `<small>${o.help}</small>` : ''}</div>`;
  };
  const FX = k => F(k, FIELDS[k][0], FIELDS[k][1]);
  const FS = (...ks) => `<div class="fs">${ks.filter(Boolean).map(FX).join('')}</div>`;
  const DEF_VAL = { pattern: 'weekday', voltage: '不明', roofCond: '不明' };
  const hasVal = (c, k) => { const v = c[k]; if (DEF_VAL[k] && v === DEF_VAL[k]) return false; if (k === 'docs') return Object.values(c.docs || {}).some(Boolean); return Array.isArray(v) ? v.length > 0 : !!String(v ?? '').trim(); };

  // ------------------------------------------------------------ 案件：進め方を選ぶ
  const MODES = {
    A: { name: '説明しながら聞く', sub: '提案モード', time: '45〜60分', desc: '章ごとに説明（図・文章）を出し、その話題の数字や状況をその場で聞きます。説明の量は「全文／要点だけ／閉じる」で切り替え。初回のWeb面談に。' },
    B: { name: '数字だけ聞く', sub: 'クイックモード', time: '15〜30分', desc: '説明は出さず、概算に必要な数字を上から順に聞きます。請求書を事前にもらっている、数字を重視するお客様に。' },
    C: { name: 'あとから記録', sub: '記録モード', time: '—', desc: '対面・電話・紹介で聞いてきた内容を後から入力します。わからない項目は「宿題」に。概算は次回のWeb面談で提示するか、概算書をメールで送ります。' },
  };
  const TYPES = [
    ['① 情報収集の段階（太陽光をよく知らない）', 'フォームの相談内容が漠然としている', 'A（全文）', '初回Web面談 45〜60分。結果は代表的な2〜3通りを中心に説明'],
    ['② 電気代に困っている・数字を重視（総務・経理）', '「いくら下がるか知りたい」', 'B ＋ 2章だけ説明', '請求書を事前にもらい、30分で概算まで'],
    ['③ 他社の見積りを持っている', '「他社でも見積りを取っている」', 'A（要点だけ）で3・4章を厚く', 'Ai-Glies・ポリウレアとの組み合わせで差別化。他社の容量・金額も聞く'],
    ['④ 屋根の傷み・雨漏りが気になる', '屋根の相談から始まる', 'A（3章から始める）', 'ポリウレアを入口に、太陽光との一体施工の概算へ'],
    ['⑤ 社長・決裁者が同席', '参加者に決裁者がいる', 'A（要点だけ）＋5・6章', '取引先からの要請・投資回収・導入方式を厚く'],
    ['⑥ 対面・紹介・電話で話を聞いてきた', '営業が訪問先で聞いた', 'C', '後入力 → 概算書をメール → 見積り前のWeb面談で説明'],
    ['⑦ 2回目の面談（正式見積りの提示）', '現地調査が済んでいる', '7章（概算結果）＋正式見積書', '概算からの差（容量・単価・工法）を説明'],
  ];

  function viewStart(c) {
    $app.className = '';
    $app.innerHTML = `
      <div class="case-head"><a class="btn sm" href="#/">← 一覧</a><h1>進め方を選ぶ</h1></div>
      <p class="note" style="margin-top:-6px">どれを選んでも<b>同じ案件</b>に記録され、<b>同じ概算</b>が出ます。面談の途中でも上部のボタンで切り替えられます。</p>
      <div class="mpick">${Object.entries(MODES).map(([k, m]) => `<button class="mcard" data-pick="${k}"><span class="mk">${k}</span><b>${m.name}</b><small class="mini">${m.sub}・目安 ${m.time}</small><span>${m.desc}</span></button>`).join('')}</div>
      <div class="card"><h2>お客様のタイプ別の使い分け</h2><div class="tscroll"><table class="mtbl"><thead><tr><th>お客様のタイプ</th><th>見分け方</th><th>使うモード</th><th>面談の組み立て</th></tr></thead><tbody>
        ${TYPES.map(r => `<tr>${r.map((v, i) => `<td>${i === 2 ? '<b>' + esc(v) + '</b>' : esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
    $app.querySelectorAll('[data-pick]').forEach(b => b.onclick = async () => {
      c.mode = b.dataset.pick;
      if (c.mode === 'C' && c.channel === 'Web面談') c.channel = '対面（口頭で聞き取り）';
      await Store.save(c); renderCase(c);
    });
  }

  // ------------------------------------------------------------ 案件：画面
  async function viewCase(id) {
    setNav('');
    const c = await Store.get(id);
    if (!c) { $app.innerHTML = '<div class="card empty">案件が見つかりません。<a href="#/">一覧へ戻る</a></div>'; return; }
    if (c.mode === undefined) c.mode = 'B';   // モード導入前の案件
    renderCase(c);
  }

  function renderCase(c) {
    if (!c.mode) return viewStart(c);
    const share = sessionStorage.getItem('share') === '1';
    $app.className = share ? 'share' : '';
    const head = `
      <div class="case-head">
        <a class="btn sm hide-share" href="#/">← 一覧</a>
        <h1 id="ttl"></h1>
        <select data-f="status" class="badge blue hide-share" style="padding:4px 10px">${STATUSES.map(s => `<option>${s}</option>`).join('')}</select>
        <span class="saved hide-share" id="saved"></span>
        <span class="sp"></span>
        <div class="seg hide-share" title="進め方の切り替え">${Object.entries(MODES).map(([k, m]) => `<button data-mode="${k}" class="${c.mode === k ? 'on' : ''}">${k} ${m.name}</button>`).join('')}</div>
        <button class="btn sm hide-share" id="bShow" title="説明と概算結果だけを別のウィンドウに出します。Zoom ではそのウィンドウだけを共有">🖥 プレゼン用の画面</button>
        <button class="btn sm" id="bShare">${share ? '社内表示に戻す' : '画面共有モード'}</button>
        <a class="btn sm pri" href="#/p/${c.id}">お客様用の概算書（PDF）</a>
        <button class="btn sm hide-share" id="bDup">複製</button>
        <button class="btn sm danger hide-share" id="bDel">削除</button>
      </div>
      ${share ? '<div class="alert info no-print">画面共有モード：社内向けの項目（ステータス・社内メモ・聞き方の例など）を隠しています。</div>' : ''}`;
    $app.innerHTML = head + (c.mode === 'A' ? bodyA(c) : bodyBC(c));
    bindCase(c);
    drawRes(c); drawMini(c);
    broadcast(c);
  }

  function bodyBC(c) {
    const C = c.mode === 'C';
    return `
      ${C ? '<div class="alert info">記録モード：対面・電話などで聞いた内容を入力します。わからなかった項目は下の「宿題」にチェックしておくと、次回の面談で確認できます。</div>' : ''}
      <div class="grid">
        <div class="form">
          ${C ? `<div class="card"><h2><span class="no">★</span>聞き取りの記録</h2>${FS('channel', 'meetDate', 'staff', 'unknown', 'homework')}</div>` : ''}
          <div class="card"><h2><span class="no">1</span>お客様の情報</h2>${FS('company', 'person', 'building', 'tel', 'email', 'address')}</div>
          ${C ? '' : `<div class="card internal"><h2><span class="no">2</span>社内管理</h2>${FS('channel', 'staff', 'meetDate', 'nextDate')}</div>`}
          <div class="card"><h2><span class="no">3</span>電気の使い方<span class="mini" style="font-weight:400">（電気料金請求書から）</span></h2>${FS('annualKwh', 'annualBill', 'contractKw', 'voltage', 'pattern', 'baseRate')}</div>
          <div class="card"><h2><span class="no">4</span>屋根・建物</h2>${FS('roofType', 'roofArea', 'roofAge', 'roofCond', 'pvKw')}</div>
          <div class="card"><h2><span class="no">5</span>空調（Ai-Glies）</h2>${FS('acUnits', 'acShare', 'aiDemandKw')}</div>
          <div class="card"><h2><span class="no">6</span>ご検討の状況</h2>${FS('issues', 'trigger', 'attendees', 'decider', 'wantTiming', 'decisionFlow', 'emissionReq', 'subsidyIntent', 'wantMethod', 'compQuote', 'compKw', 'compPrice', 'recMethod', 'recReason')}</div>
          <div class="card"><h2><span class="no">7</span>ご関心・補助金</h2>${FS('interests', 'subsidy', 'customerNote')}</div>
          <div class="card"><h2><span class="no">8</span>正式なお見積りに向けて</h2>${FS('docs', 'docSend', 'surveyDate', 'quoteMeetDate', C ? 'nextDate' : null)}</div>
          <div class="card internal"><h2><span class="no">9</span>社内メモ</h2>${FX('memo')}</div>
        </div>
        <div class="res" id="res"></div>
      </div>`;
  }

  // 説明の量：全体の既定（sessionStorage 'lv'）＋ 章ごとの上書き（'lv_章キー'）
  const LV = { full: '全文', pts: '要点だけ', off: '閉じる' };
  const lvOf = k => sessionStorage.getItem('lv_' + k) || sessionStorage.getItem('lv') || 'full';

  function bodyA(c) {
    const chs = window.JChapters;
    const i = Math.max(0, Math.min(+c.chapter || 0, chs.length - 1));
    const ch = chs[i], lv = lvOf(ch.key), gl = sessionStorage.getItem('lv') || 'full';
    const done = x => x.result ? false : x.fields.some(k => hasVal(c, k));
    const coach = `<div class="coach hide-share"><b>聞き方の例</b><ul>${ch.ask.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
      <details><summary>よくある質問と答え</summary><dl>${ch.faq.map(([q, a]) => `<dt>Q. ${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl></details></div>`;
    const expl = `
      <div class="card expl">
        <div class="row" style="margin-bottom:6px"><h2 style="margin:0"><span class="no">${ch.no}</span>${esc(ch.title)}<span class="mini" style="font-weight:400">目安 ${ch.min}${ch.optional ? '・必要なお客様だけ' : ''}</span></h2><span class="sp"></span>
          <div class="seg sm">${Object.entries(LV).map(([k, l]) => `<button data-lvch="${k}" class="${lv === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        ${lv === 'off' ? '' : `<p class="lead">${esc(ch.lead)}</p>`}
        ${lv === 'full' ? `<div class="body">${ch.full}</div>` : lv === 'pts' ? `<ul class="pts">${ch.pts.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
        ${lv === 'off' ? '' : coach}
      </div>`;
    const ask = `<div class="card"><h2>✏️ この章で聞くこと</h2>${FS(...ch.fields)}</div>`;
    const pager = `<div class="pager">${i > 0 ? `<button class="btn" data-ch="${i - 1}">← ${esc(chs[i - 1].title)}</button>` : ''}<span class="sp"></span>${i < chs.length - 1 ? `<button class="btn pri" data-ch="${i + 1}">${esc(chs[i + 1].title)} →</button>` : ''}</div>`;
    return `
      <div class="chapnav">${chs.map((x, j) => `<button data-ch="${j}" class="${j === i ? 'on' : ''} ${done(x) ? 'done' : ''}"><span>${x.no}</span>${esc(x.title)}</button>`).join('')}</div>
      <div class="explbar hide-share"><span class="mini">説明の量（全章）</span><div class="seg sm">${Object.entries(LV).map(([k, l]) => `<button data-lv="${k}" class="${gl === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <span class="mini">章ごとにも切り替えられます。お客様の関心に合わせて、説明を省いて数字だけ聞くこともできます。</span></div>
      ${ch.result
        ? `${expl}<div class="res wide" id="res"></div>${ask}`
        : `<div class="agrid ${lv === 'off' ? 'noexpl' : ''}">${expl}<div class="side">${ask}<div id="mini"></div></div></div>`}
      ${pager}`;
  }

  function bindCase(c) {
    $app.querySelectorAll('[data-f]').forEach(el => { el.value = c[el.dataset.f] ?? ''; });
    $app.querySelectorAll('[data-arr]').forEach(el => { el.checked = (c[el.dataset.arr] || []).includes(el.value); });
    $app.querySelectorAll('[data-doc]').forEach(el => { el.checked = !!(c.docs || {})[el.dataset.doc]; });
    const ttl = () => { const t = document.getElementById('ttl'); if (t) t.textContent = c.company || '（会社名未入力）'; };
    ttl();
    let timer = null;
    const saved = document.getElementById('saved');
    const doSave = () => { clearTimeout(timer); saved.textContent = '保存中…'; timer = setTimeout(async () => { await Store.save(c); saved.textContent = '保存しました ' + new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }); }, 500); };
    const saveNow = () => { clearTimeout(timer); return Store.save(c); };
    $app.oninput = e => {
      const t = e.target;
      if (t.dataset.f) { c[t.dataset.f] = t.value; if (t.dataset.f === 'company') ttl(); }
      else if (t.dataset.arr) { const k = t.dataset.arr; const s = new Set(c[k] || []); t.checked ? s.add(t.value) : s.delete(t.value); c[k] = [...s]; }
      else if (t.dataset.doc) { c.docs = c.docs || {}; c.docs[t.dataset.doc] = t.checked; }
      else return;
      drawRes(c); drawMini(c); doSave();
    };
    $app.onclick = async e => {
      const b = e.target.closest('button,[data-combo]'); if (!b) return;
      const d = b.dataset;
      if (d.mode) { c.mode = d.mode; await saveNow(); renderCase(c); }
      else if (d.ch !== undefined) { c.chapter = +d.ch; await saveNow(); renderCase(c); window.scrollTo(0, 0); }
      else if (d.lv) { sessionStorage.setItem('lv', d.lv); window.JChapters.forEach(x => sessionStorage.removeItem('lv_' + x.key)); renderCase(c); }
      else if (d.lvch) { const ch = window.JChapters[+c.chapter || 0]; sessionStorage.setItem('lv_' + ch.key, d.lvch); renderCase(c); }
      else if (d.copy) { const el = document.getElementById(d.copy); try { await navigator.clipboard.writeText(el.textContent); b.textContent = 'コピーしました'; } catch (err) { alert('コピーできませんでした。文章を選択してコピーしてください'); } }
      else if (d.meth) { c.selMethod = d.meth; drawRes(c); doSave(); }
      else if (d.combo) { c.selCombo = d.combo; drawRes(c); doSave(); }
      else if (d.cres) { sessionStorage.setItem('cres', '1'); drawRes(c); }
      else if (d.x) { copyText(d.x === 'tsv' ? tsvSummary(c) : textSummary(c), b); }
      else if (d.goResult) { c.chapter = window.JChapters.findIndex(x => x.result); await saveNow(); renderCase(c); window.scrollTo(0, 0); }
    };
    document.getElementById('bShow').onclick = () => openShow(c);
    document.getElementById('bShare').onclick = () => { sessionStorage.setItem('share', sessionStorage.getItem('share') === '1' ? '0' : '1'); renderCase(c); };
    document.getElementById('bDup').onclick = async () => { const d = newCase({ ...c, id: uid(), createdAt: new Date().toISOString(), company: c.company + '（複製）' }); await Store.save(d); location.hash = '#/c/' + d.id; };
    document.getElementById('bDel').onclick = async () => { if (confirm('「' + (c.company || '会社名未入力') + '」を削除します。元に戻せません。よろしいですか？')) { await Store.del(c.id); location.hash = '#/'; } };
  }

  // 提案モードの右側：小さな概算（全章で常に見える）
  function drawMini(c) {
    const el = document.getElementById('mini'); if (!el) return;
    const r = J.calc(c, SETTINGS);
    if (!r.ready) { el.innerHTML = `<div class="card minires"><h2>概算（途中経過）</h2><p class="note" style="margin:0">年間の使用電力量と電気料金を入れると、ここに組み合わせごとの削減額が出ます（2章）。</p></div>`; return; }
    const mx = Math.max(...r.combos.map(x => x.available ? x.std.save : 0), 1);
    el.innerHTML = `<div class="card minires"><h2>概算（途中経過）<span class="sp"></span><button class="btn sm" data-go-result="1">概算結果へ</button></h2>
      ${r.combos.map(x => x.available
        ? `<div class="mr"><span>${dots(x)}${esc(x.name)}</span><b>${man0(x.std.save)}万円/年</b><div class="bar"><i style="width:${(x.std.save / mx * 100).toFixed(0)}%"></i></div></div>`
        : `<div class="mr na"><span>${dots(x)}${esc(x.name)}</span><small>${x.pv && !r.pvKw ? '屋根面積が必要' : '室外機の台数が必要'}</small></div>`).join('')}
      <p class="note" style="margin:6px 0 0">年間の電気料金の削減額（標準ケース）。初期費用・回収は「概算結果」で。</p></div>`;
  }

  function drawRes(c) {
    if (!document.body.classList.contains('showmode')) broadcast(c);
    const el = document.getElementById('res'); if (!el) return;
    const r = J.calc(c, SETTINGS);
    if (c.mode === 'C' && sessionStorage.getItem('cres') !== '1') {
      el.innerHTML = `<div class="card"><h2>概算の結果</h2><p class="note">記録モードでは、結果はすぐに表示しません（お客様には次回のWeb面談で提示するか、概算書をメールでお送りします）。</p>
        <button class="btn" data-cres="1">概算を表示する</button></div>`;
      return;
    }
    if (!r.ready) {
      el.innerHTML = `<div class="card"><h2>概算の結果</h2><div class="alert info">次の項目を入れると、組み合わせごとの概算がここに出ます：<b>${r.missing.join('、')}</b></div>
        <p class="note">屋根面積を入れると太陽光、室外機の台数を入れると Ai-Glies の組み合わせも計算されます。</p></div>`;
      return;
    }
    const sel = r.combos.find(x => x.key === c.selCombo && x.available) || r.combos.filter(x => x.available).slice(-1)[0] || r.combos[0];
    const maxSave = Math.max(...r.combos.map(x => x.available ? x.std.save : 0), 1);
    const temp = r.tempKeys.length;
    const s = sel.std;
    const meth = METHOD_LABEL[c.selMethod] ? c.selMethod : 'buy';
    const SV = k => J.num(SETTINGS[k].value);
    const naRow = (x, cols) => `<tr class="na"><td>${dots(x)}${esc(x.name)}</td><td colspan="${cols}" style="text-align:left"><small>${x.pv && !r.pvKw ? '屋根面積を入れると計算します' : '室外機の台数を入れると計算します'}</small></td></tr>`;
    const nameCell = x => `<td>${dots(x)}${esc(x.name)}<div class="bar"><i style="width:${(x.std.save / maxSave * 100).toFixed(0)}%"></i></div></td>`;
    let thead, rows, mnote;
    if (meth === 'buy') {
      thead = `<th>組み合わせ</th><th>電気料金の削減<br>（年）</th><th>初期費用</th><th class="hide-sm">ランニング<br>（年）</th><th>回収</th><th class="hide-sm">${r.years}年の累計効果</th>`;
      rows = r.combos.map(x => {
        if (!x.available) return naRow(x, 5);
        const t = x.std;
        return `<tr data-combo="${x.key}" class="${x.key === sel.key ? 'sel' : ''}">${nameCell(x)}
          <td><b>${man0(t.save)}</b>万円${x.low ? `<small>幅 ${man0(x.low.save)}〜${man0(x.high.save)}</small>` : ''}</td>
          <td>${range(t.initLow, t.initHigh)}万円</td><td class="hide-sm">${man0(t.running)}万円</td>
          <td>${yrs(t.paybackLow, t.paybackHigh)}</td><td class="hide-sm">${range(t.cumLow, t.cumHigh)}万円</td></tr>`;
      }).join('');
      mnote = '購入（自己所有）：初期費用・回収・累計は施工単価の幅で表示。補助金の想定額を入れた場合は初期費用から差し引いています。';
    } else if (meth === 'ppa') {
      thead = `<th>組み合わせ</th><th>実質の効果<br>（1年目）</th><th>PPAへの支払い<br>（年）</th><th>初期費用<br>（購入する部分）</th><th class="hide-sm">回収</th><th>${r.years}年の累計効果</th>`;
      rows = r.combos.map(x => {
        if (!x.available) return naRow(x, 5);
        const m = x.methods.ppa;
        if (!m) return `<tr class="na"><td>${dots(x)}${esc(x.name)}</td><td colspan="5" style="text-align:left"><small>PPA は太陽光を含む組み合わせが対象です</small></td></tr>`;
        return `<tr data-combo="${x.key}" class="${x.key === sel.key ? 'sel' : ''}">${nameCell(x)}
          <td><b>${man0(m.net1)}</b>万円</td><td>${man0(m.pay)}万円</td><td>${m.init[1] ? range(m.init[0], m.init[1]) + '万円' : '0円'}</td>
          <td class="hide-sm">${m.init[1] ? yrs(m.payback[0], m.payback[1]) : '—'}</td><td>${range(m.cum[0], m.cum[1])}万円</td></tr>`;
      }).join('');
      mnote = `PPA：太陽光の部分だけが対象（初期費用0・保守とパワコン交換は事業者）。PPA単価 ${SV('ppaPrice')}円/kWh・契約${SV('ppaYears')}年で計算（今の電力量単価 ${r.energyPrice.toFixed(1)}円/kWh との差が削減分）。契約終了後は無償譲渡・自社保守の想定。Ai-Glies・ポリウレアは購入。単価は事業者の提示で変わります。`;
    } else {
      thead = `<th>組み合わせ</th><th>実質の効果<br>（1年目）</th><th>リース料<br>（月額）</th><th>初期費用</th><th class="hide-sm">リース期間</th><th>${r.years}年の累計効果</th>`;
      rows = r.combos.map(x => {
        if (!x.available) return naRow(x, 5);
        const m = x.methods.lease;
        return `<tr data-combo="${x.key}" class="${x.key === sel.key ? 'sel' : ''}">${nameCell(x)}
          <td><b>${man0(m.net1)}</b>万円</td><td>${man(m.monthly)}万円</td><td>0円</td><td class="hide-sm">${m.years}年</td><td>${man0(m.cum[0])}万円</td></tr>`;
      }).join('');
      mnote = `リース：設備一式が対象（初期費用0）。月額＝設備費の中央値×${SV('leaseRate')}%、期間${SV('leaseYears')}年、終了後は再リース料（月額の${SV('releaseMonths')}か月分/年）で計算。補助金は使わない前提、保守は自社。料率はリース会社・信用力で変わります。`;
    }
    const mt = sel.methods;
    const mrow = (k, m) => !m ? `<tr class="na"><td>${METHOD_LABEL[k]}</td><td colspan="3" style="text-align:left"><small>太陽光を含む組み合わせが対象</small></td></tr>`
      : `<tr class="${k === meth ? 'sel' : ''}"><td>${METHOD_LABEL[k]}</td><td>${m.init[1] ? range(m.init[0], m.init[1]) + '万円' : '0円'}</td><td>${man0(m.net1)}万円</td><td>${range(m.cum[0], m.cum[1])}万円</td></tr>`;
    el.innerHTML = `
      <div class="card">
        <div class="row" style="margin-bottom:10px"><h2 style="margin:0">概算の結果</h2><span class="sp"></span><span class="badge">現在の電気料金 ${man0(J.num(c.annualBill))}万円/年</span></div>
        <div class="row hide-share copyrow"><span class="mini">別の書式へ</span><button class="btn sm" data-x="tsv" title="Excel にそのまま貼り付けられる形（金額は万円・範囲は2列）">📋 表をコピー（Excel用）</button><button class="btn sm" data-x="text" title="メールや Word に貼れる文章">📝 文章でコピー</button><a class="btn sm" href="#/p/${c.id}">📄 PDF（概算書）</a></div>
        ${temp ? `<div class="alert warn hide-share">係数・単価のうち <b>${temp}項目</b> が仮置き・未確認の値です（<a href="#/settings">設定を開く</a>）。J・システムの実際の単価に差し替えると精度が上がります。</div>` : ''}
        ${r.warn.map(w => `<div class="alert warn">${esc(w)}</div>`).join('')}
        <div class="row" style="margin-bottom:6px"><span class="mini">導入方式</span><div class="seg">${Object.entries(METHOD_LABEL).map(([k, l]) => `<button data-meth="${k}" class="${k === meth ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="tscroll"><table class="cmp"><thead><tr>${thead}</tr></thead><tbody>${rows}</tbody></table></div>
        <p class="note" style="margin:8px 0 0">行をクリックすると内訳が出ます。金額は「万円」。${mnote}${meth === 'buy' ? ' Ai-Glies を含む行の「幅」は効果の保守〜高効果（提案資料の想定：空調削減5〜15%、デマンド削減を標準の0.5〜1.5倍）。' : ''}</p>
      </div>
      <div class="card">
        <h2>${dots(sel)}${esc(sel.name)} の内訳</h2>
        <div class="kpi">
          <div><small>電気料金の削減</small><b>${man0(s.save)}万円/年</b></div>
          <div><small>導入後の電気料金（目安）</small><b>${man0(s.billAfter)}万円/年</b></div>
          <div><small>CO₂削減</small><b>${n0(s.co2)} t/年</b></div>
        </div>
        <dl class="bd">
          ${sel.pv ? `<dt>太陽光 ${r.pvKw.toLocaleString('ja-JP')}kW（${esc(r.pvKwReason)}）</dt><dd>発電 ${n0(s.gen / 1000)}MWh／自家消費 ${n0(s.self / 1000)}MWh</dd>
            <dt>　太陽光の自家消費による削減</dt><dd>${man(s.savePv)}万円</dd>` : ''}
          ${sel.ai ? `<dt>Ai-Glies 室外機${r.units}台：空調の使用量削減 ${n0(s.aiKwh / 1000)}MWh</dt><dd>${man(s.saveAiUse)}万円</dd>
            <dt>Ai-Glies：デマンド削減 ${s.aiDemand.toFixed(1)}kW（基本料金）</dt><dd>${man(s.saveAiDem)}万円</dd>` : ''}
          <dt class="tot">年間の削減額</dt><dd class="tot">${man(s.save)}万円</dd>
          <dt>初期費用（施工単価の幅）</dt><dd>${range(s.initLow, s.initHigh)}万円</dd>
          ${s.subsidy ? `<dt>補助金・税制（想定）</dt><dd>−${man0(s.subsidy)}万円</dd>` : ''}
          <dt>ランニング（保守・通信など）</dt><dd>${man(s.running)}万円/年</dd>
          ${s.pcs ? `<dt>パワコン交換（${SV('pcsYear')}年目ごろ）</dt><dd>${man0(s.pcs)}万円</dd>` : ''}
          <dt class="tot">投資回収（購入の場合）</dt><dd class="tot">${yrs(s.paybackLow, s.paybackHigh)}</dd>
          <dt class="tot">${r.years}年の累計効果（購入の場合）</dt><dd class="tot">${range(s.cumLow, s.cumHigh)}万円</dd>
          ${s.reinstallAvoid ? `<dt>（参考）屋根改修時に避けられる可能性がある脱着・再設置費</dt><dd>${man0(s.reinstallAvoid)}万円</dd>` : ''}
        </dl>
        <h3 class="sub">導入方式の比較</h3>
        <div class="tscroll"><table class="cmp mcmp"><thead><tr><th>方式</th><th>初期費用</th><th>実質の効果（1年目）</th><th>${r.years}年の累計効果</th></tr></thead><tbody>
          ${mrow('buy', mt.buy)}${mrow('ppa', mt.ppa)}${mrow('lease', mt.lease)}</tbody></table></div>
        <p class="note" style="margin:6px 0 0">実質の効果＝電気料金の削減 −（ランニング・PPAへの支払い・リース料）。PPA・リースの条件は事業者・契約で変わります。環境価値（J-クレジット等）の帰属は契約で確認が必要です。</p>
        <p class="note hide-share" style="margin:10px 0 0">計算に使った値：電力量単価 ${r.energyPrice.toFixed(1)}円/kWh${r.baseAnnual ? `（基本料金 ${man0(r.baseAnnual)}万円/年を除く）` : '（平均単価）'}・昼間の使用割合 ${(r.dayShare * 100).toFixed(0)}%・空調比率 ${(r.acShare * 100).toFixed(0)}%・屋根上限 ${r.kwByRoof.toFixed(0)}kW／使い切れる容量 ${r.kwByDemand.toFixed(0)}kW</p>
      </div>
      <div class="alert info">この結果は請求書とヒアリングをもとにした<b>概算</b>です。正式なお見積りは、30分値データと現地調査（屋根の状態・荷重・受電設備）を確認したうえで、別の日程でご提示します。</div>`;
  }
  const dots = x => (x.pv ? '<span class="dot d-pv"></span>' : '') + (x.ai ? '<span class="dot d-ai"></span>' : '') + (x.pu ? '<span class="dot d-pu"></span>' : '');

  // ------------------------------------------------------------ お客様用の概算書
  async function viewPaper(id) {
    setNav('');
    $app.className = '';
    const c = await Store.get(id);
    if (!c) { $app.innerHTML = '<div class="card empty">案件が見つかりません</div>'; return; }
    const r = J.calc(c, SETTINGS);
    const patLabel = (J.PATTERN_OPTIONS.find(p => p.key === c.pattern) || {}).label || '';
    const rows = r.ready ? r.combos.filter(x => x.available) : [];
    const sel = rows.find(x => x.key === c.selCombo) || rows.slice(-1)[0];
    const SV = k => J.num(SETTINGS[k].value);
    const mrow = (k, m) => !m ? `<tr><td>${METHOD_LABEL[k]}</td><td colspan="3" style="text-align:left" class="fine">太陽光を含む組み合わせが対象</td></tr>`
      : `<tr class="${k === (c.selMethod || 'buy') ? 'hl' : ''}"><td>${{ buy: '購入（自己所有）', ppa: 'オンサイトPPA', lease: 'リース' }[k]}</td><td>${m.init[1] ? range(m.init[0], m.init[1]) : '0'}</td><td>${man0(m.net1)}</td><td>${range(m.cum[0], m.cum[1])}</td></tr>`;
    $app.innerHTML = `
      <div class="print-bar"><a class="btn sm" href="#/c/${c.id}">← 入力に戻る</a><span class="sp"></span><button class="btn sm" id="pTsv">📋 表をコピー（Excel用）</button><button class="btn sm" id="pText">📝 文章でコピー</button><button class="btn sm pri" onclick="print()">印刷・PDFで保存</button></div>
      <div class="paper">
        <div class="ph"><div><p class="to">${esc(c.company || '')} 御中</p><h1>太陽光・省エネ設備 概算のご提案</h1></div>
          <div style="text-align:right"><img src="logo.png" alt="J・SYSTEM"><div class="fine" style="margin-top:6px">${fmtDate(c.meetDate) || fmtDate(today())}<br>J・システム株式会社${c.staff ? '<br>担当 ' + esc(c.staff) : ''}</div></div></div>
        ${r.ready && r.tempKeys.length ? '<div class="wm">試作版：単価に仮の値を含みます（J・システムの単価に差し替え前）</div>' : ''}
        ${!r.ready ? '<p>電気の使用量と電気料金を入力すると、概算書を作成できます。</p>' : `
        <h3>前提とした条件</h3>
        <table class="cond"><tbody>
          <tr><th>年間の使用電力量</th><td>${n0(J.num(c.annualKwh))} kWh</td><th>年間の電気料金</th><td>${man0(J.num(c.annualBill))} 万円</td></tr>
          <tr><th>契約電力</th><td>${c.contractKw ? n0(J.num(c.contractKw)) + ' kW' : '—'}</td><th>稼働時間帯</th><td>${esc(patLabel)}</td></tr>
          <tr><th>屋根（設置想定面積）</th><td>${esc(c.roofType || '')} ${c.roofArea ? n0(J.num(c.roofArea)) + ' ㎡' : '—'}</td><th>太陽光の容量（想定）</th><td>${r.pvKw ? r.pvKw.toLocaleString('ja-JP') + ' kW' : '—'}</td></tr>
          <tr><th>空調（室外機）</th><td>${c.acUnits ? esc(c.acUnits) + ' 台' : '—'}</td><th>補助金・税制（想定）</th><td>${c.subsidy ? man0(J.num(c.subsidy)) + ' 万円' : '個別に確認'}</td></tr>
        </tbody></table>
        <h3>組み合わせごとの概算（購入の場合・金額は万円）</h3>
        <table class="cmpt"><thead><tr><th>組み合わせ</th><th>電気料金の削減<br>（年）</th><th>初期費用</th><th>ランニング<br>（年）</th><th>投資回収<br>（年）</th><th>${r.years}年の<br>累計効果</th><th>CO₂削減<br>（t/年）</th></tr></thead><tbody>
          ${rows.map(x => { const t = x.std; return `<tr class="${sel && x.key === sel.key ? 'hl' : ''}"><td>${esc(x.name)}</td><td><b>${man0(t.save)}</b>${x.low ? `<br><span class="fine">${man0(x.low.save)}〜${man0(x.high.save)}</span>` : ''}</td><td>${range(t.initLow, t.initHigh)}</td><td>${man0(t.running)}</td><td>${yrs(t.paybackLow, t.paybackHigh).replace('年', '')}</td><td>${range(t.cumLow, t.cumHigh)}</td><td>${n0(t.co2)}</td></tr>`; }).join('')}
        </tbody></table>
        ${sel ? `<h3>導入方式の比較（${esc(sel.name)}・金額は万円）</h3>
        <table class="cmpt"><thead><tr><th>導入方式</th><th>初期費用</th><th>実質の効果（1年目）</th><th>${r.years}年の累計効果</th></tr></thead><tbody>
          ${mrow('buy', sel.methods.buy)}${mrow('ppa', sel.methods.ppa)}${mrow('lease', sel.methods.lease)}</tbody></table>
        <p class="fine" style="margin:-8px 0 8px">実質の効果＝電気料金の削減 −（保守等・PPAへの支払い・リース料）。PPAは太陽光部分のみ（単価 ${SV('ppaPrice')}円/kWh・${SV('ppaYears')}年の想定）、リースは設備一式（月額料率 ${SV('leaseRate')}%・${SV('leaseYears')}年の想定）。条件は事業者・契約により異なり、環境価値の帰属は契約で確認が必要です。</p>` : ''}
        ${c.customerNote ? `<h3>担当より</h3><p style="font-size:13px;margin:0 0 10px;white-space:pre-wrap">${esc(c.customerNote)}</p>` : ''}
        <h3>正式なお見積りまでの流れ</h3>
        <div class="steps"><div><b>STEP 1</b>資料のご送付<br>${[['bill', '請求書'], ['demand30', '30分値'], ['drawing', '図面']].map(([k, l]) => ((c.docs || {})[k] ? '✓' : '□') + l).join(' ')}</div><div><b>STEP 2</b>現地調査<br>${c.surveyDate ? fmtDate(c.surveyDate) : '日程調整'}</div><div><b>STEP 3</b>詳細シミュレーション<br>30分値データで試算</div><div><b>STEP 4</b>お見積りのご提示<br>${c.quoteMeetDate ? fmtDate(c.quoteMeetDate) + ' Web面談' : 'Web面談でご説明'}</div></div>
        <p class="fine" style="margin:0 0 4px">ご用意いただきたい資料：${DOCS.map(d => esc(d[1])).join('／')}</p>
        <p class="fine">※ 本書は電気料金請求書とヒアリング内容をもとにした概算です。屋根の状態・荷重・受電設備・電力の使い方（30分値）により変わります。正式な金額は現地調査後のお見積りでご提示します。<br>
        ※ 初期費用・回収年数・累計効果は施工条件による幅を含みます。Ai-Glies を含む組み合わせの削減額の幅は、空調の使い方による効果の違いを示します。<br>
        ※ 補助金・税制の適用可否・公募状況は、ご提案時に最新の公式情報を確認します。</p>
        <p class="fine" style="margin-top:8px">J・システム株式会社　TEL 0120-79-5202（固定 0465-39-5202）</p>`}
      </div>`;
    document.getElementById('pTsv').onclick = e => copyText(tsvSummary(c), e.target);
    document.getElementById('pText').onclick = e => copyText(textSummary(c), e.target);
  }

  // ------------------------------------------------------------ 係数・単価の設定
  function viewSettings() {
    setNav('settings');
    $app.className = '';
    let lastG = '';
    const cnt = () => J.SETTINGS.filter(s => SETTINGS[s.key].status !== 'ok').length;
    $app.innerHTML = `
      <div class="row"><h1>係数・単価の設定</h1><span class="sp"></span><span class="badge warn" id="cnt"></span></div>
      <div class="alert info" style="margin-top:14px">概算の計算に使う値です。<b>「仮置き」</b>はこちらで置いた仮の値、<b>「提案資料の値」</b>はクライアント提供の提案資料（モデル店舗）から取った値です。J・システムの実際の単価・実績に差し替えて、「確認済み」にしてください。★印は特に差し替えが必要な項目です。</div>
      <table class="st"><thead><tr><th>項目</th><th style="width:150px">値</th><th style="width:90px">単位</th><th style="width:130px">状態</th><th>根拠・メモ</th></tr></thead><tbody>
      ${J.SETTINGS.map(s => {
        const v = SETTINGS[s.key]; const g = s.group !== lastG ? `<tr><td class="g" colspan="5">${esc(s.group)}</td></tr>` : ''; lastG = s.group;
        return g + `<tr><td>${esc(s.label)}</td><td><input data-s="${s.key}" data-p="value" value="${esc(v.value)}" inputmode="decimal"></td><td class="mini">${esc(s.unit)}</td>
          <td><select data-s="${s.key}" data-p="status">${Object.entries(STATUS_LABEL).map(([k, l]) => `<option value="${k}" ${v.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
          <td><textarea data-s="${s.key}" data-p="note">${esc(v.note || '')}</textarea></td></tr>`;
      }).join('')}</tbody></table>
      <div class="row" style="margin-top:14px"><span class="saved" id="saved"></span><span class="sp"></span><button class="btn sm danger" id="bReset">すべて初期値に戻す</button></div>`;
    const upd = () => { const n = cnt(); const b = document.getElementById('cnt'); b.textContent = n ? '未確認 ' + n + '項目' : 'すべて確認済み'; b.className = 'badge ' + (n ? 'warn' : 'ok'); };
    upd();
    let timer = null;
    $app.querySelectorAll('[data-s]').forEach(el => {
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
        SETTINGS[el.dataset.s][el.dataset.p] = el.value; upd();
        clearTimeout(timer); document.getElementById('saved').textContent = '保存中…';
        timer = setTimeout(async () => { await Store.saveSettings(SETTINGS); document.getElementById('saved').textContent = '保存しました'; }, 500);
      });
    });
    document.getElementById('bReset').onclick = async () => { if (confirm('係数・単価をすべて初期値に戻します。よろしいですか？')) { SETTINGS = J.defaults(); await Store.saveSettings(SETTINGS); viewSettings(); } };
  }

  // ------------------------------------------------------------ 使い方
  function viewHelp() {
    setNav('help');
    $app.className = '';
    $app.innerHTML = `
      <h1>使い方</h1>
      <div class="card" style="margin-top:16px"><h2>このツールの役割</h2>
        <p style="margin:0">お問い合わせ・ご紹介のあったお客様から電気料金と建物の情報を聞き取り、<b>その場で</b>「太陽光のみ」「Ai-Glies」「ポリウレア」の組み合わせごとに、電気料金がどれだけ下がるか、初期費用・ランニング・回収年数の概算を出します。正式なお見積りは、現地調査のあと別の日程でご提示します。</p></div>
      <div class="card"><h2>3つの進め方（どれでも同じ案件・同じ概算）</h2>
        <table class="mtbl"><tbody>
          <tr><td>A 説明しながら聞く</td><td>章ごとに説明（旧「商談用ページ」の文章と図）を出し、その話題の数字や状況をその場で聞く。説明の量は「全文／要点だけ／閉じる」を全章・章ごとに切り替え。「聞き方の例」「よくある質問」は社内向けで、画面共有モードでは隠れる</td></tr>
          <tr><td>B 数字だけ聞く</td><td>概算に必要な数字を上から順に入力。請求書を事前にもらっている場合など</td></tr>
          <tr><td>C あとから記録</td><td>対面・電話・紹介で聞いた内容を後入力。聞き取れなかった項目を「宿題」に。結果はボタンを押すまで表示しない</td></tr>
        </tbody></table>
        <p class="note" style="margin:0">面談の途中でも、案件の上部のボタンで A／B／C を切り替えられます。お客様のタイプ別の使い分けは、新しい案件を作るときの画面に載っています。</p></div>
      <div class="card"><h2>流れ</h2>
        <ol style="margin:0;padding-left:1.4em">
          <li><b>お問い合わせ</b>（LPのフォーム・電話・ご紹介）を受けたら「＋ 新しい案件」を作成し、進め方（A／B／C）を選ぶ</li>
          <li><b>Web面談（Zoom等）</b>で画面共有しながら入力。「画面共有モード」にすると社内向けの項目が隠れます</li>
          <li>概算結果で<b>組み合わせ（5通り）</b>と<b>導入方式（購入／PPA／リース）</b>を比べ、詳しく見たい行を選ぶ</li>
          <li><b>「お客様用の概算書（PDF）」</b>を保存してメールでお送りする（選んだ組み合わせと方式が強調されます）</li>
          <li>請求書・30分値・図面をいただき、<b>現地調査</b>の日程を決める（ステータスと日程を更新）</li>
          <li>正式なお見積りを<b>Web面談でご提示</b>する</li>
        </ol></div>
      <div class="card"><h2>入力の最低限</h2><p style="margin:0">年間の使用電力量・年間の電気料金（請求書）があれば計算が始まります。屋根面積を入れると太陽光、室外機の台数を入れると Ai-Glies を含む組み合わせが計算されます。</p></div>
      <div class="card"><h2>係数・単価</h2><p style="margin:0">施工単価や保守費、PPA の単価・リースの料率などは「係数・単価の設定」で変更できます。試作版では多くが仮の値です。J・システムの実際の単価に差し替えてからお客様にお出しください。</p></div>`;
  }

  // ------------------------------------------------------------ プレゼン用の画面（別ウィンドウ）
  // 入力する画面（手元）とは別のウィンドウに、説明と概算結果だけを大きく出す。Zoom ではこのウィンドウだけを共有する。
  // 2つのウィンドウは同じブラウザの BroadcastChannel でつながり、章・説明の量・入力・導入方式の切り替えに自動でついてくる。
  const BC = ('BroadcastChannel' in window) ? new BroadcastChannel('jsys-show') : null;
  let presenting = null;   // 手元の画面で開いている案件
  function broadcast(c) {
    presenting = c;
    if (!BC || !c || !c.mode) return;
    const chs = window.JChapters, ch = chs[Math.max(0, Math.min(+c.chapter || 0, chs.length - 1))];
    try { BC.postMessage({ type: 'state', id: c.id, c: JSON.parse(JSON.stringify(c)), lv: lvOf(ch.key) }); } catch (e) { }
  }
  if (BC) BC.onmessage = e => {
    const d = e.data || {};
    if (d.type === 'hello' && presenting && presenting.id === d.id) broadcast(presenting);
    if (d.type === 'state' && showing && showing.id === d.id) { showing = d.c; showLv = d.lv; drawShow(); }
  };
  function openShow(c) {
    const url = location.pathname + location.search + '#/show/' + c.id;
    const w = window.open(url, 'jsys-show-' + c.id, 'width=1280,height=800');
    if (!w) alert('プレゼン用の画面を開けませんでした。ブラウザのポップアップの設定を確認してください');
  }

  let showing = null, showLv = 'full';
  async function viewShow(id) {
    document.body.classList.add('showmode');
    document.title = '概算のご提案 ｜ J・システム株式会社';
    showing = await Store.get(id);
    if (!showing) { $app.innerHTML = '<div class="card empty">案件が見つかりません</div>'; return; }
    showLv = sessionStorage.getItem('lv') || 'full';
    drawShow();
    if (BC) BC.postMessage({ type: 'hello', id });
  }
  function drawShow() {
    const c = showing; if (!c) return;
    const chs = window.JChapters;
    const i = Math.max(0, Math.min(+c.chapter || 0, chs.length - 1)), ch = chs[i];
    $app.className = 'share show';
    const head = `<div class="show-head">${c.company ? `<span>${esc(c.company)} 様</span>` : '<span></span>'}<span class="mini">太陽光・省エネ設備のご提案</span></div>`;
    // A 以外（数字だけ・あとから記録）や概算結果の章では、お客様向けの概算結果を出す
    if (c.mode !== 'A' || ch.result) {
      $app.innerHTML = `<div class="show-wrap">${head}<h1 class="show-title"><span class="no">${c.mode === 'A' ? ch.no : '★'}</span>概算結果</h1>
        ${c.mode === 'A' && showLv !== 'off' ? `<p class="lead">${esc(ch.lead)}</p>` : ''}<div class="res wide" id="res"></div></div>`;
      const keep = sessionStorage.getItem('cres'); sessionStorage.setItem('cres', '1');
      drawRes(c);
      if (keep === null) sessionStorage.removeItem('cres');
      return;
    }
    const body = showLv === 'full' ? `<div class="body">${ch.full}</div>`
      : showLv === 'pts' ? `<ul class="pts">${ch.pts.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : '';
    $app.innerHTML = `<div class="show-wrap">${head}
      <div class="show-prog">${chs.map((x, j) => `<span class="${j === i ? 'on' : j < i ? 'past' : ''}">${x.no} ${esc(x.title)}</span>`).join('')}</div>
      <h1 class="show-title"><span class="no">${ch.no}</span>${esc(ch.title)}</h1>
      <p class="lead">${esc(ch.lead)}</p>${body}</div>`;
    $app.querySelectorAll('[data-copy]').forEach(b => b.remove());
  }

  // ------------------------------------------------------------ 書き出し（コピー・CSV）
  // 別の書式（Excel・Word・メール）に貼り付けるため。金額は「万円」、範囲は下限・上限の2列に分ける。
  const M = v => v === null || v === undefined || !isFinite(v) ? '' : Math.round(v / 1e4);
  const Y = v => v === null || v === undefined || !isFinite(v) ? '' : Math.round(v * 10) / 10;
  const METHOD_NAME = { buy: '購入（自己所有）', ppa: 'オンサイトPPA', lease: 'リース' };
  function exportData(c) {
    const r = J.calc(c, SETTINGS);
    if (!r.ready) return null;
    const av = r.combos.filter(x => x.available);
    const sel = av.find(x => x.key === c.selCombo) || av.slice(-1)[0];
    const pat = (J.PATTERN_OPTIONS.find(p => p.key === c.pattern) || {}).label || '';
    const cond = [
      ['年間の使用電力量（kWh）', J.num(c.annualKwh)], ['年間の電気料金（円）', J.num(c.annualBill)], ['契約電力（kW）', J.num(c.contractKw) ?? ''],
      ['稼働時間帯', pat], ['屋根の種類', c.roofType || ''], ['屋根の設置想定面積（㎡）', J.num(c.roofArea) ?? ''],
      ['太陽光の容量（想定・kW）', r.pvKw || ''], ['空調の室外機（台）', J.num(c.acUnits) ?? ''], ['補助金・税制の想定（円）', J.num(c.subsidy) ?? ''],
    ];
    return { r, av, sel, cond };
  }
  function tsvSummary(c) {
    const d = exportData(c); if (!d) return null;
    const { r, av, sel, cond } = d, L = [];
    const row = a => L.push(a.map(v => String(v ?? '').replace(/[\t\n]/g, ' ')).join('\t'));
    row(['会社名', c.company || '']); row(['ヒアリング日', fmtDate(c.meetDate)]); row(['担当', c.staff || '']); row([]);
    row(['前提とした条件']); cond.forEach(row); row([]);
    row([`組み合わせごとの概算（購入の場合・金額は万円）`]);
    row(['組み合わせ', '電気料金の削減（年）', '削減の幅・下限', '削減の幅・上限', '初期費用・下限', '初期費用・上限', 'ランニング（年）', '回収年数・下限', '回収年数・上限', `${r.years}年の累計効果・下限`, `${r.years}年の累計効果・上限`, 'CO2削減（t/年）']);
    av.forEach(x => { const t = x.std; row([x.name, M(t.save), x.low ? M(x.low.save) : '', x.high ? M(x.high.save) : '', M(t.initLow), M(t.initHigh), M(t.running), Y(t.paybackLow), Y(t.paybackHigh), M(t.cumLow), M(t.cumHigh), Math.round(t.co2)]); });
    row([]);
    row([`導入方式の比較（${sel.name}・金額は万円）`]);
    row(['導入方式', '初期費用・下限', '初期費用・上限', '実質の効果（1年目）', `${r.years}年の累計効果・下限`, `${r.years}年の累計効果・上限`]);
    ['buy', 'ppa', 'lease'].forEach(k => { const m = sel.methods[k]; if (m) row([METHOD_NAME[k], M(m.init[0]), M(m.init[1]), M(m.net1), M(m.cum[0]), M(m.cum[1])]); else row([METHOD_NAME[k], '対象外（太陽光を含む組み合わせが対象）']); });
    return L.join('\n');
  }
  function textSummary(c) {
    const d = exportData(c); if (!d) return null;
    const { r, av, sel, cond } = d;
    const rg = (a, b) => range(a, b) + '万円';
    const L = [`【概算のご提案】${c.company || ''} 御中`, `${fmtDate(c.meetDate) || fmtDate(today())}　J・システム株式会社${c.staff ? '　担当 ' + c.staff : ''}`, '', '■ 前提とした条件'];
    cond.forEach(([k, v]) => { if (v !== '' && v !== null) L.push(`・${k.replace(/（.+?）$/, '')}：${typeof v === 'number' ? v.toLocaleString('ja-JP') + (k.match(/（(.+?)）$/) ? ' ' + k.match(/（(.+?)）$/)[1].replace('想定・', '') : '') : v}`); });
    L.push('', '■ 組み合わせごとの概算（購入の場合）');
    av.forEach(x => { const t = x.std; L.push(`・${x.name}：電気料金の削減 ${man0(t.save)}万円/年${x.low ? `（幅 ${man0(x.low.save)}〜${man0(x.high.save)}万円）` : ''}、初期費用 ${rg(t.initLow, t.initHigh)}、回収 ${yrs(t.paybackLow, t.paybackHigh)}、${r.years}年の累計効果 ${rg(t.cumLow, t.cumHigh)}`); });
    L.push('', `■ 導入方式の比較（${sel.name}）`);
    ['buy', 'ppa', 'lease'].forEach(k => { const m = sel.methods[k]; L.push(m ? `・${METHOD_NAME[k]}：初期費用 ${m.init[1] ? rg(m.init[0], m.init[1]) + (k === 'ppa' ? '（Ai-Glies・ポリウレアの購入分）' : '') : '0円'}、実質の効果（1年目） ${man0(m.net1)}万円、${r.years}年の累計効果 ${rg(m.cum[0], m.cum[1])}` : `・${METHOD_NAME[k]}：太陽光を含む組み合わせが対象`); });
    if (c.customerNote) L.push('', '■ 担当より', c.customerNote);
    L.push('', '※ 本概算は電気料金請求書とヒアリング内容をもとにした目安です。正式な金額は、30分値データと現地調査のうえでお見積りいたします。',
      '※ PPA・リースの条件は事業者・契約により異なります。補助金・税制の適用可否は最新の公式情報で確認します。');
    if (r.tempKeys.length) L.push('※ 試作版：単価に仮の値を含みます。');
    return L.join('\n');
  }
  async function copyText(t, btn) {
    if (!t) { alert('年間の使用電力量と電気料金を入れると、コピーできます'); return; }
    try { await navigator.clipboard.writeText(t); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    if (btn) { const o = btn.textContent; btn.textContent = 'コピーしました'; setTimeout(() => { btn.textContent = o; }, 1800); }
  }
  function downloadCsv(cases) {
    const head = ['会社名', 'ご担当者', 'ステータス', '進め方', 'ヒアリングの経路', 'J・システム担当', 'ヒアリング日', '次回の予定', '現地調査', '見積り提示の面談',
      '年間の使用電力量（kWh）', '年間の電気料金（円）', '契約電力（kW）', '屋根面積（㎡）', '室外機（台）', '太陽光の容量（kW）',
      ...J.COMBOS.flatMap(x => [`${x.name}：削減（万円/年）`, `${x.name}：初期費用・下限（万円）`, `${x.name}：初期費用・上限（万円）`]), '詳しく見たい組み合わせ', '導入方式'];
    const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = cases.map(c => {
      const r = J.calc(c, SETTINGS);
      const cmb = J.COMBOS.flatMap(x => { const y = r.ready && r.combos.find(z => z.key === x.key); return y && y.available ? [M(y.std.save), M(y.std.initLow), M(y.std.initHigh)] : ['', '', '']; });
      return [c.company, c.person, c.status, c.mode ? MODES[c.mode].name : '', c.channel, c.staff, c.meetDate, c.nextDate, c.surveyDate, c.quoteMeetDate,
        c.annualKwh, c.annualBill, c.contractKw, c.roofArea, c.acUnits, r.ready ? r.pvKw : '', ...cmb,
        (J.COMBOS.find(x => x.key === c.selCombo) || {}).name || '', METHOD_NAME[c.selMethod] || ''];
    });
    const csv = '﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = '概算シート_案件一覧_' + today() + '.csv'; a.click();
  }

  // ------------------------------------------------------------ ルーティング
  async function route() {
    const h = location.hash || '#/';
    window.scrollTo(0, 0);
    $app.oninput = null;
    $app.onclick = null;
    let m;
    if ((m = h.match(/^#\/show\/(.+)$/))) return viewShow(m[1]);
    document.body.classList.remove('showmode'); showing = null;
    if ((m = h.match(/^#\/c\/(.+)$/))) return viewCase(m[1]);
    if ((m = h.match(/^#\/p\/(.+)$/))) return viewPaper(m[1]);
    if (h === '#/settings') return viewSettings();
    if (h === '#/help') return viewHelp();
    $app.className = '';
    return viewList();
  }

  (async function start() {
    await Store.init();
    const b = document.getElementById('storeBadge');
    if (Store.mode === 'api') { b.textContent = 'クラウド保存'; b.className = 'badge ok'; }
    else { b.textContent = '試作版：このブラウザに保存'; }
    SETTINGS = await Store.getSettings();
    window.addEventListener('hashchange', route);
    route();
  })();
})();
