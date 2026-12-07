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
        <button class="btn sm" id="bExport">データを書き出す（JSON）</button>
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
          return `<tr class="go" data-id="${c.id}"><td><b>${esc(c.company || '（会社名未入力）')}</b><br><span class="mini">${esc(c.person)}${c.staff ? ' ／ 担当 ' + esc(c.staff) : ''}</span></td>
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
      const c = newCase({ company: 'サンプル：モデル店舗（提案資料の試算条件）', person: '', channel: 'Web面談', building: '店舗', pattern: 'daily',
        annualKwh: '500000', annualBill: '18980000', contractKw: '300', voltage: '高圧', roofType: '折板屋根', roofArea: '1500', roofCond: '一部に傷み',
        acUnits: '10', aiDemandKw: '20', interests: ['太陽光', 'Ai-Glies（空調制御）', 'ポリウレア（屋根）'],
        memo: '提案資料「AiGlies+太陽光_提案書」のモデル店舗（年間500MWh・空調45%・屋根1,500㎡）を再現するためのサンプル。電気料金は単価25円/kWh＋基本料金になるよう逆算した値' });
      await Store.save(c); location.hash = '#/c/' + c.id;
    };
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

  // ------------------------------------------------------------ 案件編集
  const F = (k, label, o = {}) => {
    const req = o.req ? '<span class="req">概算に必須</span>' : '';
    const cls = 'f' + (o.w2 ? ' w2' : '');
    let input;
    if (o.select) input = `<select data-f="${k}">${o.select.map(v => Array.isArray(v) ? `<option value="${v[0]}">${esc(v[1])}</option>` : `<option>${esc(v)}</option>`).join('')}</select>`;
    else if (o.area) input = `<textarea data-f="${k}" placeholder="${esc(o.ph || '')}"></textarea>`;
    else if (o.unit) input = `<div class="u"><input data-f="${k}" inputmode="decimal" placeholder="${esc(o.ph || '')}"><span>${esc(o.unit)}</span></div>`;
    else input = `<input data-f="${k}" type="${o.type || 'text'}" placeholder="${esc(o.ph || '')}">`;
    return `<div class="${cls}${o.cls ? ' ' + o.cls : ''}"><label>${esc(label)}${req}</label>${input}${o.help ? `<small>${o.help}</small>` : ''}</div>`;
  };

  async function viewCase(id) {
    setNav('');
    const c = await Store.get(id);
    if (!c) { $app.innerHTML = '<div class="card empty">案件が見つかりません。<a href="#/">一覧へ戻る</a></div>'; return; }
    const share = sessionStorage.getItem('share') === '1';
    $app.className = share ? 'share' : '';
    $app.innerHTML = `
      <div class="case-head">
        <a class="btn sm hide-share" href="#/">← 一覧</a>
        <h1 id="ttl"></h1>
        <select data-f="status" class="badge blue hide-share" style="padding:4px 10px">${STATUSES.map(s => `<option>${s}</option>`).join('')}</select>
        <span class="saved hide-share" id="saved"></span>
        <span class="sp"></span>
        <button class="btn sm" id="bShare">${share ? '社内表示に戻す' : '画面共有モード'}</button>
        <a class="btn sm pri" href="#/p/${c.id}">お客様用の概算書（PDF）</a>
        <button class="btn sm hide-share" id="bDup">複製</button>
        <button class="btn sm danger hide-share" id="bDel">削除</button>
      </div>
      ${share ? '<div class="alert info no-print">画面共有モード：社内向けの項目（ステータス・社内メモ・経路など）を隠しています。</div>' : ''}
      <div class="grid">
        <div class="form">
          <div class="card"><h2><span class="no">1</span>お客様の情報</h2><div class="fs">
            ${F('company', '会社名', { w2: 1, ph: '株式会社〇〇' })}
            ${F('person', 'ご担当者', { ph: '〇〇様' })}
            ${F('building', '建物の種類', { select: ['', '工場', '倉庫', '店舗', '事業所・社屋', 'その他'] })}
            ${F('tel', '電話番号', { type: 'tel' })}
            ${F('email', 'メール', { type: 'email' })}
            ${F('address', '所在地', { w2: 1, ph: '都道府県・市区町村' })}
          </div></div>

          <div class="card internal"><h2><span class="no">2</span>社内管理</h2><div class="fs">
            ${F('channel', 'ヒアリングの経路', { select: CHANNELS })}
            ${F('staff', 'J・システム担当', { ph: '担当者名' })}
            ${F('meetDate', 'ヒアリング日', { type: 'date' })}
            ${F('nextDate', '次回の予定（Web面談など）', { type: 'date' })}
          </div></div>

          <div class="card"><h2><span class="no">3</span>電気の使い方<span class="mini" style="font-weight:400">（電気料金請求書から）</span></h2><div class="fs">
            ${F('annualKwh', '年間の使用電力量', { unit: 'kWh/年', req: 1, ph: '例 500000', help: '請求書12か月分の合計。わからなければ「月平均×12」でも可' })}
            ${F('annualBill', '年間の電気料金', { unit: '円/年', req: 1, ph: '例 18000000', help: '税込の請求額の合計' })}
            ${F('contractKw', '契約電力', { unit: 'kW', ph: '例 300', help: '請求書に記載。入れると基本料金と従量料金を分けて計算します' })}
            ${F('voltage', '受電の種類', { select: VOLT })}
            ${F('pattern', '稼働時間帯', { select: J.PATTERN_OPTIONS.map(p => [p.key, p.label]), w2: 1, help: '発電する昼間にどれだけ電気を使うかの目安になります' })}
            ${F('baseRate', '基本料金単価（わかれば）', { unit: '円/kW・月', help: '空欄なら係数設定の値を使います' })}
          </div></div>

          <div class="card"><h2><span class="no">4</span>屋根・建物</h2><div class="fs">
            ${F('roofType', '屋根の種類', { select: ['', ...ROOFS] })}
            ${F('roofArea', '設置できそうな屋根面積', { unit: '㎡', req: 1, ph: '例 1500', help: '図面か航空写真でおおよそ。影になる部分は除く' })}
            ${F('roofAge', '築年数', { unit: '年' })}
            ${F('roofCond', '屋根の状態', { select: ROOF_COND })}
            ${F('pvKw', '太陽光の容量（指定する場合）', { unit: 'kW', help: '空欄なら屋根面積と使用量から自動で決めます', w2: 1 })}
          </div></div>

          <div class="card"><h2><span class="no">5</span>空調（Ai-Glies）</h2><div class="fs">
            ${F('acUnits', '業務用エアコンの室外機の台数', { unit: '台', req: 1, help: 'Ai-Gliesを含む組み合わせの計算に必要' })}
            ${F('acShare', '空調が電力に占める割合', { unit: '%', help: '空欄なら係数設定の標準値' })}
            ${F('aiDemandKw', 'デマンド削減の見込み（指定する場合）', { unit: 'kW', w2: 1, help: '空欄なら台数から計算（係数設定）' })}
          </div></div>

          <div class="card"><h2><span class="no">6</span>ご関心・補助金</h2><div class="fs">
            <div class="f w2"><label>ご関心のある内容</label><div class="chips">${INTERESTS.map(v => `<label><input type="checkbox" data-arr="interests" value="${esc(v)}">${esc(v)}</label>`).join('')}</div></div>
            ${F('subsidy', '補助金・税制の想定額（わかる場合）', { unit: '円', w2: 1, help: '太陽光を含む組み合わせの初期費用から差し引きます。適用要件は個別に確認' })}
            ${F('customerNote', 'お客様へのコメント（概算書に載ります）', { area: 1, w2: 1 })}
          </div></div>

          <div class="card"><h2><span class="no">7</span>正式なお見積りに向けて</h2>
            <div class="checks">${DOCS.map(([k, l]) => `<label><input type="checkbox" data-doc="${k}">${esc(l)}</label>`).join('')}</div>
            <div class="fs" style="margin-top:12px">${F('surveyDate', '現地調査の日程', { type: 'date' })}</div>
          </div>

          <div class="card internal"><h2><span class="no">8</span>社内メモ</h2>${F('memo', 'メモ（お客様には表示されません）', { area: 1 })}</div>
        </div>
        <div class="res" id="res"></div>
      </div>`;

    // 値を入れる
    $app.querySelectorAll('[data-f]').forEach(el => { el.value = c[el.dataset.f] ?? ''; });
    $app.querySelectorAll('[data-arr]').forEach(el => { el.checked = (c[el.dataset.arr] || []).includes(el.value); });
    $app.querySelectorAll('[data-doc]').forEach(el => { el.checked = !!(c.docs || {})[el.dataset.doc]; });
    const ttl = () => { document.getElementById('ttl').textContent = c.company || '（会社名未入力）'; };
    ttl();

    let timer = null;
    const saved = document.getElementById('saved');
    const doSave = () => { clearTimeout(timer); saved.textContent = '保存中…'; timer = setTimeout(async () => { await Store.save(c); saved.textContent = '保存しました ' + new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }); }, 500); };
    $app.oninput = e => {
      const t = e.target;
      if (t.dataset.f) { c[t.dataset.f] = t.value; if (t.dataset.f === 'company') ttl(); }
      else if (t.dataset.arr) { const k = t.dataset.arr; const s = new Set(c[k] || []); t.checked ? s.add(t.value) : s.delete(t.value); c[k] = [...s]; }
      else if (t.dataset.doc) { c.docs = c.docs || {}; c.docs[t.dataset.doc] = t.checked; }
      else return;
      drawRes(c); doSave();
    };

    document.getElementById('bShare').onclick = () => { sessionStorage.setItem('share', share ? '0' : '1'); viewCase(id); };
    document.getElementById('bDup').onclick = async () => { const d = newCase({ ...c, id: uid(), createdAt: new Date().toISOString(), company: c.company + '（複製）' }); await Store.save(d); location.hash = '#/c/' + d.id; };
    document.getElementById('bDel').onclick = async () => { if (confirm('「' + (c.company || '会社名未入力') + '」を削除します。元に戻せません。よろしいですか？')) { await Store.del(c.id); location.hash = '#/'; } };
    drawRes(c);
  }

  function drawRes(c) {
    const el = document.getElementById('res'); if (!el) return;
    const r = J.calc(c, SETTINGS);
    if (!r.ready) {
      el.innerHTML = `<div class="card"><h2>概算の結果</h2><div class="alert info">次の項目を入れると、組み合わせごとの概算がここに出ます：<b>${r.missing.join('、')}</b></div>
        <p class="note">屋根面積を入れると太陽光、室外機の台数を入れると Ai-Glies の組み合わせも計算されます。</p></div>`;
      return;
    }
    const sel = r.combos.find(x => x.key === c.selCombo && x.available) || r.combos.filter(x => x.available).slice(-1)[0] || r.combos[0];
    const maxSave = Math.max(...r.combos.map(x => x.available ? x.std.save : 0), 1);
    const temp = r.tempKeys.length;
    const s = sel.std;
    el.innerHTML = `
      <div class="card">
        <div class="row" style="margin-bottom:10px"><h2 style="margin:0">概算の結果</h2><span class="sp"></span><span class="badge">現在の電気料金 ${man0(J.num(c.annualBill))}万円/年</span></div>
        ${temp ? `<div class="alert warn hide-share">係数・単価のうち <b>${temp}項目</b> が仮置き・未確認の値です（<a href="#/settings">設定を開く</a>）。J・システムの実際の単価に差し替えると精度が上がります。</div>` : ''}
        ${r.warn.map(w => `<div class="alert warn">${esc(w)}</div>`).join('')}
        <div class="tscroll"><table class="cmp"><thead><tr><th>組み合わせ</th><th>電気料金の削減<br>（年）</th><th>初期費用</th><th class="hide-sm">ランニング<br>（年）</th><th>回収</th><th class="hide-sm">${r.years}年の累計効果</th></tr></thead><tbody>
        ${r.combos.map(x => {
          if (!x.available) return `<tr class="na"><td>${dots(x)}${esc(x.name)}</td><td colspan="5" style="text-align:left"><small>${x.pv && !r.pvKw ? '屋根面積を入れると計算します' : '室外機の台数を入れると計算します'}</small></td></tr>`;
          const t = x.std;
          return `<tr data-combo="${x.key}" class="${x.key === sel.key ? 'sel' : ''}"><td>${dots(x)}${esc(x.name)}<div class="bar"><i style="width:${(t.save / maxSave * 100).toFixed(0)}%"></i></div></td>
            <td><b>${man0(t.save)}</b>万円${x.low ? `<small>幅 ${man0(x.low.save)}〜${man0(x.high.save)}</small>` : ''}</td>
            <td>${range(t.initLow, t.initHigh)}万円</td><td class="hide-sm">${man0(t.running)}万円</td>
            <td>${yrs(t.paybackLow, t.paybackHigh)}</td><td class="hide-sm">${range(t.cumLow, t.cumHigh)}万円</td></tr>`;
        }).join('')}</tbody></table></div>
        <p class="note" style="margin:8px 0 0">行をクリックすると内訳が出ます。金額は「万円」。初期費用・回収・累計は施工単価の幅で表示。Ai-Glies を含む行の「幅」は効果の保守〜高効果（提案資料の想定：空調削減5〜15%、デマンド削減を標準の0.5〜1.5倍）。</p>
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
          ${s.pcs ? `<dt>パワコン交換（${J.num(SETTINGS.pcsYear.value)}年目ごろ）</dt><dd>${man0(s.pcs)}万円</dd>` : ''}
          <dt class="tot">投資回収</dt><dd class="tot">${yrs(s.paybackLow, s.paybackHigh)}</dd>
          <dt class="tot">${r.years}年の累計効果</dt><dd class="tot">${range(s.cumLow, s.cumHigh)}万円</dd>
          ${s.reinstallAvoid ? `<dt>（参考）屋根改修時に避けられる可能性がある脱着・再設置費</dt><dd>${man0(s.reinstallAvoid)}万円</dd>` : ''}
        </dl>
        <p class="note hide-share" style="margin:10px 0 0">計算に使った値：電力量単価 ${r.energyPrice.toFixed(1)}円/kWh${r.baseAnnual ? `（基本料金 ${man0(r.baseAnnual)}万円/年を除く）` : '（平均単価）'}・昼間の使用割合 ${(r.dayShare * 100).toFixed(0)}%・空調比率 ${(r.acShare * 100).toFixed(0)}%・屋根上限 ${r.kwByRoof.toFixed(0)}kW／使い切れる容量 ${r.kwByDemand.toFixed(0)}kW</p>
      </div>
      <div class="alert info">この結果は請求書とヒアリングをもとにした<b>概算</b>です。正式なお見積りは、30分値データと現地調査（屋根の状態・荷重・受電設備）を確認したうえで、別の日程でご提示します。</div>`;
    el.querySelectorAll('tr[data-combo]').forEach(tr => tr.onclick = () => { c.selCombo = tr.dataset.combo; drawRes(c); Store.save(c); });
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
    $app.innerHTML = `
      <div class="print-bar"><a class="btn sm" href="#/c/${c.id}">← 入力に戻る</a><span class="sp"></span><button class="btn sm pri" onclick="print()">印刷・PDFで保存</button></div>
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
        <h3>組み合わせごとの概算（金額は万円）</h3>
        <table class="cmpt"><thead><tr><th>組み合わせ</th><th>電気料金の削減<br>（年）</th><th>初期費用</th><th>ランニング<br>（年）</th><th>投資回収<br>（年）</th><th>${r.years}年の<br>累計効果</th><th>CO₂削減<br>（t/年）</th></tr></thead><tbody>
          ${rows.map(x => { const t = x.std; return `<tr><td>${esc(x.name)}</td><td><b>${man0(t.save)}</b>${x.low ? `<br><span class="fine">${man0(x.low.save)}〜${man0(x.high.save)}</span>` : ''}</td><td>${range(t.initLow, t.initHigh)}</td><td>${man0(t.running)}</td><td>${yrs(t.paybackLow, t.paybackHigh).replace('年', '')}</td><td>${range(t.cumLow, t.cumHigh)}</td><td>${n0(t.co2)}</td></tr>`; }).join('')}
        </tbody></table>
        ${c.customerNote ? `<h3>担当より</h3><p style="font-size:13px;margin:0 0 10px;white-space:pre-wrap">${esc(c.customerNote)}</p>` : ''}
        <h3>正式なお見積りまでの流れ</h3>
        <div class="steps"><div><b>STEP 1</b>資料のご送付<br>${[['bill', '請求書'], ['demand30', '30分値'], ['drawing', '図面']].map(([k, l]) => ((c.docs || {})[k] ? '✓' : '□') + l).join(' ')}</div><div><b>STEP 2</b>現地調査<br>${c.surveyDate ? fmtDate(c.surveyDate) : '日程調整'}</div><div><b>STEP 3</b>詳細シミュレーション<br>30分値データで試算</div><div><b>STEP 4</b>お見積りのご提示<br>Web面談でご説明</div></div>
        <p class="fine" style="margin:0 0 4px">ご用意いただきたい資料：${DOCS.map(d => esc(d[1])).join('／')}</p>
        <p class="fine">※ 本書は電気料金請求書とヒアリング内容をもとにした概算です。屋根の状態・荷重・受電設備・電力の使い方（30分値）により変わります。正式な金額は現地調査後のお見積りでご提示します。<br>
        ※ 初期費用・回収年数・累計効果は施工条件による幅を含みます。Ai-Glies を含む組み合わせの削減額の幅は、空調の使い方による効果の違いを示します。<br>
        ※ 補助金・税制の適用可否・公募状況は、ご提案時に最新の公式情報を確認します。</p>
        <p class="fine" style="margin-top:8px">J・システム株式会社　TEL 0120-79-5202（固定 0465-39-5202）</p>`}
      </div>`;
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
      <div class="card"><h2>流れ</h2>
        <ol style="margin:0;padding-left:1.4em">
          <li><b>お問い合わせ</b>（LPのフォーム・電話・ご紹介）を受けたら「＋ 新しい案件」を作成</li>
          <li><b>Web面談（Zoom等）</b>で画面共有しながら入力。「画面共有モード」にすると社内向けの項目が隠れます。対面や電話で聞き取った場合は、あとから同じ画面に入力</li>
          <li>面談の最後に結果をご説明し、<b>「お客様用の概算書（PDF）」</b>を保存してメールでお送りする</li>
          <li>請求書・30分値・図面をいただき、<b>現地調査</b>の日程を決める（ステータスと日程を更新）</li>
          <li>正式なお見積りを<b>Web面談でご提示</b>する</li>
        </ol></div>
      <div class="card"><h2>入力の最低限</h2><p style="margin:0">年間の使用電力量・年間の電気料金（請求書）があれば計算が始まります。屋根面積を入れると太陽光、室外機の台数を入れると Ai-Glies を含む組み合わせが計算されます。</p></div>
      <div class="card"><h2>係数・単価</h2><p style="margin:0">施工単価や保守費などは「係数・単価の設定」で変更できます。試作版では多くが仮の値です。J・システムの実際の単価に差し替えてからお客様にお出しください。</p></div>`;
  }

  // ------------------------------------------------------------ ルーティング
  async function route() {
    const h = location.hash || '#/';
    window.scrollTo(0, 0);
    $app.oninput = null;
    let m;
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
