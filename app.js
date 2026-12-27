// 体操教室 署名・アンケートのページの動き（見た目は index.html と style.css）
(() => {
  'use strict';
  // ── 答えを貯める先（Google の受け口の住所）。空なら試し＝どこにも送らない
  const ENDPOINT = 'https://script.google.com/macros/s/AKfycbxcYXRQiE7yZ2LSNBy0vsxQlV-BtpKYiMwDWBALo04FspicPoazuWcfMSfF_Qret-Ewyg/exec';
  // 住所が空の時だけ、手元（127.0.0.1）で ?demo を付けて開くと、見本の数字で取りまとめ役の画面を見られる（合言葉は持たない）
  const LOCAL_DEMO = !ENDPOINT && /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && /[?&]demo/.test(location.search);

  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad = n => String(n).padStart(2, '0');
  const store = {get: k => { try { return localStorage.getItem(k); } catch(e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch(e) {} }, del: k => { try { localStorage.removeItem(k); } catch(e) {} }};
  // 再読み込みの後に管理画面を開き直す間は、表の頁を出さずに「管理画面を開いています…」とだけ出す（開き直すかは台本の終わりで決める）
  //   印は index.html の頭の1行が先に付ける（表の頁を一瞬も見せないため）。ここは念のため
  try { if (sessionStorage.getItem('taisou-ad')) document.documentElement.classList.add('admin-wait'); } catch(e) {}
  const hex = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, '0')).join(''); };
  // 名前の鍵：字の幅・空白・カタカナとひらがなの違いをそろえる（二重の見分けに使う）
  const nkey = s => String(s || '').normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\s+/g, '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).toLowerCase();
  const WD = '日月火水木金土';
  const fmtDate = s => { const [y, m, d] = s.split('-').map(Number); return `${m}月${d}日（${WD[new Date(y, m - 1, d).getDay()]}）`; };
  const todayJST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const daysLeft = s => Math.round((Date.parse(s + 'T00:00:00Z') - Date.parse(todayJST() + 'T00:00:00Z')) / 864e5);
  const dkey = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const md = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const mdhm = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const wareki = d => `令和${d.getFullYear() - 2018}年${d.getMonth() + 1}月${d.getDate()}日`;
  const pct = (c, n) => n ? Math.round(c / n * 1000) / 10 : 0;
  const list = v => Array.isArray(v) ? v.map(String) : String(v || '').split(/[、,]/).map(s => s.trim()).filter(Boolean);
  const num = (v, d) => v == null || v === '' ? d : (Number(v) || 0);
  const inLine = / Line\//i.test(navigator.userAgent);

  // この端末から送った物（取り消し・直しに使う合い鍵）
  const MINE = 'taisou-mine';
  let mine = {}; try { mine = JSON.parse(store.get(MINE) || '{}') || {}; } catch(e) {}
  if (!Array.isArray(mine.sign)) mine.sign = [];
  const saveMine = () => store.set(MINE, JSON.stringify(mine));

  // ── 問い
  const AGES = ['1','2','3','4','5','6','7','8','9','10','11','12','13'];
  const ageLabel = v => v === '13' ? '13歳〜' : v + '歳';
  const AREA = ['区内に住んでいる', '区内に通勤・通学している', '区外'];
  // 12/19 発起人の直し：「卒園・卒業などを機に通わなくなった」は「以前通っていた」にまとめた（受け口は前の版の答えも読み替えて受け取る）
  const STATUS = ['現在通っている', '以前通っていた', 'パーソナルレッスンを受けたことがある', 'その他'];

  const SIGN = [
    {id: 'name', type: 'name', no: '01', label: 'お名前', dup: true},
    {id: 'status', type: 'many', no: '02', label: '現在・過去の受講状況', short: '受講状況', opt: true, hint: 'いくつでも選べます', choices: STATUS, other: true},
    {id: 'area', type: 'one', no: '03', label: '新宿区との関わり', short: '新宿区との関わり', opt: true, choices: AREA},
    {id: 'agree', type: 'agree', no: '04', label: '署名の同意', text: '<b>上記の要望に賛同し、署名します。</b>お名前を、要望書に添えて教室の運営会社と新宿区（担当課）に届けることと、「署名の前に、4つのお願い」に同意します。'}
  ];
  const SV = [
    {sec: '1. お子さんの参加状況について'},
    {id: 'q1', type: 'many', no: 'Q1', label: '現在の参加状況を教えてください。', short: 'Q1 参加状況', hint: 'いくつでも選べます', choices: STATUS, other: true},
    {id: 'q2', type: 'many', no: 'Q2', cols: 2, label: 'お子さんが参加している・参加していた教室を教えてください。', short: 'Q2 参加している・していた教室', hint: '今通っている教室に加えて、以前通っていた教室も、すべて選んでください（きょうだいの分も含めて）。', other: true,
      choices: [['月曜日 10:00〜','親子体操'],['月曜日 11:10〜','体操・知育クラス'],['火曜日 13:30〜','体操・知育クラス'],['火曜日 15:00〜','幼児体操'],['水曜日 15:00〜','体操（年中・年長）'],['木曜日 16:00〜','幼児体操'],['木曜日 17:00〜','小学生体操'],['土曜日 10:00〜','親子体操'],['土曜日 11:10〜','体操・知育クラス'],['土曜日 12:10〜','体操・知育クラス'],'パーソナルレッスン','その他']},
    {id: 'q3', type: 'one', no: 'Q3', cols: 3, label: 'お子さんは何人参加していますか？', short: 'Q3 参加しているお子さんの人数', choices: ['1人','2人','3人以上']},
    {id: 'q4', type: 'one', no: 'Q4', cols: 2, label: 'ご家庭で先生の教室に通い始めてから、どのくらいになりますか？', short: 'Q4 通っていた期間', hint: 'きょうだいで通っている場合や、教室を移った場合も、最初に通い始めた時からのおよその年数でかまいません。今は通っていない方は、通っていた間の年数でお答えください。', choices: ['半年未満','半年〜1年','1〜3年','3〜5年','5〜10年','10年以上']},
    {sec: '2. 先生の指導について'},
    {id: 'q5', type: 'one', no: 'Q5', label: 'これまで先生の指導について、どのように感じていますか？', short: 'Q5 先生の指導について', choices: ['とても満足している','おおむね満足している','良い面も改善してほしい面もある','改善してほしい点が多い','判断できない']},
    {id: 'q6', type: 'text', no: 'Q6', label: '先生の指導について、良いと感じている点や印象に残っていることがあれば教えてください。', short: 'Q6 良いと感じている点・印象に残っていること', hint: '例：子どもの性格や成長に合わせた指導、できるようになるまで根気よく教えてくれる、できたことをしっかり褒めてくれる、子どもとの関わり方など。'},
    {id: 'q7', type: 'one', no: 'Q7', label: '先生の指導方法や子どもへの接し方について、以前と比べて変化を感じますか？', short: 'Q7 以前と比べた変化', choices: ['昔から一貫して変わらないと感じる','基本的な指導方針は変わらないと感じる','時代や子どもたちに合わせて変化していると感じる','以前と比べて変わったと感じる','判断できない']},
    {id: 'q8', type: 'text', no: 'Q8', label: '教室がもっと通いやすく、楽しくなるために、あるとうれしいことがあれば教えてください。', short: 'Q8 あるとうれしいこと', hint: '例：振替の仕組み、見学のしやすさ、保護者への連絡の方法、待合や更衣の場所、クラスの時間帯など。'},
    {sec: '3. 今回の教室運営中止について'},
    {id: 'q9', type: 'one', no: 'Q9', label: '今回の教室運営中止について、どのようにお考えですか？', short: 'Q9 今回の運営中止について', other: true, choices: ['とても残念であり、できるだけ早く再開してほしい','指導方法などを改善したうえで再開してほしい','今後の説明や対応を確認したうえで判断したい','今回の判断はやむを得ないと思う','その他']},
    {id: 'q10', type: 'one', no: 'Q10', label: '今後の教室について、どのような形を希望しますか？', short: 'Q10 今後の教室の希望', other: true, choices: ['現在の先生による指導の継続','指導方法の改善を前提とした、現在の先生による指導の継続','子どもたちが安心して通える環境を整えたうえでの教室再開','先生が変わっても、教室自体は継続してほしい','その他']},
    {id: 'q11', type: 'text', no: 'Q11', label: '新宿区や運営会社に伝えたいこと、今後の教室についての希望などがあればご記入ください。', short: 'Q11 新宿区や運営会社に伝えたいこと'},
    {sec: '4. 回答する方について', note: '数を数えるためだけに使います。'},
    {id: 'q12', type: 'one', no: 'Q12', cols: 3, label: '回答する方の性別', short: 'Q12 回答する方の性別', choices: ['女性','男性','答えない']},
    {id: 'q13', type: 'many', no: 'Q13', cols: 'ages', label: 'お子さんの年齢', short: 'Q13 お子さんの年齢', hint: 'きょうだいがいれば、全員の年齢を選んでください。', choices: AGES},
    {id: 'q14', type: 'one', no: 'Q14', label: '新宿区との関わり', short: 'Q14 新宿区との関わり', choices: AREA},
    // 12/19 から記名。お名前は、ご意見（自由記入）に添えて区と運営会社にも届ける（本人「むすびつけて」→「ご意見に名前」）。選ぶ問いの答えは合計だけ＝お名前以外の個人情報は出さない
    {sec: '5. お名前', note: 'お名前は、ご意見（自由記入）に添えて、新宿区と運営会社にだけ届けます。答えた方のお名前の一覧も添えます。選んでいただいた答えは、人数の合計としてだけ届けます。'},
    {id: 'name', type: 'name', no: 'Q15', label: 'お名前', short: 'お名前'}
  ];

  const valOf = c => Array.isArray(c) ? c.join(' ') : c;
  const showOf = (q, v) => q.cols === 'ages' ? ageLabel(v) : v;

  function qHTML(q){
    if (q.sec) return `<div class="sec-h"><h3>${esc(q.sec)}</h3>${q.note ? `<p>${esc(q.note)}</p>` : ''}</div>`;
    const tag = q.type === 'text' ? '<span class="opt">書かなくても大丈夫</span>' : q.opt ? '<span class="opt">任意</span>' : '';
    const lg = `<legend><span class="no">${q.no}</span>${esc(q.label)}${tag}${q.hint ? `<span class="hint">${esc(q.hint)}</span>` : ''}</legend>`;
    if (q.type === 'name') return `<fieldset data-q="${q.id}">${lg}<label class="field"><span>氏名</span><input type="text" name="name" autocomplete="name" maxlength="40" placeholder="例）山田 花子"></label><p class="hint nm-pre" hidden></p>${q.dup ? '<p class="err" id="s-dup" hidden></p>' : ''}</fieldset>`;
    if (q.type === 'text') return `<fieldset data-q="${q.id}">${lg}<label class="field"><textarea name="${q.id}" maxlength="1000"></textarea><span class="len"><b data-len="${q.id}">0</b> / 1000字</span></label></fieldset>`;
    if (q.type === 'agree') return `<fieldset data-q="${q.id}">${lg}<label class="agree"><input type="checkbox" name="agree"><span>${q.text}</span></label></fieldset>`;
    const cls = q.cols === 'ages' ? 'ages' : q.cols === 2 ? 'two' : q.cols === 3 ? 'three' : '';
    const btns = q.choices.map(c => {
      const inner = Array.isArray(c) ? `<span class="cl"><small>${esc(c[0])}</small>${esc(c[1])}</span>` : esc(showOf(q, c));
      return `<button type="button" class="choice" data-kind="${q.type}" data-v="${esc(valOf(c))}" aria-pressed="false"><span class="mk"></span>${inner}</button>`;
    }).join('');
    const other = q.other ? `<input type="text" class="other" name="${q.id}_other" maxlength="200" placeholder="「その他」の内容（任意）" aria-label="その他の内容" hidden>` : '';
    return `<fieldset data-q="${q.id}">${lg}<div class="choices ${cls}" data-name="${q.id}" data-kind="${q.type}">${btns}</div>${other}</fieldset>`;
  }

  // ── 問いの束（署名・アンケート共通）
  function makeForm(el, qs, onChange){
    el.innerHTML = qs.map(qHTML).join('') + '<div class="hp" aria-hidden="true"><label>空けておく欄<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>';
    const Q = qs.filter(q => q.id);
    const byId = Object.fromEntries(Q.map(q => [q.id, q]));
    const picks = {}; Q.forEach(q => { if (q.type === 'one' || q.type === 'many') picks[q.id] = []; });
    const req = Q.filter(q => q.type === 'name' || q.type === 'agree' || ((q.type === 'one' || q.type === 'many') && !q.opt)).map(q => q.id);
    const order = id => byId[id].choices.map(valOf);
    const paint = id => {
      el.querySelectorAll(`.choices[data-name="${id}"] .choice`).forEach(x => x.setAttribute('aria-pressed', picks[id].includes(x.dataset.v)));
      const o = el.querySelector(`input[name="${id}_other"]`); if (o) o.hidden = !picks[id].includes('その他');
    };
    el.addEventListener('click', e => {
      const b = e.target.closest('.choice'); if (!b) return;
      const id = b.parentElement.dataset.name, v = b.dataset.v;
      if (byId[id].type === 'many') picks[id] = picks[id].includes(v) ? picks[id].filter(x => x !== v) : [...picks[id], v];
      else picks[id] = picks[id][0] === v && byId[id].opt ? [] : [v];
      paint(id); onChange();
    });
    el.addEventListener('input', onChange); el.addEventListener('change', onChange);
    const txt = n => ((el.elements[n] && el.elements[n].value) || '').trim();
    const nmHint = el.querySelector('.nm-pre');
    if (el.elements.name && nmHint) el.elements.name.addEventListener('input', () => { nmHint.hidden = true; });
    const isDone = id => { const q = byId[id]; if (q.type === 'name') return !!txt('name'); if (q.type === 'agree') return el.elements.agree.checked; return picks[id].length > 0; };
    return {
      Q, byId, picks, req, order, paint, txt, isDone, el,
      missing: () => req.filter(id => !isDone(id)),
      mark(ids){ ids.forEach(id => el.querySelector(`fieldset[data-q="${id}"]`).classList.add('miss')); el.querySelector(`fieldset[data-q="${ids[0]}"]`).scrollIntoView({behavior: 'smooth', block: 'start'}); },
      clearMiss(){ req.forEach(id => { if (isDone(id)) el.querySelector(`fieldset[data-q="${id}"]`).classList.remove('miss'); }); },
      values(){
        const o = {};
        Q.forEach(q => {
          if (q.type === 'name') o.name = txt('name');
          else if (q.type === 'agree') o.agree = el.elements.agree.checked;
          else if (q.type === 'text') o[q.id] = txt(q.id);
          else { const s = order(q.id).filter(v => picks[q.id].includes(v)); o[q.id] = q.type === 'one' ? (s[0] || '') : s; if (q.other) o[q.id + '_other'] = picks[q.id].includes('その他') ? txt(q.id + '_other') : ''; }
        });
        o.website = txt('website');
        return o;
      },
      fill(o){
        Q.forEach(q => {
          if (q.type === 'one' || q.type === 'many') { picks[q.id] = [].concat(o[q.id] || []).filter(v => order(q.id).includes(v)); paint(q.id); if (q.other) el.elements[q.id + '_other'].value = o[q.id + '_other'] || ''; }
          else if (q.type === 'text') el.elements[q.id].value = o[q.id] || '';
          else if (q.type === 'name') el.elements.name.value = o.name || '';
        });
        if (nmHint) nmHint.hidden = true;
        onChange();
      },
      // お名前が空の時だけ入れる（書き直せる）
      preName(name, msg){ const ni = el.elements.name; if (!ni || !name || ni.value.trim()) return; ni.value = name; if (nmHint) { nmHint.textContent = msg; nmHint.hidden = false; } onChange(); },
      reset(){ Object.keys(picks).forEach(id => { picks[id] = []; paint(id); }); el.reset(); if (nmHint) nmHint.hidden = true; el.querySelectorAll('fieldset.miss').forEach(x => x.classList.remove('miss')); onChange(); },
      lens(){ el.querySelectorAll('[data-len]').forEach(b => { b.textContent = (el.elements[b.dataset.len].value || '').length; }); }
    };
  }

  // ── 送る（試しの時は送らない）
  async function post(body, signal){
    const r = await fetch(ENDPOINT, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(body), signal});
    return r.json();
  }
  // 混み合い（busy）と、つながらない・返事が壊れている時は、黙って3回まで送り直す（2秒・4秒・8秒＋ゆらぎ）
  // 同じ id と合い鍵のまま送るので、先の1回が届いていても受け口では同じ行を直すだけ＝二重にならない
  const RETRY_WAIT = [2000, 4000, 8000];
  let sendWait = null;   // 送り直す前に呼ぶ（ボタンの字を「送り直しています…」にする）
  async function send(body){
    if (!ENDPOINT) { await new Promise(r => setTimeout(r, 600)); return {ok: true}; }
    for (let n = 0; ; n++) {
      let j = null, lost = false;
      try { j = await post(body); } catch (x) { lost = true; if (n >= RETRY_WAIT.length) throw x; }
      if (!lost) {
        if (j && j.ok) return j;
        const code = j && j.error;
        if (code !== 'busy' || n >= RETRY_WAIT.length) { const e = new Error(code || 'ng'); e.code = code; throw e; }
      }
      if (sendWait) try { sendWait(n + 1); } catch (x) {}
      await new Promise(r => setTimeout(r, RETRY_WAIT[n] + Math.floor(Math.random() * 1000)));
    }
  }

  // ── 確かめの画面（共通）
  const dlg = $('#dlg'); let dlgSend = null;
  function openDlg({title, note, rows, label, onSend}){
    $('#dlg-h').textContent = title; $('#dlg-note').textContent = note;
    const sum = $('#sum'); sum.textContent = '';
    rows.forEach(([k, v]) => { const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; d.append(dt, dd); sum.appendChild(d); });
    $('#err').hidden = true; $('#send').textContent = label; $('#send').dataset.label = label; dlgSend = onSend;
    dlg.showModal(); dlg.scrollTop = 0;
  }
  $('#back').addEventListener('click', () => dlg.close());
  $('#send').addEventListener('click', async () => {
    const b = $('#send'); if (b.disabled || !dlgSend) return;
    b.disabled = true; b.textContent = '送っています…';
    sendWait = () => { b.textContent = '混み合っています。送り直しています…'; };
    try { await dlgSend(); dlg.close(); }
    catch (e) {
      const code = e && e.code;
      $('#err').textContent = code === 'closed' ? '受付は終了しました。ご協力ありがとうございました。' : code === 'hidden' ? 'いまは、こちらの受付を止めています。ご協力ありがとうございました。' : code === 'busy' ? '混み合っています。少し待ってから、もう一度押してください。' : '送れませんでした。電波の良い所で、もう一度押してください。';
      $('#err').hidden = false;
      if (code === 'closed') applyDeadline(DEADLINE, true);
      if (code === 'hidden') loadCount().catch(() => {});   // 開いている間に隠された＝今の形に読み直す
    }
    finally { sendWait = null; b.disabled = false; b.textContent = b.dataset.label; }
  });

  // ── 署名
  let sPending = null;
  const S = makeForm($('#sf'), SIGN, () => { S.clearMiss(); $('#s-dup').hidden = true; });
  function renderSignMine(){
    // アンケートのお礼の「署名もする」は、この端末から署名がまだの時だけ出す
    const qs = $('#q-sign'); if (qs) qs.hidden = mine.sign.length > 0;
    // 署名の欄を隠しても、この端末から署名した人の「取り消す」だけは残す（印 has-mine・見た目は style.css）
    $('#sign-sec').classList.toggle('has-mine', mine.sign.length > 0); renumber();
    if (!mine.sign.length) { $('#s-mine').hidden = true; return; }
    $('#s-mine-list').innerHTML = mine.sign.map((m, i) => `<li><span>${esc(m.name)} さん<small>${md(m.ts)} に署名</small></span><button type="button" data-i="${i}">取り消す</button></li>`).join('');
    $('#s-mine').hidden = false;
  }
  $('#s-mine-list').addEventListener('click', async e => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    const m = mine.sign[+b.dataset.i]; if (!m) return;
    if (!confirm(`${m.name} さんの署名を取り消しますか？`)) return;
    b.disabled = true; b.textContent = '…';
    try { await send({action: 'withdraw', id: m.id, ek: m.ek}); mine.sign = mine.sign.filter(x => x !== m); saveMine(); renderSignMine(); }
    catch (x) { b.disabled = false; b.textContent = '取り消す'; alert('取り消せませんでした。電波の良い所で、もう一度押してください。'); }
  });
  const statusText = (arr, other) => arr.map(x => x === 'その他' && other ? `その他（${other}）` : x).join('\n');
  $('#s-go').addEventListener('click', () => {
    const miss = S.missing(); if (miss.length) { S.mark(miss); return; }
    const v = S.values();
    if (mine.sign.some(m => nkey(m.name) === nkey(v.name))) {
      const d = $('#s-dup'); d.textContent = 'このお名前は、この端末からすでに署名が届いています。二重にならないよう、ここで止めました。'; d.hidden = false;
      d.closest('fieldset').scrollIntoView({behavior: 'smooth', block: 'start'}); return;
    }
    // 同じ送りを押し直しても二重にならないよう、合い鍵は名前が変わるまで使い回す
    if (!sPending || sPending.name !== v.name) sPending = {id: hex(8), ek: hex(12), name: v.name};
    const p = sPending;
    openDlg({
      title: 'この内容で署名しますか', note: '送ったあとも、この端末からいつでも取り消せます。', label: '署名する',
      rows: [['お名前', v.name], ['受講状況', statusText(v.status, v.status_other) || '（なし）'], ['新宿区との関わり', v.area || '（なし）']],
      onSend: async () => {
        await send({action: 'sign', id: p.id, ek: p.ek, name: v.name, status: v.status, status_other: v.status_other, area: v.area, agree: true, website: v.website});
        mine.sign.push({id: p.id, ek: p.ek, name: v.name, ts: new Date().toISOString()}); saveMine(); sPending = null;
        renderSignMine(); crossName();
        $('#sign-sec').classList.add('done'); $('#sign-sec').scrollIntoView({behavior: 'smooth', block: 'start'});
      }
    });
  });
  $('#s-more').addEventListener('click', () => { S.reset(); $('#sign-sec').classList.remove('done'); $('#sign-sec').scrollIntoView({behavior: 'smooth', block: 'start'}); });

  // ── アンケート
  const DKEY = 'taisou-sv-draft';
  let svMode = 'new', qPending = null, svVisible = false;
  const steps = $('#steps');
  const A = makeForm($('#qf'), SV, () => { A.clearMiss(); A.lens(); progress(); saveDraft(); });
  A.req.forEach(() => steps.appendChild(document.createElement('i')));
  function progress(){
    let n = 0; A.req.forEach((id, i) => { const ok = A.isDone(id); if (ok) n++; steps.children[i].classList.toggle('on', ok); });
    $('#left').textContent = A.req.length - n; $('#bar-go').setAttribute('aria-disabled', n < A.req.length);
  }
  function saveDraft(){
    if (svMode === 'edit') return;
    const o = {p: A.picks, t: {}}; let any = Object.values(A.picks).some(a => a.length);
    A.Q.forEach(q => { const ks = q.type === 'text' ? [q.id] : q.other ? [q.id + '_other'] : []; ks.forEach(k => { const v = A.el.elements[k].value; o.t[k] = v; if (v.trim()) any = true; }); });
    if (any) store.set(DKEY, JSON.stringify(o)); else store.del(DKEY);
  }
  function loadDraft(){
    try {
      const d = JSON.parse(store.get(DKEY) || 'null'); if (!d) return false;
      Object.keys(A.picks).forEach(id => { if (d.p && Array.isArray(d.p[id])) { A.picks[id] = d.p[id].filter(v => A.order(id).includes(v)); A.paint(id); } });
      Object.entries(d.t || {}).forEach(([k, v]) => { if (A.el.elements[k] && typeof v === 'string') A.el.elements[k].value = v; });
      return true;
    } catch(e) { return false; }
  }
  const modeLine = s => { $('#q-mode').textContent = s; $('#q-mode').hidden = !s; };
  const updBar = () => { const c = $('#survey-sec').classList, b = document.body.classList; $('#bar').classList.toggle('show', svVisible && !c.contains('done') && !c.contains('locked') && !b.contains('admin-on') && !b.contains('closed')); };
  function svGate(hadDraft){
    if (!mine.sv) return;
    if (hadDraft) { modeLine('この端末からは前にも回答が届いています。いま答えている分は、別の方の回答として送ります。'); return; }
    $('#q-when').textContent = mdhm(mine.sv.ts); $('#q-mine').hidden = false; $('#survey-sec').classList.add('locked'); updBar();
  }
  function unlockSv(mode){
    svMode = mode; qPending = null;
    $('#q-mine').hidden = true; $('#survey-sec').classList.remove('locked', 'done');
    if (mode === 'edit') { A.fill(mine.sv.ans || {}); modeLine('前の回答を直しています。送ると、前の回答と入れ替わります（二重にはなりません）。'); }
    else { store.del(DKEY); A.reset(); modeLine('別の方の回答として、新しく送ります。'); }
    $('#survey-sec').scrollIntoView({behavior: 'smooth', block: 'start'}); updBar();
  }
  $('#q-edit').addEventListener('click', () => unlockSv('edit'));
  $('#q-new').addEventListener('click', () => unlockSv('new'));
  $('#q-fix').addEventListener('click', () => unlockSv('edit'));
  function askSurvey(){
    const miss = A.missing(); if (miss.length) { A.mark(miss); return; }
    const v = A.values();
    const ids = svMode === 'edit' && mine.sv ? {id: mine.sv.id, ek: mine.sv.ek} : (qPending = qPending || {id: hex(8), ek: hex(12)});
    const rows = A.Q.map(q => {
      let x = v[q.id];
      if (Array.isArray(x)) x = x.map(s => q.cols === 'ages' ? ageLabel(s) : s === 'その他' && v[q.id + '_other'] ? `その他（${v[q.id + '_other']}）` : s).join('\n');
      else if (x === 'その他' && v[q.id + '_other']) x = `その他（${v[q.id + '_other']}）`;
      return [q.no, x || '（なし）'];
    });
    openDlg({
      title: 'この内容で送りますか', note: 'お名前は、ご意見（自由記入）に添えて新宿区と運営会社に届けます。答えた方のお名前の一覧も添えます。選んだ答えは人数の合計だけを届けます。' + (svMode === 'edit' ? '送ると、前の回答と入れ替わります。' : ''), label: '送る', rows,
      onSend: async () => {
        await send(Object.assign({action: 'survey', id: ids.id, ek: ids.ek}, v));
        mine.sv = {id: ids.id, ek: ids.ek, ts: new Date().toISOString(), ans: v}; saveMine();
        qPending = null; svMode = 'new'; store.del(DKEY); modeLine(''); crossName();
        $('#survey-sec').classList.add('done'); updBar();
        $('#survey-sec').scrollIntoView({behavior: 'smooth', block: 'start'});
      }
    });
  }
  $('#q-go').addEventListener('click', askSurvey);
  // 同じ端末で署名とアンケートの両方に答える時、お名前を二度書かなくてよいように入れておく（12/19 本人「手間をはぶかせよう」）
  // 書き直せる。家族が続けて署名する時・「別の方の回答」の時は、ほかの方なので入れない
  function crossName(){
    if (!mine.sv && svMode === 'new' && mine.sign.length) A.preName(mine.sign[mine.sign.length - 1].name, '署名でいただいたお名前を入れておきました。ほかの方が答える時は、書き直してください。');
    if (!mine.sign.length && mine.sv && mine.sv.ans && mine.sv.ans.name) S.preName(mine.sv.ans.name, 'アンケートでいただいたお名前を入れておきました。ほかの方が署名する時は、書き直してください。');
  }
  $('#bar-go').addEventListener('click', askSurvey);
  if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(e => { svVisible = e.isIntersecting; updBar(); }), {rootMargin: '-35% 0px -35% 0px'}).observe($('#survey-sec'));

  // ── LINE で知らせる・LINE に戻る
  // Android の外のブラウザ（Chrome・Brave など）は https の住所を LINE の本体に渡さず、インストールの案内が出ることがある
  // → Android の外のブラウザだけ LINE の本体を直に呼ぶ（入っていない時だけ、今までの https の入口へ回す）
  const ua = navigator.userAgent, isAndroid = /Android/i.test(ua);
  const isPhone = isAndroid || /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const lineApp = (path, web) => isAndroid && !inLine ? `intent://${path}#Intent;scheme=line;package=jp.naver.line.android;S.browser_fallback_url=${encodeURIComponent(web)};end` : web;
  // 配る住所は号令の文と同じ1通り（印なし＝LINE で押すと LINE の中で開く）。開く場所が分かれると「この端末から署名した」の記録も分かれるため
  const pageUrl = location.origin + location.pathname, shareUrl = pageUrl;
  const shareText = '体操教室の継続・再開を求める署名です。署名は名前だけで30秒。声を届けたい方は、アンケート（任意・約3分）もお願いします。\n' + shareUrl;
  const shareHref = 'https://line.me/R/share?text=' + encodeURIComponent(shareText);
  // パソコンは LINE を入れていない人が多く、ウェブの LINE はログインで止まるので、「LINE で知らせる」も出さない（スマホと LINE の中だけ）
  $$('.share-line').forEach(a => { if (!isPhone && !inLine) { a.remove(); return; } a.href = lineApp('msg/text/' + encodeURIComponent(shareText), shareHref); if (a.href.startsWith('intent:')) a.removeAttribute('target'); });
  // パソコンには戻る先の LINE が無いので、「LINE に戻る」は出さない
  $$('.back-line').forEach(a => { if (!isPhone && !inLine) { const n = a.nextElementSibling; if (n && n.classList.contains('back-note')) n.remove(); a.remove(); return; } a.href = lineApp('nv/chat', 'https://line.me/R/nv/chat'); });
  // LINE の中で PDF・表を作ろうとした時の「いつものブラウザで開き直す」（?openExternalBrowser=1 を付けると LINE が外のブラウザで開く・#gate で合言葉の欄へ）
  $$('.ext-open').forEach(a => { a.href = pageUrl + '?openExternalBrowser=1#gate'; });
  // 開き直した先では、合言葉の欄を開いて見せる
  { const g = $('#gate'); if (g && location.hash === '#gate') { g.open = true; requestAnimationFrame(() => g.scrollIntoView({block: 'center'})); } }

  // ── 左の目次（パソコンの幅だけ出る）に、いま見ている章の印を付ける
  const railA = [...document.querySelectorAll('.rail a')];
  const railSec = railA.map(a => document.getElementById((a.getAttribute('href') || '').slice(1)));
  if (railA.length && railSec.every(Boolean)) {
    let railRq = 0;
    const railMark = () => {
      railRq = 0;
      const line = innerHeight * 0.35;
      let cur = -1;
      let jump = -1;
      railSec.forEach((s, i) => {
        if (!s.getClientRects().length) return;   // 隠れた章（締め切り後の「署名の前に」）は飛ばす
        const t = s.getBoundingClientRect().top;
        if (t <= line) cur = i;
        if (jump < 0 && t >= -10 && t <= 40) jump = i;   // 頭が画面のいちばん上にある章（目次を押して飛んだ先）を先にする＝短い章でも次の章に印が逃げない
      });
      if (jump >= 0) cur = jump;
      // いちばん下まで来たら、最後の章（短くて上まで来ない）に印
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = railSec.length - 1;
      railA.forEach((a, i) => { if (i === cur) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    };
    const railAsk = () => { if (!railRq) railRq = requestAnimationFrame(railMark); };
    addEventListener('scroll', railAsk, {passive: true});
    addEventListener('resize', railAsk);
    railMark();
  }

  // ── 要望書：コピー・PDF
  async function copyText(t){
    try { await navigator.clipboard.writeText(t); return true; }
    catch(e) {
      const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch(_) {} ta.remove(); return ok;
    }
  }
  // コピー用の文：改行はそのまま、まだ空の欄（赤）は〔 〕で囲む
  const plain = el => { const c = el.cloneNode(true); c.querySelectorAll('.ph').forEach(s => { s.textContent = `〔${s.textContent}〕`; }); c.querySelectorAll('br').forEach(b => b.replaceWith('\n')); return c.textContent.split('\n').map(s => s.trim()).join('\n').trim(); };
  const letterText = () => $$('#ltext > *').map(el => el.tagName === 'UL' ? [...el.children].map(li => '・' + plain(li)).join('\n') : el.tagName === 'OL' ? [...el.children].map((li, i) => `${i + 1}. ${plain(li)}`).join('\n') : plain(el)).join('\n\n');
  $('#l-copy').addEventListener('click', async e => {
    const b = e.currentTarget, ok = await copyText(letterText());
    b.textContent = ok ? 'コピーしました' : 'コピーできませんでした'; setTimeout(() => b.textContent = '文をコピー', 2200);
  });
  const letterHtml = () => `<section class="pl">${$('#ltext').innerHTML}</section>`;
  $('#l-pdf').addEventListener('click', () => { if (inLine) { $('#l-note').hidden = false; return; } doPrint(letterHtml()); });

  function doPrint(html, landscape){
    $('#pgsize').textContent = `@page{size:A4 ${landscape ? 'landscape' : 'portrait'};margin:14mm 12mm}`;
    $('#print').innerHTML = html;
    setTimeout(() => window.print(), 60);
  }
  window.addEventListener('afterprint', () => { $('#print').innerHTML = ''; });

  // ── 締め切り（取りまとめ役が画面から変えられる）
  // soft＝締め切りは目安（過ぎても閉じず、追加の署名として受け付ける）
  let DEADLINE = '';
  function applyDeadline(d, closed, soft){
    DEADLINE = d || '';
    const el = $('#due'), row = el.closest('[data-due]') || el, dt = row.querySelector('dt');
    if (dt) dt.innerHTML = soft && DEADLINE ? '締め切り<span class="dt-sub">（目安）</span>' : '締め切り';
    if (DEADLINE) { const l = daysLeft(DEADLINE); el.innerHTML = esc(fmtDate(DEADLINE)) + (closed ? '' : l > 0 ? ` <span class="left">あと${l}日</span>` : l === 0 ? ' <span class="left">今日まで</span>' : soft ? ' <span class="left">追加で受付中</span>' : ''); row.hidden = false; }
    else row.hidden = true;
    document.body.classList.toggle('closed', !!closed); updBar(); renumber();
  }
  // ── 取りまとめ役が隠した欄（12/20 本人「署名・アンケートの表示・非表示ボタン」）
  //   印は html の no-sign・no-sv（見た目は style.css）。受け口の返事を端末に覚え、次に開いた時は index.html の頭の1行が先に付ける
  const VIS_KEY = 'taisou-vis';
  function applyVis(hs, hv){
    const h = document.documentElement.classList;
    h.toggle('no-sign', !!hs); h.toggle('no-sv', !!hv); h.remove('vis-wait');
    store.set(VIS_KEY, JSON.stringify({s: hs ? 1 : 0, v: hv ? 1 : 0}));
    renumber(); updBar();
  }
  // 見出しと目次の「一・二・三…」を、いま出ている欄だけで詰めて振り直す
  const KN = '一二三四五六七八九';
  function renumber(){
    // 見出しまで隠れた節（署名を隠して取り消しの欄だけ残した時）は数えない
    const seen = el => el && getComputedStyle(el).display !== 'none';
    $$('main > section.part').filter(s => seen(s) && seen(s.querySelector('h2'))).forEach((s, i) => {
      const k = s.querySelector('h2 .kn'), r = document.querySelector(`.rail a[href="#${s.id}"] .kn`);
      if (k) k.textContent = KN[i] || ''; if (r) r.textContent = KN[i] || '';
    });
  }
  // 受け口から、数・締め切り・隠した欄を読む（始まりと、隠した欄に送ってしまった時と、管理画面で変えた時）
  async function loadCount(){
    if (!ENDPOINT) return null;
    const j = await (await fetch(ENDPOINT + '?action=count', {cache: 'no-store'})).json();
    if (!j || !j.ok) return null;
    // 署名の数は SHOW_MIN（50名）を超えてから出す（受け口もそれまでは数を返さない。古い受け口が数を返す間の守りも兼ねる）
    const shown = typeof j.count === 'number' && j.count > SHOW_MIN;
    if (shown) $('#cnt').textContent = j.count;
    $('#count').hidden = !shown;
    applyDeadline(j.deadline || '', !!j.closed, !!j.soft);
    applyVis(!!j.hideSign, !!j.hideSv);
    return j;
  }
  // 公開のページと外に貼る文に署名の数を出すのは、この数を超えてから（受け口 コード.gs の SHOW_MIN と同じ数にする）
  const SHOW_MIN = 50;
  // 受付日時（+09:00 付きの文字）を、日本時間の日付 YYYY-MM-DD にする
  const jstDay = ts => { const t = Date.parse(ts); return isNaN(t) ? '' : new Date(t + 9 * 3600e3).toISOString().slice(0, 10); };

  // ── 取りまとめ役の画面
  let AD = null, TPL = [];
  const SVC = A.Q.filter(q => q.type === 'one' || q.type === 'many');
  const SVT = A.Q.filter(q => q.type === 'text');
  const SGC = S.Q.filter(q => q.type === 'one' || q.type === 'many');
  const byTs = (a, b) => new Date(a.ts) - new Date(b.ts);
  // 機械よけの見えない欄に字が入っていた送り（ブラウザの自動入力のこともあるので、捨てずに印だけ付けて呼びかけ人が判断する）
  const CHK_TXT = '要確認（機械の送信かもしれません）';
  const normSign = rows => rows.map(r => ({id: String(r.id || ''), ts: r.ts, name: String(r.name || ''), key: r.key ? String(r.key) : nkey(r.name), status: list(r.status), status_other: r.status_other || '', area: r.area || '', sep: !!r.sep, chk: !!r.chk})).sort(byTs);
  const normSv = rows => rows.map(r => { const o = {id: String(r.id || ''), ts: r.ts, hide: list(r.hide), chk: !!r.chk}; A.Q.forEach(q => { o[q.id] = q.type === 'many' ? list(r[q.id]) : String(r[q.id] ?? ''); if (q.other) o[q.id + '_other'] = r[q.id + '_other'] || ''; }); return o; }).sort(byTs);
  // 同じ名前は1つに数える（「別の人」にした行は全部数える。その後に届いた印のない同じ名前は、決めるまで2件目として数えない＝受け口の signTotal_ と同じ）
  const uniq = rows => { const seen = new Set(); return rows.filter(r => { if (r.sep) { seen.add(r.key); return true; } if (seen.has(r.key)) return false; seen.add(r.key); return true; }); };
  const groups = rows => { const g = new Map(); rows.forEach(r => { if (!g.has(r.key)) g.set(r.key, []); g.get(r.key).push(r); }); return [...g.values()].filter(a => a.length > 1); };
  // アンケートは、同じお名前の回答は日時のいちばん新しい1件だけを数える（「前の回答を直す」と同じ扱い・別の端末から答え直した時も二重にしない）。お名前のない回答はそのまま。表と全回答の控えは全部残す（12/19 本人）
  const svLatest = rows => { const last = new Map(); rows.forEach(r => { const k = nkey(r.name); if (k) last.set(k, r); }); return rows.filter(r => { const k = nkey(r.name); return !k || last.get(k) === r; }); };
  // アンケートに答えた方のお名前（同じお名前は1つ・名前の順）＝集計の PDF の最後の一覧と、モザイクのお一人ずつの並び
  const svPeople = () => { const seen = new Set(); return svLatest(AD.sv).map(r => String(r.name || '').trim()).filter(s => s && !seen.has(nkey(s)) && seen.add(nkey(s))).sort((x, y) => x.localeCompare(y, 'ja')); };
  // ── 集計の PDF のお名前のモザイク（12/27 本人「管理画面で全体オンオフ・個別でこの人のモザイクだけ消したい／したい」）
  //   決めは受け口に置く（ほかの端末で開いても同じ）。お名前そのものは送らず、そろえたお名前から作る12字の印で決める
  //   all＝全員にかける・list＝最後の一覧にもかける・exc＝全体の決めと逆にした方の印
  const MZ_RE = /^[0-9a-f]{12}$/;
  const mzKey = s => { const k = nkey(s); if (!k) return ''; let a = 2166136261, b = 5381; for (let i = 0; i < k.length; i++) { const c = k.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return ((a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')).slice(0, 12); };
  const mzNorm = m => ({all: !!m && m.all === true, list: !(m && m.list === false), exc: m && Array.isArray(m.exc) ? [...new Set(m.exc.filter(k => typeof k === 'string' && MZ_RE.test(k)))] : []});
  const mzOn = s => { const k = mzKey(s); return !!k && AD.mz.all !== AD.mz.exc.includes(k); };
  // 灰色の升目の絵（字は入れない＝PDF にお名前の字が残らない）。幅はお名前の長さによらず同じ
  let mzSeed = 20261224;
  const mzImg = () => { let r = ''; for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) { mzSeed = (mzSeed * 48271) % 2147483647; const g = Math.round(105 + mzSeed / 2147483647 * 115); r += `<rect x="${x}" y="${y}" width="1.03" height="1.03" fill="rgb(${g},${g},${g})"/>`; } return `<svg class="mz-img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 2" preserveAspectRatio="none" shape-rendering="crispEdges" style="display:inline-block;width:4.4em;height:1.1em;vertical-align:-0.2em">${r}</svg>`; };
  function totals(){ const u = uniq(AD.sign), web = u.length, paper = AD.paper || 0; return {u, web, paper, total: web + paper, ward: u.filter(r => r.area === AREA[0]).length, nq: svLatest(AD.sv).length}; }
  // 目安の締め切りの時は、ウェブの署名を「目安の日まで（1回目）」と「その後（追加）」に分ける（同じ名前は全体で1つ＝重ならない）
  const dlMD = s => s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : '';
  // 目安の時か、締め切りの日より後の署名が1件でもある時（目安を外して締めた後も、追加の分を出せる）
  const splitOK = () => !!(AD && AD.deadline && (AD.soft || AD.sign.some(r => jstDay(r.ts) > AD.deadline)));
  function signParts(t){ const later = r => { const d = jstDay(r.ts); return !!d && d > AD.deadline; }; return {first: t.u.filter(r => !later(r)), more: t.u.filter(later)}; }
  function tally(rows, q){ return q.choices.map(valOf).map(v => [showOf(q, v), rows.filter(r => [].concat(r[q.id]).includes(v)).length]); }
  function ageStat(rows){ const nums = rows.flatMap(r => r.q13.map(Number)); return {n: nums.length, avg: nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0}; }
  const shortV = v => { const m = String(v).match(/^(\S+曜日) (\S+) (.+)$/); return m ? `${m[1].replace('曜日', '')} ${m[2]} ${m[3]}` : v; };
  function chartHTML(rows, q){
    const n = rows.length; let extra = '';
    if (q.id === 'q13') { const s = ageStat(rows); extra = s.n ? `<em>平均 ${s.avg.toFixed(1)} 歳（${s.n} 人分）</em>` : ''; }
    if (q.id === 'area' || q.id === 'q14') extra = `<em>区内に住んでいる ${rows.filter(r => r[q.id] === AREA[0]).length} ${q.id === 'area' ? '名' : '件'}</em>`;
    return `<figure class="chart"><figcaption>${esc(q.short)}${extra}</figcaption>${tally(rows, q).map(([l, c]) => `<div class="hb"><span>${esc(shortV(l))}</span><span class="t"><i style="width:${pct(c, n)}%"></i></span><span class="n">${c}<small>${pct(c, n)}%</small></span></div>`).join('')}</figure>`;
  }
  function tplTexts(t){
    const now = new Date(), dl = AD.deadline ? fmtDate(AD.deadline) : '〇月〇日（〇）', left = AD.deadline ? daysLeft(AD.deadline) : null, soft = AD.soft && !!AD.deadline;
    const push = soft
      ? (left === null || left < 0 ? '引き続き、追加の署名とアンケートを受け付けています。' : left === 0 ? '今日が、1回目のとりまとめの目安の日です。' : `1回目のとりまとめの目安（${dl}）まで、あと${left}日です。`)
      : (left === null || left < 0 ? '締め切りが近づいてきました。' : left === 0 ? '署名とアンケートは、今日が締め切りです。' : `締め切り（${dl}）まで、あと${left}日です。`);
    // 署名が SHOW_MIN（50名）を超えるまでは、外に貼る文にも数を入れない（ページと同じ決まり）
    const show = t.total > SHOW_MIN;
    const sp = soft && splitOK() ? signParts(t) : null, firstTotal = sp ? sp.first.length + t.paper : t.total;
    const thanksN = show ? 'ここまで署名 ' + t.total + '名・アンケート ' + t.nq + '件、本当にありがとうございます。' : 'ここまでご協力いただいた皆さま、本当にありがとうございます。';
    const tpl = [
      ['途中経過', `署名とアンケートへのご協力、ありがとうございます。\n${show ? `${now.getMonth() + 1}月${now.getDate()}日 ${now.getHours()}時の時点で、署名 ${t.total}名（うち新宿区にお住まいの方 ${t.ward}名）、アンケート ${t.nq}件が集まりました。` : '署名とアンケートが、少しずつ集まっています。'}\nまだの方は、お手すきの時にお願いします。署名は名前だけで30秒です。アンケートは任意で、声を届けたい方だけで大丈夫です（約3分）。\n施設・区・先生への個別のお問い合わせは控えて、窓口は呼びかけ人にお任せください。\n${soft ? `締め切りの目安：${dl}（過ぎても、追加の署名として受け付けます）` : `締め切り：${dl}`}\n${shareUrl}`],
      ['ほかのグループ・SNS に広める時', `区の施設で続いてきた、子どもの体操教室の継続・再開を願う、保護者有志の署名です。\nどなたかを責めるためではなく、子どもたちと先生が、これまでどおり教室を続けられるように集めています。\n施設・区・先生への個別のお問い合わせや、どなたかを探す投稿はご遠慮ください。窓口は保護者有志の呼びかけ人に一本化しています。\n署名は名前だけで30秒です（お名前は公開されません）。\n${shareUrl}`],
      ['締め切り前のひと押し', `${push}\n${thanksN}\nご家族の方も、お一人ずつ署名できます。\n${shareUrl}`],
      [soft ? 'お礼（1回目のとりまとめのあと）' : 'お礼（締め切りのあと）', `署名とアンケートへのご協力、本当にありがとうございました。\n${show ? `署名 ${firstTotal}名${soft ? `（${dl}までの分）` : ''}、アンケート ${t.nq}件をお預かりしました。` : '皆さまの署名とアンケートを、大切にお預かりしました。'}\n要望書に添えて、新宿区と運営会社へ届けます。その後の様子は、このオープンチャットでお知らせします。${soft ? `\nまだの方の署名も、引き続き追加で受け付けています。\n${shareUrl}` : ''}`]
    ];
    if (soft) tpl.push(['追加のお願い（1回目の提出のあと）', `1回目の要望書の提出のあとも、追加の署名とアンケートを受け付けています。\n${thanksN}\nまだの方、ご家族の方も、お一人ずつ署名できます。署名は名前だけで30秒です。\n${shareUrl}`]);
    return tpl;
  }
  // 自由に書く答え：ふだんは閉じた1つの引き出し。開くと「問いごと」と「答えた人ごと」の2つの仕分けが並ぶ
  //   問いごと＝その問いの答えを全部（長い答えは3行まで＋続きを読む）。「全部ひらく」で全部の問いを一度に開く（＝全体）
  //   人ごと＝その人の答えだけを全文で。下に「この方の答えを PDF に」
  //   開いた所は、載せる・載せないを押して描き直しても開いたまま（VSTATE＝引き出し・VOPEN＝続きを読む）
  const VOPEN = new Set(), VSTATE = new Set();
  const vLi = (txt, key, head, btn, off, full) => { const o = full || VOPEN.has(key); return `<li class="${off ? 'off' : ''}${o ? ' open' : ''}" data-v="${esc(key)}"><div class="vh">${head}${btn}</div><div class="vb"><span class="vx">${esc(txt)}</span>${full ? '' : `<button type="button" class="vmore" aria-expanded="${o}" hidden>${o ? '閉じる' : '続きを読む'}</button>`}</div></li>`; };
  const vBtn = (r, f) => { const h = r.hide.includes(f); return `<button type="button" class="vt" data-id="${esc(r.id)}" data-f="${f}" aria-pressed="${h}">${h ? '載せる' : '載せない'}</button>`; };
  const vWho = r => String(r.name || '').trim() || '（お名前なし）';
  // 同じお名前で答え直した時の前の回答（数えない）には印を付ける
  const vOld = (r, latest) => latest.has(r) ? '' : '<span class="vtag">前の回答・数えない</span>';
  // その人の答え＝自由に書く問い＋「その他」の中身
  const vItems = r => [...SVT.filter(q => r[q.id]).map(q => ({f: q.id, t: r[q.id], label: q.short, can: true})), ...SVC.filter(q => q.other && r[q.id + '_other']).map(q => ({f: q.id + '_other', t: r[q.id + '_other'], label: q.no + '「その他」の中身', can: false}))];
  // 問いごとの仕分け＝自由に書く問い（載せない を選べる）＋「その他」の中身のある問い
  const vGroups = sv => [...SVT.map(q => ({f: q.id, label: q.short, can: true})), ...SVC.filter(q => q.other).map(q => ({f: q.id + '_other', label: q.no + '「その他」の中身', can: false}))].map(g => Object.assign(g, {a: sv.filter(r => r[g.f])})).filter(g => g.a.length);
  const vDet = (k, cls, name, meta, body) => `<details class="vp${cls}" data-s="${esc(k)}"${VSTATE.has(k) ? ' open' : ''}><summary><span class="vp-n">${name}</span><span class="vp-m">${meta}</span></summary>${body}</details>`;
  function renderFree(){
    // 開いた直後に描き直しても閉じないよう、いまの画面の開け閉めを先に拾い直す
    $$('#c-free details[data-s]').forEach(d => { if (d.open) VSTATE.add(d.dataset.s); else VSTATE.delete(d.dataset.s); });
    const sv = AD.sv, latest = new Set(svLatest(sv)), ppl = sv.map(r => [r, vItems(r)]).filter(([, it]) => it.length), gs = vGroups(sv);
    const nAns = ppl.reduce((s, [, it]) => s + it.length, 0), nPpl = new Set(ppl.map(([r]) => nkey(r.name) || '#' + r.id)).size;
    const head = r => `<span class="vn">${esc(vWho(r))}</span>${r.ts ? `<span class="vd">${esc(mdhm(r.ts))}</span>` : ''}${vOld(r, latest)}`;
    const byQ = gs.map(g => {
      const off = g.can ? g.a.filter(r => r.hide.includes(g.f)).length : 0;
      return vDet('que:' + g.f, ' vq', esc(g.label), `${g.a.length} 件${off ? `・載せない ${off}` : ''}`, `<ol class="voices">${g.a.map(r => vLi(r[g.f], r.id + ':' + g.f, head(r), g.can ? vBtn(r, g.f) : '', g.can && r.hide.includes(g.f))).join('')}</ol>`);
    }).join('');
    const byP = ppl.map(([r, it]) => {
      const off = it.filter(x => x.can && r.hide.includes(x.f)).length;
      return vDet('per:' + r.id, '', esc(vWho(r)), `${r.ts ? esc(mdhm(r.ts)) + '・' : ''}${it.length} 件${off ? `・載せない ${off}` : ''}`,
        `${vOld(r, latest) ? `<p class="vp-old">${vOld(r, latest)}</p>` : ''}<ol class="voices">${it.map(x => vLi(x.t, r.id + ':' + x.f + ':per', `<span class="vn">${esc(x.label)}</span>`, x.can ? vBtn(r, x.f) : '', x.can && r.hide.includes(x.f), true)).join('')}</ol><div class="vp-f"><button type="button" class="vpdf" data-id="${esc(r.id)}">この方の答えを PDF に</button></div>`);
    }).join('');
    const allOn = gs.length > 0 && gs.every(g => VSTATE.has('que:' + g.f));
    // 人ごとの一覧の下に「全員分の答えを PDF に」（下の PDF・データの「全員分の PDF」と同じ物・12/20 本人）。自由記入のない方も含めた、アンケートに答えた方全員
    const nAll = new Set(sv.map(r => nkey(r.name) || '#' + r.id)).size;
    const allPdf = `<div class="vp-all"><button type="button" class="vpdf-all">全員分の答えを PDF に</button><small>アンケートに答えた ${nAll} 人全員の答えを、1人ずつ区切って1つの PDF にします</small></div>`;
    $('#c-free').innerHTML = `<details class="vgrp" data-s="top"${VSTATE.has('top') ? ' open' : ''}><summary><span class="vg-t"><span class="vg-top"><b class="vg-tag">生の声</b><em>${nPpl} 人・${nAns} 件</em></span><b class="vg-h">自由に書かれた意見</b><small class="vg-hint">※プルダウン（タップで一覧が出ます）</small></span><i class="vg-arr" aria-hidden="true"></i></summary>${ppl.length
      ? `<div class="vhd"><b>問いごとに読む</b><button type="button" class="vall-t" aria-pressed="${allOn}">${allOn ? '全部とじる' : '全部ひらく'}</button></div>${byQ}<div class="vhd"><b>答えた人ごとに読む</b><em>${nPpl} 人</em></div>${byP}${allPdf}`
      : '<p class="none">まだありません。</p>'}</details>`;
    fitSoon();
  }
  // 「全部ひらく／全部とじる」の文字を、問いの引き出しの開き具合に合わせる
  function vAllSync(){
    const b = $('#c-free .vall-t'); if (!b) return;
    const on = $$('#c-free .vq').every(d => d.open);
    b.textContent = on ? '全部とじる' : '全部ひらく'; b.setAttribute('aria-pressed', on);
  }
  // PDF・データの所：1人分の選び口（新しく答えた順・同じお名前は1つにまとめる）と、全員分の数
  function renderOuts(){
    const sel = $('#o-who'), b = $('#o-svone'), sa = $('#o-svall small'), pick = new Map();
    [...AD.sv].reverse().forEach(r => { const k = nkey(r.name) || '#' + r.id; if (!pick.has(k)) pick.set(k, r); });
    if (sa) sa.textContent = `${pick.size} 人分${AD.sv.length > pick.size ? `（答え直しを含めて ${AD.sv.length} 件）` : ''}。1人ずつ区切って、全部の答えを並べます`;
    if (!sel) return;
    const cur = sel.value, list = [...pick.values()];
    sel.innerHTML = `<option value="">お名前を選ぶ（${list.length} 人・新しく答えた順）</option>` + list.map(r => { const n = svSame(r).length; return `<option value="${esc(r.id)}">${esc(vWho(r))}${r.ts ? `　${esc(mdhm(r.ts))}` : ''}${n > 1 ? `（${n} 回答えた）` : ''}</option>`; }).join('');
    sel.value = list.some(r => r.id === cur) ? cur : '';
    if (b) b.disabled = !sel.value;
  }
  // 行数は画面の幅で変わるので、描いた後と幅が変わった時に測り直す
  function fitVoices(){
    const xs = $$('#c-free li[data-v]').map(li => [li, li.querySelector('.vx'), li.querySelector('.vmore')]).filter(([, x, b]) => x && b);
    const need = xs.map(([li, x]) => li.classList.contains('open') || x.scrollHeight > x.clientHeight + 2);
    xs.forEach(([, , b], i) => { b.hidden = !need[i]; });
  }
  let fitRq = 0;
  const fitSoon = () => { if (!fitRq) fitRq = requestAnimationFrame(() => { fitRq = 0; fitVoices(); }); };
  let fitT = 0;
  addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(() => { if (document.body.classList.contains('admin-on')) fitVoices(); }, 150); });
  function renderAdmin(){
    const t = totals(), dist = AD.dist, sp = splitOK() ? signParts(t) : null;
    $('#k-s').textContent = t.total; $('#k-s2').textContent = `ウェブ ${t.web}・紙 ${t.paper}` + (sp ? `（ウェブのうち ${dlMD(AD.deadline)}まで ${sp.first.length}・その後の追加 ${sp.more.length}）` : '');
    // 前の版の index.html が残っていても止まらないよう、新しい部品は「あれば」触る
    const parts = $('#o-parts'), s0 = $('#o-sign small'), s1 = $('#o-sign1 small'), s2 = $('#o-sign2 small');
    if (parts) parts.hidden = !sp;
    if (s0) s0.textContent = sp ? '1回目と追加を合わせた全部（2回目の提出には「追加の分」を使う）' : '要望の文・署名の数・署名者の一覧（同じ名前は1つ）';
    if (sp && s1) s1.textContent = `ウェブで${fmtDate(AD.deadline)}までに届いた ${sp.first.length} 名（紙の署名は入りません）`;
    if (sp && s2) s2.textContent = `ウェブで${dlMD(AD.deadline)}より後に届いた ${sp.more.length} 名・1回目と重なりません（紙は入りません）`;
    renderOuts();
    // 各所にちらした PDF のボタン（12/20 本人「各所にちらしてもいい」）：いちばん下の「PDF・データ」の同じボタンの字と、出す・出さないを写す
    $$('#admin [data-go]').forEach(b => { const o = $('#' + b.dataset.go); b.hidden = !o || !!o.closest('[hidden]'); if (o) b.innerHTML = o.innerHTML; });
    $('#k-w').textContent = t.ward; $('#k-q').textContent = t.nq;
    // 回答率は2つ（12/20 本人「両方出しておくか」）
    //   大きい数＝署名の数に対するアンケートの数（上の「署名」と「アンケート」の数どうしの割り算・いつでも出る）
    //     ※名前で照らす数え方にはしない（アンケートだけ答えて署名していない方もいて、上の2つの数と合わなく見えるため）
    //   下の小さい字＝配った人数に対する割合（「設定」に配った人数を入れた時だけ）
    const sRate = pct(t.nq, t.total), rate = dist ? pct(t.nq, dist) : 0;
    $('#k-rate').textContent = t.total ? sRate : '—'; $('#k-bar').style.width = Math.min(100, t.total ? sRate : 0) + '%';
    const r1 = $('#k-rate1'), r2 = $('#k-rate2');
    // 言葉の途中で折れないよう、ひとかたまりの所は nobr で包む（中身は数だけ）
    if (r1) r1.innerHTML = t.total ? `署名 ${t.total} 名に対して、<span class="nobr">アンケート ${t.nq} 件</span>` : '署名がまだありません';
    if (r2) r2.innerHTML = dist ? `配った ${dist} 人に対しては <span class="nobr">${rate}%（${t.nq} 件）</span>` : '配った人数に対しては —（「設定」に入れると出ます）';
    // 棒の下の一文＝棒の説明だけ（棒は大きい数と同じ「署名に対する割合」。配った人数の割合は箱の中の2行目に出す）
    $('#k-note').textContent = t.total ? `棒は、署名に対するアンケートの割合（${sRate}%）です。` : '署名が入ると、棒に割合が出ます。';
    // 機械よけの欄に字があった送りの数（捨てずに残してある。中身を見て判断してもらう）
    const kc = $('#k-chk');
    if (kc) { const ns = AD.sign.filter(r => r.chk).length, nq = AD.sv.filter(r => r.chk).length; kc.hidden = !(ns + nq); kc.textContent = `要確認の送りがあります（署名\u00A0${ns}\u00A0件・アンケート\u00A0${nq}\u00A0件）。機械よけの欄に字が入っていました。ブラウザの自動入力のこともあるので、数には入れています。表（CSV）の「確かめ」の列で中身を見てください。`; }
    $('#set-dist').value = dist || ''; $('#set-paper').value = AD.paper || ''; $('#set-dead').value = AD.deadline || ''; if ($('#set-soft')) $('#set-soft').checked = !!AD.soft;
    renderVis();
    renderMz();
    TPL = tplTexts(t);
    $('#tpls').innerHTML = (t.total > SHOW_MIN ? '' : `<p class="ad-note">署名が${SHOW_MIN}名を超えるまでは、文の見本に数を入れていません（公開のページにも数を出していません）。</p>`) + TPL.map(([h, x], i) => `<div class="tpl"><div class="tpl-h"><b>${esc(h)}</b><button type="button" class="btn" data-i="${i}">コピー</button></div><div class="tx">${esc(x)}</div></div>`).join('');
    const gs = groups(AD.sign);
    $('#dup-n').textContent = gs.length ? `${gs.length} 組` : '';
    // 「別の人」にした後に同じ名前が届いた組は、どちらも押していない形で見せる（後の1件は、決めるまで数えない）
    $('#c-dup').innerHTML = gs.length ? gs.map(g => { const names = [...new Set(g.map(r => r.name))].join(' ／ '), allSep = g.every(r => r.sep), noneSep = g.every(r => !r.sep), k = esc(g[0].key);
      return `<div class="dup"><div><b>${esc(names)}</b><span>${g.map(r => mdhm(r.ts)).join('・')}　${g.length} 件${allSep || noneSep ? '' : '・後から同じ名前が届きました。どちらか押してください'}</span></div><div class="seg" role="group" aria-label="数え方"><button type="button" data-k="${k}" data-sep="0" aria-pressed="${noneSep}">同じ人・1つに数える</button><button type="button" data-k="${k}" data-sep="1" aria-pressed="${allSep}">別の人・${g.length}つ数える</button></div></div>`; }).join('') : '<p class="none">いまは ありません。</p>';
    const all = [...t.u.map(r => ['s', r.ts]), ...AD.sv.map(r => ['q', r.ts])];
    const by = {}; all.forEach(([k, ts]) => { const d = dkey(ts); by[d] = by[d] || {s: 0, q: 0}; by[d][k]++; });
    const keys = Object.keys(by).sort(), days = [];
    if (keys.length) { const d = new Date(keys[0] + 'T00:00'), last = new Date(keys[keys.length - 1] + 'T00:00'); while (d <= last && days.length < 31) { days.push(dkey(d)); d.setDate(d.getDate() + 1); } }
    const mx = Math.max(1, ...days.map(k => Math.max((by[k] || {}).s || 0, (by[k] || {}).q || 0)));
    $('#c-days').innerHTML = days.map(k => { const c = by[k] || {s: 0, q: 0}; return `<div><b>${c.s}・${c.q}</b><span class="pair"><i class="s" style="height:${Math.max(2, c.s / mx * 104)}px"></i><i class="q" style="height:${Math.max(2, c.q / mx * 104)}px"></i></span>${md(k + 'T00:00')}</div>`; }).join('');
    $('#k-days').textContent = days.length ? `${md(days[0] + 'T00:00')}〜${md(days[days.length - 1] + 'T00:00')}` : '';
    $('#c-sv').innerHTML = SVC.map(q => chartHTML(svLatest(AD.sv), q)).join('');
    renderFree();
    $('#c-sign').innerHTML = SGC.map(q => chartHTML(t.u, q)).join('');
    renderLetter();   // 紙の数などを直したら、要望書の「記」もすぐ今の数にする
  }
  // pw を渡した時はそれを使う（保存を待つ間に閉じても、その保存は送り切る）
  async function adminDo(body, pw){
    if (!ENDPOINT) return {ok: true};
    const j = await post(Object.assign({pw: pw || (AD && AD.pw)}, body));
    if (!j || !j.ok) throw new Error((j && j.error) || 'ng');
    return j;
  }
  // 要望書は公開のページに置かず、合言葉で開いた時だけ表から読み込む
  // 本文（表）の前に日付・宛先・差出人・表題、後ろに「記」（署名簿の人数・アンケートの件数は自動）を付ける
  function renderLetter(){ if (!AD) return; let h = '', ul = false; AD.letter.forEach(r => { const k = r && r.k, x = esc(r && r.x); if (k === 'li') { if (!ul) { h += '<ul>'; ul = true; } h += `<li>${x}</li>`; return; } if (ul) { h += '</ul>'; ul = false; } h += `<p${k === 'h' ? ' class="h"' : k === 'r' ? ' class="r"' : ''}>${x}</p>`; }); if (ul) h += '</ul>'; const box = $('#ltext'); if (!box) return; box.innerHTML = h ? frameTop(ltCur()) + h + frameEnd() : '<p>（表の「要望書」のシートが空です）</p>'; }

  // ── 要望書の外枠（日付・宛先・差出人など）。取りまとめ役が欄で直し、テンプレとして10個まで受け口に残す
  const LT_MAX = 10;
  const LT_LEN = {nm: 30, d: 10, ttl: 80, co: 60, cot: 30, con: 40, ku: 40, grp: 60, rep: 40, ct: 100};
  const LT_NEW = () => ({nm: '', d: '', ttl: '新宿スポーツセンター体操教室の継続・再開に関する要望書', co: '', cot: '代表取締役', con: '', ku: '', grp: '新宿スポーツセンター体操教室 保護者有志一同', rep: '', ct: ''});
  const LT_PH = {ttl: '表題', co: '運営会社の名前', cot: '役職', con: 'お名前', ku: '担当課の名前', grp: '差出人の名前', rep: 'お名前', ct: 'メールなど'};
  let LT = [], LTI = 0, ltQ = Promise.resolve();   // LT＝10個の枠（null＝空き）・LTI＝いま開いている枠・ltQ＝保存を1つずつ順に送る
  const ltCur = () => LT[LTI] || (LT[LTI] = LT_NEW());
  const ltS = (t, k) => String((t && t[k]) || '').trim();
  const ltV = (t, k) => { const v = ltS(t, k); return v ? esc(v) : `<span class="ph">${LT_PH[k]}</span>`; };
  const ltDate = t => { const d = ltS(t, 'd'); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) { const [y, m, dd] = d.split('-').map(Number); return wareki(new Date(y, m - 1, dd)); } return wareki(new Date()); };
  // 表題は言葉の切れ目でだけ折る（長くしても「要望/書」のような泣き別れにしない）
  const phrase = s => { try { const sg = new Intl.Segmenter('ja', {granularity: 'word'}); return [...sg.segment(s)].map(x => esc(x.segment)).join('<wbr>'); } catch (e) { return esc(s); } };
  function frameTop(t){
    // 宛先は書いた方だけを出す（両方とも空なら、両方を赤で出す）
    const co = ltS(t, 'co') || ltS(t, 'con'), ku = ltS(t, 'ku'), both = !co && !ku, grp = ltS(t, 'grp'), ttl = ltS(t, 'ttl');
    return `<p class="r">${ltDate(t)}</p>`
      + (co || both ? `<p class="to">${ltV(t, 'co')}<br>${ltV(t, 'cot')} ${ltV(t, 'con')} 様</p>` : '')
      + (ku || both ? `<p class="to">新宿区 ${ltV(t, 'ku')} 御中</p>` : '')
      + `<p class="r fr">${grp ? grp.split(/\s+/).map(esc).join('<br>') : ltV(t, 'grp')}<br>代表 ${ltV(t, 'rep')}<br>連絡先 ${ltV(t, 'ct')}</p>`
      + `<p class="ttl">${ttl ? phrase(ttl) : ltV(t, 'ttl')}</p>`;
  }
  function frameEnd(){
    const tt = totals();
    return `<p class="ki">記</p><ol class="att"><li>署名簿　${tt.total} 名${tt.paper ? `（ウェブ ${tt.web} 名・紙 ${tt.paper} 名）` : ''}</li>${tt.nq ? `<li>保護者アンケートの結果　${tt.nq} 件</li>` : ''}</ol><p class="r">以上</p>`;
  }
  // 前の版の index.html が端末に残っていても止まらないよう、テンプレの部品は「あれば」触る
  const on = (s, ev, f) => { const el = $(s); if (el) el.addEventListener(ev, f); };
  const ltSt = (m, ng) => { const s = $('#lt-st'); if (!s) return; s.textContent = m; s.classList.toggle('ng', !!ng); };
  // 消している間は、テンプレのボタン・選び口・欄を押せなくする
  const ltLock = b => $$('.lt button, #lt-sel, #lt-f [data-k]').forEach(el => { el.disabled = b; });
  let ltBusy = false;
  function ltSelect(){ const s = $('#lt-sel'); if (!s) return; s.innerHTML = LT.map((t, i) => t ? `<option value="${i}"${i === LTI ? ' selected' : ''}>${i + 1}　${esc(t.nm || '名前なし')}</option>` : '').join(''); }
  function ltOpen(i){ LTI = i; const t = ltCur(); $$('#lt-f [data-k]').forEach(el => { el.value = t[el.dataset.k] || ''; }); ltSelect(); renderLetter(); }
  // 前の保存がしくじっても、次の保存は止めない
  const ltRun = f => (ltQ = ltQ.catch(() => {}).then(f));
  const ltKeep = (arr = LT) => { if (!ENDPOINT) store.set('taisou-ltpl', JSON.stringify(arr)); };
  // 送る時の最新の中身を、その枠に保存する（途中で別のテンプレに切り替えても、枠は取り違えない）
  // 合言葉と10個の枠は呼んだ時に取っておく＝保存を待つ間に「閉じる」を押しても、最後の直しは送り切る
  const ltSave = i => {
    const pw = AD && AD.pw, arr = LT; if (!pw) return ltQ;
    return ltRun(async () => {
      const t = arr[i]; if (!t) return;
      ltSt('保存中…');
      try { await adminDo({action: 'ltpl', i, t: Object.assign({}, t)}, pw); ltKeep(arr); const d = new Date(); ltSt(`保存しました（${pad(d.getHours())}:${pad(d.getMinutes())}）`); }
      catch (x) { ltSt('保存できませんでした。電波の良い所で、欄をもう一度直してください。', true); }
    });
  };
  on('#lt-f', 'input', e => { const k = e.target.dataset.k; if (!k || !AD || ltBusy) return; ltCur()[k] = e.target.value.slice(0, LT_LEN[k]); if (k === 'nm') ltSelect(); renderLetter(); });
  on('#lt-f', 'change', e => { if (e.target.dataset.k && AD && !ltBusy) ltSave(LTI); });
  on('#lt-sel', 'change', e => { if (ltBusy) return; ltOpen(+e.target.value); ltSt(''); });
  function ltMake(t){
    if (!AD || ltBusy) return;
    const i = LT.findIndex(x => !x);
    if (i < 0) { ltSt('テンプレは10個までです。使わない物を消してから作ってください。', true); return; }
    LT[i] = t; ltOpen(i); ltSave(i); const nm = $('#lt-f [data-k="nm"]'); if (nm) nm.focus();
  }
  on('#lt-new', 'click', () => ltMake(LT_NEW()));
  on('#lt-dup', 'click', () => { if (!AD || ltBusy) return; const c = Object.assign({}, ltCur()); c.nm = c.nm ? (c.nm + 'の写し').slice(0, LT_LEN.nm) : ''; ltMake(c); });
  on('#lt-del', 'click', async () => {
    if (!AD || ltBusy) return;
    const i = LTI, name = ltCur().nm || '名前なし', pw = AD.pw, arr = LT;
    if (!confirm(`テンプレ「${name}」を消しますか？（元に戻せません）`)) return;
    ltBusy = true; ltLock(true);
    try { await ltRun(() => adminDo({action: 'ltpl', i, del: true}, pw)); }
    catch (x) { ltBusy = false; ltLock(false); if (AD) ltSt('消せませんでした。もう一度押してください。', true); return; }
    ltBusy = false; ltLock(false);
    arr[i] = null; ltKeep(arr);
    if (!AD || arr !== LT) return;   // 消す間に閉じていたら、何もしない
    if (LTI === i) { const j = LT.findIndex(Boolean); ltOpen(j >= 0 ? j : 0); } else ltSelect();
    ltSt(`「${name}」を消しました`);
  });

  // top＝再読み込みの後に開き直した時に戻す高さ（ふつうに開いた時はいちばん上から）
  function openAdmin(top){
    document.body.classList.add('admin-on'); $('#ad-line').hidden = !inLine; $('#o-note').hidden = !inLine;
    try { history.scrollRestoration = 'manual'; } catch(e) {}   // 管理画面の高さは自分で戻す（ブラウザの戻しとぶつけない）
    LT = Array.from({length: LT_MAX}, (_, i) => { const t = AD.ltpl && AD.ltpl[i]; return t && typeof t === 'object' ? Object.assign({}, t) : null; });
    const j = LT.findIndex(Boolean); ltSt(''); ltOpen(j >= 0 ? j : 0);
    renderAdmin(); updBar();
    if (top > 0) { window.scrollTo(0, top); requestAnimationFrame(() => { if (AD) window.scrollTo(0, top); }); } else window.scrollTo(0, 0);
  }
  // 閉じたら、名前やメールが入る所（印刷用の中身も）を全部空にする
  function closeAdmin(){ guideShut(true); keepDel(); try { history.scrollRestoration = 'auto'; } catch(e) {} document.body.classList.remove('admin-on'); AD = null; VOPEN.clear(); VSTATE.clear(); TPL = []; LT = []; LTI = 0; ltBusy = false; ltLock(false); ['#c-sv', '#c-free', '#c-sign', '#c-days', '#c-dup', '#tpls', '#ltext', '#lt-sel', '#o-who', '#print'].forEach(s => { const el = $(s); if (el) el.innerHTML = ''; }); $$('#lt-f [data-k]').forEach(el => { el.value = ''; }); ltSt(''); mzReset(); updBar(); dispatchEvent(new Event('scroll')); }
  $('#ad-close').addEventListener('click', closeAdmin);

  // 使い方の手引き（12/20 本人「管理画面への暗証番号入力後の画面なら、管理人しかみれないやろ」）
  //   手引きは鍵をかけた形（tebiki.bin）で置き、合言葉が通った時だけ受け口が返す「手引きの鍵」（AD.gk）でここで開ける＝リンクだけでは読めない
  //   手引きの鍵は合言葉とは別の長い乱数（受け口のスクリプト プロパティ GUIDE_KEY）＝束から合言葉を探れない・合言葉を変えても作り直しは要らない
  //   形：'TBK2'（4字）＋IV12＋中身（AES-GCM 256・鍵＝手引きの鍵の SHA-256）＝道具 tebiki_lock.py と同じ
  //   ★GUIDE_KEY を消した・変えた時は、tebiki_lock.py で作り直して上げ直す（それまでは「作り直しが要ります」と出る）
  const GUIDE = 'tebiki.bin?v=20261220y';
  let guideRun = 0;
  // 手引きを出している間は、後ろの画面にキーや指が届かないようにする（Tab で後ろへ抜けない）
  const guideInert = v => { [...document.body.children].forEach(el => { if (el.id !== 'guide') { if (v) el.setAttribute('inert', ''); else el.removeAttribute('inert'); } }); };
  // clear＝中身も捨てる（管理画面を閉じた時）＝枠ごと新しくする（戻るの履歴を増やさない）
  function guideShut(clear){
    const box = $('#guide'), f = $('#guide-f'); if (!box || !f) return;
    box.hidden = true; document.documentElement.classList.remove('guide-on'); guideInert(false);
    if (clear) { guideRun++; const n = f.cloneNode(false); n.removeAttribute('srcdoc'); n.removeAttribute('src'); n.dataset.ok = ''; n.hidden = true; f.replaceWith(n); }
  }
  async function guideOpen(){
    const box = $('#guide'), f = $('#guide-f'), st = $('#guide-st'), x = $('#guide-x');
    if (!AD || !box || !f || !st) return;
    box.hidden = false; document.documentElement.classList.add('guide-on'); guideInert(true); if (x) x.focus();
    if (f.dataset.ok === '1') return;   // 一度開いたら、そのまま見せる
    const run = ++guideRun, gk = AD.gk || '';
    st.textContent = '手引きを開いています…'; st.hidden = false; f.hidden = true;
    let msg = '';
    try {
      if (!(window.crypto && crypto.subtle && window.TextEncoder && window.TextDecoder && window.fetch)) throw new Error('old');
      if (!gk) throw new Error('key');   // 受け口が鍵を返さない（受け口が前の版のまま等）
      let b;
      try {
        const r = await fetch(GUIDE, {cache: 'no-cache'});
        if (!r.ok) throw new Error('net');
        b = new Uint8Array(await r.arrayBuffer());
      } catch (e) { throw new Error('net'); }
      if (b.length < 17 || String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'TBK2') throw new Error('key');
      const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(gk)), 'AES-GCM', false, ['decrypt']);
      let pt;
      try { pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b.slice(4, 16)}, key, b.slice(16)); } catch (e) { throw new Error('key'); }
      const html = new TextDecoder().decode(pt);
      if (run !== guideRun || !AD) return;   // 開いている間に閉じた
      const g = $('#guide-f'); g.dataset.ok = '1'; g.srcdoc = html; g.hidden = false; st.hidden = true;
      return;
    } catch (e) {
      const c = e && e.message;
      msg = c === 'net' ? '手引きを開けませんでした。電波の良い所で、もう一度押してください。'
        : c === 'key' ? '手引きを開けませんでした。手引きの作り直しが要ります。作った人に知らせてください。'
        : 'この画面では手引きを開けません。いつものブラウザ（Chrome や Safari など）で開いてください。';
    }
    if (run !== guideRun) return;
    st.textContent = msg; st.hidden = false;
  }
  // 手引きの枠を読み終えた時：中のリンク（#s6 など）を手引きの中で動かす（手引きの中の台本と同じ受け・台本が先に受けた時は何もしない）
  //   手引き以外の物が入っていたら（読み込みの途中に中のリンクが押された等）、中身を捨てて手引きを開き直す
  let guideRe = 0;
  document.addEventListener('load', e => {
    const f = e.target; if (!f || f.id !== 'guide-f' || f.dataset.ok !== '1') return;
    let d = null; try { d = f.contentDocument; } catch (x) {}
    if (!d || d.URL !== 'about:srcdoc') { guideShut(true); if (guideRe++ < 1) guideOpen(); return; }   // 開き直しは続けて1回まで
    guideRe = 0;
    d.addEventListener('click', ev => {
      if (ev.defaultPrevented) return;
      const a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null; if (!a) return;
      const href = a.getAttribute('href') || ''; ev.preventDefault();
      if (href.charAt(0) !== '#') return;
      const t = d.getElementById(href.slice(1)); if (t) t.scrollIntoView({block: 'start'});
    });
  }, true);
  const guideBack = () => { guideShut(false); const b = $('#ad-guide'); if (b) b.focus(); };
  on('#ad-guide', 'click', guideOpen);
  on('#guide-x', 'click', guideBack);
  document.addEventListener('keydown', e => { const g = $('#guide'); if (e.key === 'Escape' && g && !g.hidden) guideBack(); });

  // 再読み込みしても管理画面のままにする（12/20 本人「リロードしても1時間くらい記憶して」）
  //   合言葉を打って開けた時だけ、このタブの中（sessionStorage）に、打ってから1時間預かる（開き直しでは延ばさない）
  //   「閉じる」を押す・1時間たつ（開いたままでも消す）・合言葉が通らなくなる（締め出しも）・タブを閉じる、で忘れる。ふつうに開いたほかのタブ・ほかの端末には渡らない
  //   ※ブラウザが閉じたタブを開き直した時・タブを複製した時は、ブラウザがこの預かりも戻すので、1時間のうちは開く
  const KEEP = 'taisou-ad', KEEP_Y = 'taisou-ad-y', KEEP_MS = 60 * 60 * 1000, KEEP_WAIT = 20000;
  const ss = {get: k => { try { return sessionStorage.getItem(k); } catch(e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch(e) {} }, del: k => { try { sessionStorage.removeItem(k); } catch(e) {} }};
  let keepT = 0;
  function keepDel(){ clearTimeout(keepT); ss.del(KEEP); ss.del(KEEP_Y); }
  // 預かりを読む：使える時は {pw, exp}・あったが使えない（1時間たった・中身が壊れた）時は 'old'・無い時は null
  function keepGet(){
    const raw = ss.get(KEEP); if (!raw) return null;
    let o = null; try { o = JSON.parse(raw); } catch(e) {}
    const now = Date.now();
    if (o && typeof o.pw === 'string' && o.pw && typeof o.exp === 'number' && o.exp > now && o.exp <= now + KEEP_MS) return o;
    keepDel(); return 'old';
  }
  // 1時間たったら、開いたままでも合言葉を消す（印だけ残し、次に読み込み直した時に「1時間たった」と知らせる）
  function keepArm(exp){ clearTimeout(keepT); keepT = setTimeout(() => { ss.set(KEEP, '{"exp":0}'); ss.del(KEEP_Y); }, Math.max(0, exp - Date.now())); }
  // 読み込み直す直前・裏に回った時に、管理画面の高さと開いていた引き出しを控える（開き直した後に戻す）
  function keepPos(){ if (AD && /"pw"/.test(ss.get(KEEP) || '')) ss.set(KEEP_Y, JSON.stringify({top: Math.round(scrollY), st: [...VSTATE], op: [...VOPEN]})); }
  addEventListener('pagehide', keepPos);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keepPos(); });
  function keepPosTake(){ let pos = null; try { pos = JSON.parse(ss.get(KEEP_Y) || 'null'); } catch(e) {} ss.del(KEEP_Y); return pos && typeof pos === 'object' ? pos : null; }
  // 合言葉の欄を開いて知らせを出し、そこまで動かす
  function gateShow(msg){ const er = $('#gate-err'), g = $('#gate'); er.textContent = msg; er.hidden = false; if (g) { g.open = true; requestAnimationFrame(() => g.scrollIntoView({block: 'center'})); } }

  // auto＝再読み込みの後に、預かった合言葉で開き直す時（預かりの中身 {pw, exp} を渡す）・手で打った時は false
  async function gateOpen(pw, auto){
    const er = $('#gate-err'), go = $('#gate-go');
    er.hidden = true;
    go.disabled = true; go.textContent = '確かめ中…';
    let ok = false, msg = '';
    // 開き直しの時だけ、受け口が返らなければ20秒で打ち切る（白い画面のまま待たせない）
    const ac = auto && typeof AbortController === 'function' ? new AbortController() : null;
    const tm = ac ? setTimeout(() => ac.abort(), KEEP_WAIT) : 0;
    try {
      let res;
      if (ENDPOINT) res = await post({action: 'admin', pw}, ac ? ac.signal : undefined);
      else res = LOCAL_DEMO ? Object.assign({ok: true, gk: 'demo', dist: num(store.get('taisou-dist'), 100), paper: num(store.get('taisou-paper'), 0), deadline: store.get('taisou-deadline') || '', soft: store.get('taisou-soft') === '1', hideSign: store.get('taisou-hide-sign') === '1', hideSv: store.get('taisou-hide-sv') === '1', ltpl: (() => { try { return JSON.parse(store.get('taisou-ltpl') || '[]'); } catch (e2) { return []; } })(), mz: (() => { try { return JSON.parse(store.get('taisou-mz') || 'null'); } catch (e2) { return null; } })()}, demoData()) : {ok: false, error: 'pw'};
      if (!res || !res.ok) {
        const c = res && res.error;
        if (auto && c !== 'busy') keepDel();   // 合言葉が変わった・締め出し中なら、預かった合言葉は捨てる（何度も送って締め出しを長引かせない）
        msg = c === 'locked' ? '何度も違ったため、しばらく開けません。15分ほどしてから試してください。'
          : c === 'busy' ? (auto ? '混み合っています。少し待ってから、ページを読み込み直してください。' : '混み合っています。少し待ってから、もう一度押してください。')
          : (auto ? 'もう一度、合言葉を入れてください。' : '合言葉が違います。');
      } else {
        AD = {sign: normSign(res.sign || []), sv: normSv(res.sv || []), dist: Number(res.dist) || 0, paper: Number(res.paper) || 0, deadline: res.deadline || '', soft: !!res.soft, hideSign: !!res.hideSign, hideSv: !!res.hideSv, letter: Array.isArray(res.letter) ? res.letter : [], ltpl: Array.isArray(res.ltpl) ? res.ltpl : [], pw, gk: typeof res.gk === 'string' ? res.gk : '', mz: mzNorm(res.mz)};
        mzStart(res);
        $('#pw').value = '';
        let top = 0;
        if (auto) {
          // 開き直した時は、読み込み直す前に開いていた引き出しと高さを戻す
          const pos = keepPosTake();
          if (pos) { top = Number(pos.top) || 0; (Array.isArray(pos.st) ? pos.st : []).forEach(k => { if (typeof k === 'string') VSTATE.add(k); }); (Array.isArray(pos.op) ? pos.op : []).forEach(k => { if (typeof k === 'string') VOPEN.add(k); }); }
          keepArm(auto.exp);
        } else {
          const exp = Date.now() + KEEP_MS;   // 1時間は打った時から数える
          ss.del(KEEP_Y); ss.set(KEEP, JSON.stringify({pw, exp})); keepArm(exp);
        }
        document.documentElement.classList.remove('admin-wait');
        openAdmin(top); ok = true;
      }
    } catch (x) { msg = auto ? 'つながりませんでした。電波の良い所で、ページを読み込み直してください。' : 'つながりませんでした。電波の良い所で、もう一度押してください。'; }
    finally { clearTimeout(tm); go.disabled = false; go.textContent = '開く'; document.documentElement.classList.remove('admin-wait'); }
    if (ok) return;
    if (auto) gateShow(msg);   // 開き直せなかった時は、合言葉の欄を開いて見せる
    else { er.textContent = msg; er.hidden = false; }
  }
  $('#gate-f').addEventListener('submit', e => {
    e.preventDefault();
    const pw = $('#pw').value.trim();
    $('#gate-err').hidden = true; if (!pw) return;
    gateOpen(pw, false);
  });

  $('#tpls').addEventListener('click', async e => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    const ok = await copyText(TPL[+b.dataset.i][1]);
    b.textContent = ok ? 'コピーしました' : 'できませんでした'; setTimeout(() => b.textContent = 'コピー', 2000);
  });

  $('#set-save').addEventListener('click', async e => {
    const b = e.currentTarget, ci = v => Math.max(0, Math.min(99999, parseInt(v, 10) || 0));
    const dist = ci($('#set-dist').value), paper = ci($('#set-paper').value), dv = $('#set-dead').value, deadline = /^\d{4}-\d{2}-\d{2}$/.test(dv) ? dv : '';
    const box = $('#set-soft'), soft = box ? box.checked : !!AD.soft;
    // 目安の印は、開いた時の値から変えた時だけ送る（前から開いていた画面で人数だけ直しても、印を消さない）
    const body = {action: 'set', dist, paper, deadline};
    if (soft !== !!AD.soft) body.soft = soft;
    b.disabled = true; b.textContent = '保存中…';
    let msg = '保存しました';
    try {
      await adminDo(body);
      if (!ENDPOINT) { store.set('taisou-dist', dist); store.set('taisou-paper', paper); store.set('taisou-deadline', deadline); store.set('taisou-soft', soft ? '1' : '0'); }
      Object.assign(AD, {dist, paper, deadline, soft});
      applyDeadline(deadline, !!deadline && !soft && todayJST() > deadline, soft);
      // 受け口に本当に入ったかを読み直して確かめる（入っていなければ知らせる）
      if (ENDPOINT) {
        try {
          const j = await (await fetch(ENDPOINT + '?action=count', {cache: 'no-store'})).json();
          if (j && j.ok) {
            applyDeadline(j.deadline || '', !!j.closed, !!j.soft);
            if ((j.deadline || '') !== deadline || !!j.soft !== soft) msg = '保存の中身が受け口に入っていません。開き直して、もう一度保存してください';
            else AD.soft = !!j.soft;
          }
        } catch (x2) {}
      }
      renderAdmin();
      b.textContent = msg;
    } catch (x) { b.textContent = '保存できませんでした'; }
    finally { b.disabled = false; setTimeout(() => b.textContent = '保存', msg === '保存しました' ? 2000 : 8000); }
  });

  // ── 公開のページに出す欄（出す・隠す）。隠す時だけ二度押し（6秒のうちにもう一度）。押すとすぐ受け口に入る
  let visArm = 0;
  function renderVis(){
    if (!AD) return;
    $$('.vis-row').forEach(r => {
      const off = r.dataset.part === 'sign' ? AD.hideSign : AD.hideSv, b = r.querySelector('.vis-go');
      r.classList.toggle('off', !!off);
      const st = r.querySelector('.vis-st');
      st.textContent = off ? '隠しています' : '出しています';
      if (off) { const n = document.createElement('span'); n.className = 'nb'; n.textContent = '（受付も止めています）'; st.append(n); }
      if (!b.disabled) { b.classList.remove('arm'); b.textContent = off ? '出す' : '隠す'; }
    });
  }
  on('#vis-sec', 'click', async e => {
    const b = e.target.closest('.vis-go'); if (!b || b.disabled || !AD) return;
    const part = b.dataset.part, hide = !(part === 'sign' ? AD.hideSign : AD.hideSv), nm = part === 'sign' ? '署名' : 'アンケート', msg = $('#vis-msg');
    clearTimeout(visArm);
    if (hide && !b.classList.contains('arm')) {
      renderVis(); b.classList.add('arm'); b.textContent = 'もう一度押すと隠す';
      visArm = setTimeout(renderVis, 6000); return;
    }
    // 送っている間は、もう片方のボタンも押せなくする（返事の順が入れ替わって、表示が本当とずれないように）
    $$('.vis-go').forEach(x => x.disabled = true); b.classList.remove('arm'); b.textContent = '変えています…'; msg.hidden = true;
    let txt = '', ng = false;
    try {
      const j = await adminDo({action: 'vis', part, hide});
      if (ENDPOINT && j && typeof j.hideSign === 'boolean') { AD.hideSign = j.hideSign; AD.hideSv = !!j.hideSv; }
      else { if (part === 'sign') AD.hideSign = hide; else AD.hideSv = hide; store.set(part === 'sign' ? 'taisou-hide-sign' : 'taisou-hide-sv', hide ? '1' : '0'); }
      txt = hide ? `${nm}の欄を隠しました。公開のページから消え、新しい受付も止まりました。` : `${nm}の欄を出しました。公開のページに戻り、受付も始まりました。`;
      // 公開のページが読む返事でも確かめる。ずれていたら少し置いて読み直す（受け口には入っている＝押し直すと逆に戻るので、押し直しは勧めない）
      if (ENDPOINT) {
        for (let t = 0; t < 3; t++) {
          if (t) await new Promise(r => setTimeout(r, 3000));
          let c = null; try { c = await loadCount(); } catch (x2) {}
          if (!c || !!(part === 'sign' ? c.hideSign : c.hideSv) === hide) break;
          if (t === 2) txt = `${nm}の欄を${hide ? '隠し' : '出し'}ました。公開のページに映るまで、数分かかることがあります。このボタンは押し直さないでください。`;
        }
      } else applyVis(AD.hideSign, AD.hideSv);
    } catch (x) { txt = '変えられませんでした。電波の良い所で、もう一度押してください。'; ng = true; }
    $$('.vis-go').forEach(x => x.disabled = false); renderVis();
    msg.textContent = txt; msg.classList.toggle('ng', ng); msg.hidden = false;
  });

  // ── 集計の PDF のお名前のモザイク（決めの欄）
  //   押すと画面に先に映し、受け口へ1つずつ順に送る。送り終わった時に、受け口の最後の返事（今の全部の決め）にそろえる
  //   失敗があった時は、送り終わった後に受け口から読み直す。読めなければ、最後に受け口から聞いた決めに戻し、集計の PDF を作らせない（決めが確かでないまま、お名前を出さない）
  //   ほかの端末で変えた分は、画面に戻った時・欄を開いた時・開いている間は90秒ごとに読み直して拾う
  //   合言葉違い・締め出しの返事が来たら送るのを止める（押し続けて、呼びかけ人みんなが締め出されないように）。古い受け口（決めを返さない）の間は欄を止める（PDF は全員にかかる）
  //   「全員に…」は、お一人ずつ決めた方がいる時だけ二度押し（6秒で戻る）・送る間は「全員に…」を止める
  let mzArm = 0, mzBusy = 0, mzGen = 0, mzQ = Promise.resolve(), mzSrv = null, mzBad = false, mzStop = '', mzTick = 0;
  const mzCopy = m => ({all: m.all, list: m.list, exc: m.exc.slice()});
  const MZ_STOP = {pw: '合言葉が変わったか、合っていません。閉じて、合言葉を入れ直してください（このまま押し続けると、しばらく開けなくなります）。', locked: '何度も合言葉が違ったため、しばらく保存できません。15分ほどしてから、閉じて開き直してください。', old: 'この欄は、受け口の更新が済むと使えます。いまは、集計の PDF のお名前はそのまま出ます。'};
  const mzExN = () => { const ex = new Set(AD.mz.exc); return svPeople().filter(s => ex.has(mzKey(s))).length; };
  const mzMsg = (t, ng) => { const m = $('#mz-msg'); if (!m) return; m.textContent = t; m.classList.toggle('ng', !!ng); m.hidden = !t; };
  const mzFilter = () => { const q = nkey($('#mz-q') ? $('#mz-q').value : ''); $$('#mz-ul li[data-n]').forEach(li => { li.hidden = !!q && !li.dataset.n.includes(q); }); };
  function renderMz(){
    if (!AD || !$('#mz-sec')) return;
    const m = AD.mz, ppl = svPeople(), keys = ppl.map(mzKey), ex = new Set(m.exc), nOn = ppl.filter(mzOn).length, nEx = keys.filter(k => ex.has(k)).length, off = !!mzStop;
    // 閉じたままでも、今の決めが分かるように題の下に出す
    const now = $('#mz-now'); if (now) now.textContent = `いま：${m.all ? '全員にかけています' : 'だれにもかけていません'}${nEx ? `（${m.all ? 'お名前を出す方' : 'かける方'}\u00A0${nEx}\u00A0名）` : ''}${m.list ? '' : '・最後の一覧はお名前のまま'}${off ? '・いまは変えられません' : ''}`;
    $('#mz-st').innerHTML = `<b>${m.all ? 'いまは、全員にかけています' : 'いまは、だれにもかけていません'}</b>`
      + (ppl.length ? `<span>かける方 ${nOn} 名・お名前を出す方 ${ppl.length - nOn} 名</span>${nEx ? `<span>うち、お一人ずつ決めた方 ${nEx} 名</span>` : ''}` : '')
      + `<span>最後の一覧：${m.list ? 'ご意見と同じようにかけます' : 'お名前をそのまま出します'}</span>`;
    $$('.mz-go').forEach(b => { b.disabled = off || mzBusy > 0; b.classList.remove('arm'); b.classList.toggle('solid', (b.dataset.all === '1') === m.all && !nEx); b.textContent = b.dataset.all === '1' ? '全員にかける' : '全員外す'; });
    const li = $('#mz-list'); if (li) { li.checked = m.list; li.disabled = off; }
    $('#mz-n').textContent = `（${ppl.length} 名）`;
    // お一人ずつの並びは、顔ぶれが同じなら描き直さずに印だけ変える（押している最中の行が消えて、タップが抜けないように）
    const ul = $('#mz-ul'), same = ppl.length && ul.children.length === ppl.length && [...ul.children].every((c, i) => c.dataset.k === keys[i]);
    if (!same) ul.innerHTML = ppl.length ? ppl.map((s, i) => `<li data-n="${esc(nkey(s))}" data-k="${keys[i]}"><span class="mz-nm">${esc(s)}<em hidden>個別</em></span><div class="seg" role="group" aria-label="モザイク"><button type="button" data-k="${keys[i]}" data-on="1">かける</button><button type="button" data-k="${keys[i]}" data-on="0">出す</button></div></li>`).join('') : '<li class="none">まだ、お名前のある回答はありません。</li>';
    if (ppl.length) [...ul.children].forEach((r, i) => { const k = keys[i], on = m.all !== ex.has(k), [b1, b0] = r.querySelectorAll('button'); r.querySelector('em').hidden = !ex.has(k); b1.setAttribute('aria-pressed', on); b0.setAttribute('aria-pressed', !on); b1.disabled = b0.disabled = off; });
    if (off) mzMsg(MZ_STOP[mzStop], true);
    mzFilter();
  }
  // 管理画面を開いた時（gateOpen）＝受け口の決めを控え、読み直しの時計を回す
  function mzStart(res){
    mzGen++; mzBusy = 0; mzBad = false; mzQ = Promise.resolve(); clearTimeout(mzArm); clearInterval(mzTick);
    AD.mzOk = !ENDPOINT || !!(res && res.mz && typeof res.mz === 'object');
    mzStop = AD.mzOk ? '' : 'old';
    mzSrv = mzCopy(AD.mz);
    mzTick = setInterval(() => { if (document.visibilityState === 'visible') mzPull(); }, 90000);
  }
  function mzReset(){ mzGen++; mzBusy = 0; mzBad = false; mzStop = ''; clearTimeout(mzArm); clearInterval(mzTick); mzMsg(''); const q = $('#mz-q'), d = $('#mz-each'), sec = $('#mz-sec'), u = $('#mz-ul'), s = $('#mz-st'), n = $('#mz-now'); if (q) q.value = ''; if (d) d.open = false; if (sec) sec.open = false; if (u) u.innerHTML = ''; if (s) s.innerHTML = ''; if (n) n.textContent = ''; }
  // 受け口から今の決めだけを読む（読むだけ）。読めたら true
  async function mzPull(){
    if (!ENDPOINT || !AD || mzStop || mzBusy) return false;
    const gen = mzGen;
    try {
      const j = await adminDo({action: 'mz', get: true}, AD.pw);
      if (gen !== mzGen || !AD || mzBusy || !j || !j.mz) return false;
      const was = mzBad;
      mzSrv = mzNorm(j.mz); AD.mz = mzCopy(mzSrv); mzBad = false;
      if (was) mzMsg('受け口の決めを読み直して、そろえました。集計の PDF も作れます。');   // 「確かめられませんでした」を残さない
      renderMz();
      return true;
    } catch (x) {
      const c = x && x.message;
      if (gen === mzGen && AD && (c === 'pw' || c === 'locked')) { mzStop = c; renderMz(); }
      return false;
    }
  }
  // undo＝失敗した時に、画面をその1つだけ前に戻す（送り終わった後に受け口の決めでそろえ直す）
  function mzSend(body, undo, okMsg){
    if (mzStop || !AD) return;
    const gen = mzGen, pw = AD.pw;
    mzBusy++; renderMz();
    mzQ = mzQ.catch(() => {}).then(async () => {
      let j = null, ng = '';
      if (mzStop) ng = mzStop;   // 先の1つで合言葉違いが分かった＝残りは送らない
      else { try { j = await adminDo(Object.assign({action: 'mz'}, body), pw); } catch (x) { ng = (x && x.message) || 'ng'; } }
      if (gen !== mzGen || !AD) return;   // 送っている間に閉じた
      mzBusy = Math.max(0, mzBusy - 1);
      if (ng) {
        undo(); mzBad = true;
        if (ng === 'pw' || ng === 'locked') mzStop = ng;
        const t = MZ_STOP[ng] || (ng === 'full' ? 'お一人ずつ決めた方が多すぎて、保存できませんでした。「全員に…」で全体を切り替えてから、お一人ずつ決め直してください。' : '保存できませんでした。電波の良い所で、もう一度押してください。');
        mzMsg(t, true);
        if (body.key) alert(t);   // お一人ずつの並びは長く、上の知らせが見えないことがある
      } else {
        if (ENDPOINT) { if (j && j.mz) mzSrv = mzNorm(j.mz); }
        else { mzSrv = mzCopy(AD.mz); store.set('taisou-mz', JSON.stringify(AD.mz)); }
        if (okMsg) mzMsg(okMsg);
      }
      if (!mzBusy) {
        if (mzBad && ENDPOINT && !mzStop) { renderMz(); await mzPull(); if (gen !== mzGen || !AD) return; }
        if (!mzBusy) {
          AD.mz = mzCopy(mzSrv);
          if (mzBad && !mzStop) mzMsg('保存できなかった分があり、受け口の決めを確かめられませんでした。電波の良い所で、ページを読み込み直してください（それまで、集計の PDF は作れません）。', true);
        }
      }
      renderMz();
    });
  }
  on('#mz-sec', 'click', e => {
    if (!AD || mzStop) return;
    const g = e.target.closest('.mz-go');
    if (g) {
      if (g.disabled) return;
      const all = g.dataset.all === '1', m = AD.mz, nEx = mzExN();
      clearTimeout(mzArm);
      if (m.all === all && !m.exc.length) { renderMz(); mzMsg(all ? 'もう、全員にかけています。' : 'もう、だれにもかけていません。'); return; }
      if (nEx && !g.classList.contains('arm')) { renderMz(); g.classList.add('arm'); g.textContent = `もう一度押すと、お一人ずつ決めた ${nEx} 名もそろえます`; mzArm = setTimeout(renderMz, 6000); return; }
      const prev = mzCopy(m);
      AD.mz = {all, list: m.list, exc: []};
      mzSend({all}, () => { AD.mz = prev; }, all ? '全員にかけました。集計の PDF のお名前は、全部モザイクになります。' : '全員外しました。集計の PDF に、お名前がそのまま出ます。');
      return;
    }
    const p = e.target.closest('#mz-ul button[data-k]');
    if (!p || p.disabled) return;
    const k = p.dataset.k, on1 = p.dataset.on === '1', m = AD.mz;
    if (!MZ_RE.test(k) || (m.all !== m.exc.includes(k)) === on1) return;
    const had = m.exc.includes(k);
    m.exc = m.exc.filter(x => x !== k); if (on1 !== m.all) m.exc.push(k);
    mzMsg('');
    mzSend({key: k, on: on1}, () => { AD.mz.exc = AD.mz.exc.filter(x => x !== k); if (had) AD.mz.exc.push(k); });
  });
  on('#mz-list', 'change', e => {
    if (!AD || mzStop) return;
    const v = e.target.checked, prev = AD.mz.list;
    AD.mz.list = v;
    mzSend({list: v}, () => { AD.mz.list = prev; }, v ? '最後の一覧のお名前にも、同じようにかけます。' : '最後の一覧は、お名前をそのまま出します（ご意見の後ろのお名前は、上の決めどおり）。');
  });
  on('#mz-q', 'input', mzFilter);
  // 欄を開いた時と、画面に戻った時に、ほかの端末で変えた分を拾う
  { const sec = $('#mz-sec'); if (sec) sec.addEventListener('toggle', () => { if (sec.open) mzPull(); }); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && AD) mzPull(); });

  $('#c-dup').addEventListener('click', async e => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    const key = b.dataset.k, sep = b.dataset.sep === '1', rows = AD.sign.filter(r => r.key === key), prev = rows.map(r => r.sep);
    rows.forEach(r => r.sep = sep); renderAdmin();
    try { await adminDo({action: 'flag', key, sep}); }
    catch (x) { rows.forEach((r, i) => r.sep = prev[i]); renderAdmin(); alert('保存できませんでした。もう一度押してください。'); }
  });

  // 引き出しの開け閉めを覚える
  $('#c-free').addEventListener('toggle', e => {
    const d = e.target; if (!d || !d.matches || !d.matches('details[data-s]')) return;
    const k = d.dataset.s;
    if (d.open) VSTATE.add(k); else VSTATE.delete(k);
    if (d.open) fitSoon();
    if (k.startsWith('que:')) vAllSync();
  }, true);
  $('#c-free').addEventListener('click', async e => {
    // 全部ひらく＝問いごとの引き出しを全部開く（もう一度押すと全部とじる）
    const all = e.target.closest('.vall-t');
    if (all) { const ds = $$('#c-free .vq'), on = !ds.every(d => d.open); ds.forEach(d => { d.open = on; }); if (!on) all.closest('.vhd').scrollIntoView({block: 'nearest'}); return; }
    const pdf = e.target.closest('.vpdf');
    if (pdf) { const r = AD.sv.find(x => x.id === pdf.dataset.id); if (r) svPdf(svSame(r), true); return; }
    if (e.target.closest('.vpdf-all')) { svAllPdf(); return; }
    const m = e.target.closest('.vmore');
    if (m) {
      const li = m.closest('li'), k = li.dataset.v, on = !li.classList.contains('open');
      li.classList.toggle('open', on); if (on) VOPEN.add(k); else VOPEN.delete(k);
      m.setAttribute('aria-expanded', on); m.textContent = on ? '閉じる' : '続きを読む';
      // 長い答えを閉じた時、その答えが画面の上に消えていたら、その答えの所まで戻す
      if (!on) { fitVoices(); if (li.getBoundingClientRect().top < 0) li.scrollIntoView({block: 'start'}); }
      return;
    }
    const b = e.target.closest('button[data-id]'); if (!b) return;
    const r = AD.sv.find(x => x.id === b.dataset.id); if (!r) return;
    const f = b.dataset.f, hide = !r.hide.includes(f), prev = r.hide.slice();
    const at = b.closest('li') && b.closest('li').dataset.v, refocus = () => { const nl = at && $$('#c-free li[data-v]').find(li => li.dataset.v === at), nb = nl && nl.querySelector('.vt'); if (nb) nb.focus({preventScroll: true}); };
    r.hide = hide ? [...r.hide, f] : r.hide.filter(x => x !== f); renderFree(); refocus();
    try { await adminDo({action: 'hide', id: r.id, field: f, hide}); }
    catch (x) { r.hide = prev; renderFree(); alert('保存できませんでした。もう一度押してください。'); }
  });

  // LINE の中では印刷も表のダウンロードも動かない → PDF・データの所の案内を見せる
  const printOK = () => { if (inLine) { const n = $('#o-note'); n.hidden = false; n.scrollIntoView({behavior: 'smooth', block: 'center'}); return false; } return true; };
  const asksList = () => $$('#asks li span').map(s => s.textContent.trim());

  // 提出用：署名簿（part＝all 全部／first 目安の日までの1回目の分／more その後の追加の分）
  function signPdf(part){
    if (!printOK()) return;
    const t = totals(), sp = part !== 'all' && splitOK() ? signParts(t) : null;
    if (part !== 'all' && !sp) return;
    const rows = sp ? sp[part] : t.u, web = rows.length, cnt = a => rows.filter(r => r.area === a).length;
    const dl = AD.deadline ? fmtDate(AD.deadline) : '';
    const big = part === 'all' ? `署名　${t.total} 名<span>（ウェブ ${web} 名${t.paper ? `・紙 ${t.paper} 名〔別添〕` : ''}）</span>`
      : (part === 'first' ? `署名　${web} 名<span>（ウェブ・${dl}までにいただいた分）</span>`
        : `追加の署名　${web} 名<span>（ウェブ・${dl}より後にいただいた分。${dl}までの分とは重なりません）</span>`)
        + (t.paper ? '<span>このほか、紙でいただいた署名を別に添えます。</span>' : '');
    const listH = part === 'more' ? `署名者の一覧（追加分・ウェブ ${web} 名）` : part === 'first' ? `署名者の一覧（ウェブ ${web} 名・${dl}まで）` : `署名者の一覧（ウェブ ${web} 名）`;
    let h = `<section class="pg"><p class="pr">${wareki(new Date())}</p><p>新宿区 御中<br>新宿スポーツセンター運営会社 御中</p>
      <h1>${esc(document.title)}</h1>${$$('#pet p:not(.pet-note)').map(p => `<p>${esc(p.textContent)}</p>`).join('')}
      <p><b>【要望事項】</b></p><ol class="pa">${asksList().map(a => `<li>${esc(a)}</li>`).join('')}</ol>
      <p>上記の要望に賛同し、署名いたします。</p>
      <p class="big">${big}<span>ウェブの内訳：区内に住んでいる ${cnt(AREA[0])} 名・区内に通勤・通学 ${cnt(AREA[1])} 名・区外 ${cnt(AREA[2])} 名・回答なし ${web - cnt(AREA[0]) - cnt(AREA[1]) - cnt(AREA[2])} 名</span></p>
      <p class="pr">新宿スポーツセンター体操教室 保護者有志</p></section>`;
    h += `<section class="pg"><h2>${esc(listH)}</h2><table><thead><tr><th style="width:4em">No.</th><th>署名者氏名</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td></tr>`).join('')}</tbody></table></section>`;
    doPrint(h);
  }
  // ちらした PDF のボタン＝いちばん下の同じボタンを押したのと同じ（LINE の中の案内も同じ所に出る）
  $('#admin').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; const o = $('#' + b.dataset.go); if (o && !o.disabled) o.click(); });
  $('#o-sign').addEventListener('click', () => signPdf('all'));
  $('#o-sign1')?.addEventListener('click', () => signPdf('first'));
  $('#o-sign2')?.addEventListener('click', () => signPdf('more'));

  // 提出用：アンケートの集計（「載せない」は外す）
  $('#o-sum').addEventListener('click', () => {
    if (!printOK()) return;
    // モザイクの決めを保存している間・受け口と確かめられない間は作らせない（決めが確かでないまま、お名前を出さない）
    if (AD.mzOk && (mzBusy || mzBad)) { alert(mzBusy ? 'モザイクの決めを保存しています。少し待ってから、もう一度押してください。' : 'モザイクの決めを受け口と確かめられていません。電波の良い所で、ページを読み込み直してから作ってください。'); return; }
    const rows = svLatest(AD.sv), n = rows.length, span = n ? `${md(rows[0].ts)}〜${md(rows[n - 1].ts)}` : '';
    let h = `<section class="pg"><p class="pr">${wareki(new Date())}</p><h1>新宿スポーツセンター 体操教室についての保護者アンケート<br>集計結果</h1>
      <p>回答 ${n} 件（${span}）。選んでいただいた答えは人数の合計です。ご意見には、書いた方のお名前を添えています。最後に、答えた方のお名前の一覧を載せています。</p>
      ${SVC.map(q => { let note = ''; if (q.id === 'q13') { const s = ageStat(rows); note = s.n ? `（平均 ${s.avg.toFixed(1)} 歳・${s.n} 人分）` : ''; }
        return `<h3>${esc(q.no)}　${esc(q.label)}${note}</h3><table class="st"><thead><tr><th>答え</th><th>件数</th><th>割合</th></tr></thead><tbody>${tally(rows, q).map(([l, c]) => `<tr><td>${esc(l)}</td><td>${c}</td><td>${pct(c, n)}%</td></tr>`).join('')}</tbody></table>`; }).join('')}</section>`;
    // 自由記入は問いごとに決まった混ぜ方で載せる（何回刷っても同じ並び）。ご意見には書いた方のお名前を添える（12/19 本人「ご意見に名前」）
    const mix = s => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
    // お名前は、モザイクの決め（12/27）でかける方だけ灰色の升目の絵に置き換える（字は入れない）
    mzSeed = 20261224;
    SVT.forEach(q => { const a = rows.filter(r => r[q.id] && !r.hide.includes(q.id)).sort((x, y) => mix(q.id + ':' + x.id) - mix(q.id + ':' + y.id)).map(r => ({t: r[q.id], n: String(r.name || '').trim()})); if (a.length) h += `<section class="pg"><h2>${esc(q.no)}　${esc(q.label)}<small>${a.length} 件</small></h2><ol class="pv">${a.map(x => `<li>${esc(x.t)}${x.n ? `<span class="who">— ${mzOn(x.n) ? mzImg() : esc(x.n)}</span>` : ''}</li>`).join('')}</ol></section>`; });
    // 答えた方のお名前の一覧（12/19 本人：区と運営にも届ける）。名前の順・同じお名前は1つ
    //   伏せた方は一覧の最後にまとめる（名前の順の位置と前後の名前から、伏せた方が推し量られないように）
    const names = svPeople(), noName = rows.filter(r => !String(r.name || '').trim()).length, hideL = s => AD.mz.list && mzOn(s), shown = names.filter(s => !hideL(s)), nHid = names.length - shown.length;
    const cells = [...shown.map(s => esc(s)), ...Array.from({length: nHid}, () => mzImg())];
    if (names.length) h += `<section class="pg"><h2>ご回答いただいた方<small>${names.length} 名</small></h2>${noName ? `<p class="small">このほか、お名前のない回答が ${noName} 件あります。</p>` : ''}${nHid && shown.length ? `<p class="small">お名前を伏せた方 ${nHid} 名は、一覧の最後にまとめています。</p>` : ''}<table><thead><tr><th style="width:4em">No.</th><th>お名前</th></tr></thead><tbody>${cells.map((c, i) => `<tr><td>${i + 1}</td><td>${c}</td></tr>`).join('')}</tbody></table></section>`;
    doPrint(h);
  });

  // 紙の署名用紙（白紙）
  $('#o-paper').addEventListener('click', () => {
    if (!printOK()) return;
    const rows = Array.from({length: 12}, (_, i) => `<tr><td>${i + 1}</td><td></td><td></td><td></td></tr>`).join('');
    doPrint(`<section class="pg"><h2>${esc(document.title)}</h2>
      <p class="small"><b>要望事項</b></p><ol class="pa small">${asksList().map(a => `<li>${esc(a)}</li>`).join('')}</ol>
      <p class="small">上記の要望に賛同し、署名いたします。（提出先：新宿区・新宿スポーツセンター運営会社）</p>
      <table class="ps"><thead><tr><th style="width:2.8em">No.</th><th style="width:30%">署名者氏名（自筆）</th><th>住所</th><th style="width:24%">受講状況（任意）</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="small" style="margin-top:3mm">ご家族の方も、お一人ずつご記入ください。いただいたお名前とご住所は、この要望の提出のためだけに使います。</p>
      <p class="pr small">新宿スポーツセンター体操教室 保護者有志</p></section>`);
  });

  $('#o-letter').addEventListener('click', () => { if (printOK()) doPrint(letterHtml()); });

  // 控え：アンケートの答え（全員分＝1人ずつ区切って全部の問い／1人分＝選んだ方だけ）。外には出さない
  const svCell = (r, q) => { let x = r[q.id]; if (Array.isArray(x)) x = x.map(s => q.cols === 'ages' ? ageLabel(s) : s).join('、'); if (q.other && r[q.id + '_other']) x += `（その他：${r[q.id + '_other']}）`; if (q.type === 'text' && x && r.hide.includes(q.id)) x += '　［提出には載せない］'; return x || '—'; };
  // 同じお名前（書き方の揺れも同じに見る）の答えをまとめる。新しい順
  const svSame = r => { const k = nkey(r.name); return k ? AD.sv.filter(x => nkey(x.name) === k).sort((x, y) => byTs(y, x)) : [r]; };
  const svLong = r => vItems(r).reduce((n, x) => n + String(x.t).length, 0) > 500;
  const svCard = (r, latest) => `<div class="card${svLong(r) ? ' long' : ''}"><b>${esc(vWho(r))}<span>No.${AD.sv.indexOf(r) + 1}${r.ts ? `・${esc(mdhm(r.ts))} の回答` : ''}${latest.has(r) ? '' : '・前の回答（同じお名前で答え直しがあり、数には入れていません）'}</span></b><dl>${A.Q.filter(q => q.type !== 'name').map(q => `<dt>${esc(q.short)}</dt><dd>${esc(svCell(r, q))}</dd>`).join('')}</dl></div>`;
  function svPdf(rows, one){
    if (!rows.length) { alert('アンケートの答えは、まだありません。'); return; }
    if (!printOK()) return;
    const latest = new Set(svLatest(AD.sv)), np = new Set(rows.map(r => nkey(r.name) || '#' + r.id)).size;
    const note = one ? (rows.length > 1 ? `${rows.length} 回答えています（上が新しい回答）。` : '') : `${np} 人・${rows.length} 件。最初に答えた順に1人ずつ区切り、答え直しはその方の所に新しい順でまとめています。`;
    doPrint(`<h2>${one ? `アンケートの答え（1人分）：${esc(vWho(rows[0]))}` : 'アンケートの答え（全員分）'}<small>${note}呼びかけ人の控えです。外には出さないでください。${wareki(new Date())} 作成</small></h2>` + rows.map(r => svCard(r, latest)).join(''));
  }
  // 全員分：PDF・データの「全員分の PDF」と、自由記入の人ごとの一覧の下のボタンの両方から呼ぶ
  function svAllPdf(){
    const seen = new Set(), rows = [];
    AD.sv.forEach(r => { const k = nkey(r.name) || '#' + r.id; if (!seen.has(k)) { seen.add(k); rows.push(...svSame(r)); } });
    svPdf(rows, false);
  }
  $('#o-svall').addEventListener('click', svAllPdf);
  $('#o-svone')?.addEventListener('click', () => { const sel = $('#o-who'), r = sel && AD.sv.find(x => x.id === sel.value); if (!r) { if (sel) sel.focus(); return; } svPdf(svSame(r), true); });
  $('#o-who')?.addEventListener('change', e => { const b = $('#o-svone'); if (b) b.disabled = !e.target.value; });

  function csv(head, lines, name){
    const q = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const body = [head, ...lines].map(a => a.map(q).join(',')).join('\r\n');
    const blob = new Blob([String.fromCharCode(0xFEFF) + body], {type: 'text/csv;charset=utf-8'});
    const a = document.createElement('a'), d = new Date();
    a.href = URL.createObjectURL(blob); a.download = `${name}_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  $('#o-csv-s').addEventListener('click', () => {
    if (!printOK()) return;
    const counted = new Set(totals().u);
    csv(['No.', '署名日時', '署名者氏名', '受講状況', '受講状況（その他）', '新宿区との関わり', '数え方', '確かめ'],
      AD.sign.map((r, i) => [i + 1, mdhm(r.ts), r.name, r.status.join('、'), r.status_other, r.area, counted.has(r) ? '数える' : '数えない（同じ名前の2件目以降）', r.chk ? CHK_TXT : '']), '署名');
  });
  $('#o-csv-q').addEventListener('click', () => {
    if (!printOK()) return;
    const head = ['No.', '回答日時']; A.Q.forEach(q => { head.push(q.short); if (q.other) head.push(q.no + ' その他の中身'); }); head.push('提出に載せない'); head.push('確かめ');
    csv(head, AD.sv.map((r, i) => { const a = [i + 1, mdhm(r.ts)]; A.Q.forEach(q => { const x = r[q.id]; a.push(Array.isArray(x) ? x.map(s => q.cols === 'ages' ? ageLabel(s) : s).join('、') : x); if (q.other) a.push(r[q.id + '_other']); }); a.push(r.hide.map(f => A.byId[f] ? A.byId[f].no : f).join('、')); a.push(r.chk ? CHK_TXT : ''); return a; }), 'アンケート');
  });

  // ── 試しの見本の数字（ENDPOINT が空の時だけ）
  function demoData(){
    let s = 20261219; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
    const pick = a => a[Math.floor(rnd() * a.length)];
    const w = pairs => { let x = rnd(), acc = 0; for (const [v, p] of pairs) { acc += p; if (x < acc) return v; } return pairs[pairs.length - 1][0]; };
    const some = pairs => { const o = pairs.filter(([, p]) => rnd() < p).map(([v]) => v); return o.length ? o : [pairs[0][0]]; };
    const base = new Date(); base.setHours(0, 0, 0, 0); base.setDate(base.getDate() - 5);
    const when = () => { const t = new Date(base); t.setDate(t.getDate() + w([[0, .32], [1, .24], [2, .15], [3, .11], [4, .1], [5, .08]])); t.setHours(7 + Math.floor(rnd() * 14), Math.floor(rnd() * 60)); return t.toISOString(); };
    const SEI = ['佐藤','鈴木','高橋','田中','伊藤','渡辺','山本','小林','加藤','吉田','松本','井上','木村','清水','森','池田','橋本','石川','前田','藤田'];
    const MEI = ['陽子','恵','美穂','直子','由美','香織','彩','麻衣','智子','真理','健太','大輔','翔','拓也','亮'];
    const used = new Set(); const uname = () => { let n; do { n = `${pick(SEI)} ${pick(MEI)}`; } while (used.has(n)); used.add(n); return n; };
    const sign = [];
    for (let i = 0; i < 86; i++) sign.push({id: 's' + i, ts: when(), name: uname(), status: rnd() < .8 ? some([['現在通っている', .7], ['以前通っていた', .33], ['パーソナルレッスンを受けたことがある', .06]]) : [], status_other: '', area: w([[AREA[0], .72], [AREA[1], .1], [AREA[2], .12], ['', .06]]), chk: i === 7});
    // 二重の見本：同じ方が2回（空白の有り無し・全角の空白も同じと見る）
    [[4, x => x], [17, x => x.replace(' ', '')], [33, x => x.replace(' ', '　')]].forEach(([i, f], k) => { const o = sign[i]; sign.push(Object.assign({}, o, {id: 'sd' + k, ts: new Date(Date.parse(o.ts) + 3600e3 * (2 + k * 3)).toISOString(), name: f(o.name)})); });
    const CL = SV.find(q => q.id === 'q2').choices.map(valOf);
    const V6 = ['できるようになるまで、根気よく付き合ってくださいます。', 'できたことをしっかり褒めてくれるので、娘が自信をつけました。', '挨拶や礼儀を大切にする指導で、家でも変化がありました。', '一人ひとりの性格に合わせて声をかけてくれます。', '厳しい時もありますが、必ずフォローしてくださいます。'];
    const V8 = ['振替ができる仕組みがあると、休んだ週も安心です。', '見学席から子どもの様子が見やすいとうれしいです。'];
    const V11 = ['まずは他の保護者の声も聞いて、公平に判断してほしいです。', '子どもが毎週楽しみにしています。続けてほしいです。', '突然の中止で、子どもにどう説明すればよいか困っています。', '説明会を開いてほしいです。'];
    const sv = [];
    for (let i = 0; i < 58; i++) {
      const k = w([['1人', .6], ['2人', .32], ['3人以上', .08]]), kn = k === '1人' ? 1 : k === '2人' ? 2 : 3;
      const ages = []; while (ages.length < kn) { const a = String(2 + Math.floor(rnd() * 9)); if (!ages.includes(a)) ages.push(a); } ages.sort((a, b) => a - b);
      const cls = []; while (cls.length < Math.min(kn, 2)) { const c = pick(CL.slice(0, 10)); if (!cls.includes(c)) cls.push(c); }
      sv.push({id: 'v' + i, ts: when(), hide: [], name: uname(), q1: some([['現在通っている', .82], ['以前通っていた', .26], ['パーソナルレッスンを受けたことがある', .07]]), q1_other: '', q2: cls, q2_other: '', q3: k,
        q4: w([['半年未満', .08], ['半年〜1年', .14], ['1〜3年', .38], ['3〜5年', .22], ['5〜10年', .13], ['10年以上', .05]]),
        q5: w([['とても満足している', .62], ['おおむね満足している', .24], ['良い面も改善してほしい面もある', .1], ['改善してほしい点が多い', .02], ['判断できない', .02]]),
        q6: rnd() < .55 ? pick(V6) : '', q7: w([['昔から一貫して変わらないと感じる', .3], ['基本的な指導方針は変わらないと感じる', .3], ['時代や子どもたちに合わせて変化していると感じる', .2], ['以前と比べて変わったと感じる', .04], ['判断できない', .16]]),
        q8: rnd() < .12 ? pick(V8) : '', q9: w([['とても残念であり、できるだけ早く再開してほしい', .7], ['指導方法などを改善したうえで再開してほしい', .16], ['今後の説明や対応を確認したうえで判断したい', .1], ['今回の判断はやむを得ないと思う', .02], ['その他', .02]]), q9_other: '',
        q10: w([['現在の先生による指導の継続', .66], ['指導方法の改善を前提とした、現在の先生による指導の継続', .2], ['子どもたちが安心して通える環境を整えたうえでの教室再開', .08], ['先生が変わっても、教室自体は継続してほしい', .04], ['その他', .02]]), q10_other: '',
        q11: rnd() < .4 ? pick(V11) : '', q12: w([['女性', .8], ['男性', .16], ['答えない', .04]]), q13: ages, q14: w([[AREA[0], .8], [AREA[1], .08], [AREA[2], .12]])});
    }
    const letter = [{k: 'p', x: '拝啓'}, {k: 'p', x: '（見本）本番では、表の「要望書」のシートに入れた発起人の要望書が、ここに出ます。文は表で直せます。公開のページには載せません。'}, {k: 'h', x: '要望事項'}, {k: 'li', x: '（見本）一つ目のお願い'}, {k: 'li', x: '（見本）二つ目のお願い'}, {k: 'r', x: '敬具'}];
    return {sign, sv, letter};
  }

  // ── 始まり
  renderSignMine();
  const hadDraft = loadDraft();
  svGate(hadDraft);
  crossName();
  A.lens(); progress();
  renumber();   // 前に覚えた「隠す」の印（index.html の頭の1行が付ける）に合わせて、返事を待つ間も番号を詰める
  if (ENDPOINT) {
    loadCount().catch(() => {});
  } else {
    const d = store.get('taisou-deadline') || '', soft = store.get('taisou-soft') === '1';
    applyDeadline(d, !!d && !soft && todayJST() > d, soft);
    applyVis(store.get('taisou-hide-sign') === '1', store.get('taisou-hide-sv') === '1');
    if (/[?&]demo/.test(location.search)) { $('#cnt').textContent = uniq(normSign(demoData().sign)).length + num(store.get('taisou-paper'), 0); $('#count').hidden = false; }
  }
  // 再読み込みの後：1時間以内に合言葉で開いていたら、そのまま管理画面を開き直す（待つ間の「開いています…」は台本の頭で出してある）
  { const k = keepGet();
    if (k && k !== 'old') gateOpen(k.pw, k);
    else { document.documentElement.classList.remove('admin-wait'); if (k === 'old') gateShow('1時間たったので、もう一度合言葉を入れてください。'); } }
})();
