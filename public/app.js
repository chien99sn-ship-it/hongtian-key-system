function needTags(t){const tags=[];const b=(t.match(/(\d+)\s*萬/)||t.match(/\b(\d{3,5})\b/)||[])[1];if(b)tags.push('💰預算'+b+'萬');for(const k of ['別墅','透天','農舍','農地','建地','華廈','大樓','公寓','套房','店面'])if(t.includes(k))tags.push('🏡'+k);for(const k of ['吉安','花蓮市','市區','火車站','新城','壽豐','鳳林','玉里','美崙'])if(t.includes(k))tags.push('📍'+k);return tags.length?'<span class="badge">'+tags.join(' ')+'</span>':''}

function todayDutyNames(store){const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});const v=(((window._duty||{})[store])||{})[today];const ids=Array.isArray(v)?v:(v?[v]:[]);return ids.map(id=>String(id).startsWith('name:')?String(id).slice(5):(((window._contacts||[]).find(c=>c.id===id)||{}).name||'')).filter(Boolean)}
function todayDutyText(){const a=todayDutyNames('吉安和平'),b=todayDutyNames('重劃和平');return '今日值班：吉安和平 '+(a.length?a.join('／'):'未排')+'、重劃和平 '+(b.length?b.join('／'):'未排')}
function needSummary(n){if(n.summary)return n.summary;const parts=[n.area,n.budget,n.type,n.viewTime].filter(Boolean);return (n.guestName||n.name||'客人')+(n.phone?' '+n.phone:'')+(parts.length?'｜'+parts.join('・'):'｜需求待確認')+(n.note?'｜'+n.note:'')}
function needCopyText(n){const L=['🆕 客人需求（請值班協助）',todayDutyText(),'📌 摘要：'+needSummary(n)];const nm=n.guestName||n.name;if(nm)L.push('客人：'+nm);if(n.phone)L.push('電話：'+n.phone);if(n.area)L.push('區域：'+n.area);if(n.budget)L.push('預算：'+n.budget);if(n.type)L.push('類型：'+n.type);if(n.viewTime)L.push('看屋時間：'+n.viewTime);if(n.text)L.push('需求：'+n.text);if(n.recommended&&n.recommended.length){L.push('已推薦物件：');n.recommended.forEach(u=>L.push('・'+u))}L.push('最後訊息：'+new Date(n.lastAt||n.at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}));return L.join('\n')}
async function copyTextFallback(text){try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);return true}throw 0}catch(e){try{const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.focus();ta.select();ta.setSelectionRange(0,text.length);const ok=document.execCommand('copy');ta.remove();if(ok)return true}catch(_){}prompt('長按全選複製這段，貼到 LINE 給值班：',text);return false}}
async function copyNeed(id){const n=(window._guestNeeds||[]).find(x=>x.id===id);if(!n){alert('找不到這筆需求，請重新整理');return}const ok=await copyTextFallback(needCopyText(n));if(ok)alert('已複製，貼到 LINE 給值班就可以。')}
function needCard(n){const _old=!n.done&&(Date.now()-new Date(n.lastAt||n.at).getTime()>86400e3);const rows=[['客人',n.guestName||n.name],['電話',n.phone],['區域',n.area],['預算',n.budget],['類型',n.type],['看屋時間',n.viewTime]].filter(r=>r[1]).map(r=>'<b>'+r[0]+'：</b>'+(r[0]==='電話'?'<a href="tel:'+esc(r[1])+'">'+esc(r[1])+'</a>':esc(r[1]))).join('　');const rec=(n.recommended&&n.recommended.length)?'<br><b>已推薦：</b>'+n.recommended.filter(u=>/^https:\/\//i.test(String(u))).map(u=>'<a href="'+esc(u)+'" target="_blank" rel="noopener">物件連結</a>').join(' '):'';return '<div style="border:2px solid '+(_old?'#c00':'#f0b429')+';border-radius:14px;padding:12px;margin:10px 0;'+(n.done?'opacity:.5':'')+'"><b>🗓️ '+esc(todayDutyText())+'</b><br><b>📌 摘要：'+esc(needSummary(n))+'</b><br>'+rows+'<br>'+esc(n.text||'')+rec+'<br><small>最後訊息：'+new Date(n.lastAt||n.at).toLocaleString('zh-TW')+'</small><br><button class="ghost" style="font-size:18px;font-weight:800" onclick="copyNeed(\''+n.id+'\')">📋 一鍵複製給值班</button> '+(n.done?'✅ 已處理':'<button class="ghost" onclick="needDone(\''+n.id+'\')">標記已處理</button>')+'</div>'}

const app=document.getElementById('app');
window._storeSite=localStorage.getItem('storeSite')||'';
function setStoreSite(v){window._storeSite=v;localStorage.setItem('storeSite',v);home();}
function storeSwitchHtml(){const cur=window._storeSite||'';const btn=(v,label)=>'<button class="'+(cur===v?'on':'')+'" onclick="setStoreSite(\''+v+'\')">'+label+'</button>';return '<div class="store-switch">'+btn('','全部物件')+btn('吉安和平','吉安和平')+btn('重劃和平','重劃和平')+'</div>'}
const esc=s=>String(s??'').replace(/[&<>"'`]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;'}[c]));
let token=localStorage.getItem('token')||'',role=localStorage.getItem('role')||'',sharedPin=localStorage.getItem('sharedPin')==='1',superAdminSet=localStorage.getItem('superAdminSet')==='1';
const isSuper=()=>role==='superadmin';const isAdmin=()=>role==='admin'||role==='superadmin';
const roleLabel=r=>r==='superadmin'?'完整管理員':r==='admin'?'管理員':'店內人員';
async function api(path,opt={}){const r=await fetch(path,{...opt,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...(opt.headers||{})}});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'發生錯誤');return d}
const post=(p,b)=>api(p,{method:'POST',body:JSON.stringify(b)});

// ---------- borrow page /borrow/:code ----------
async function borrowPage(code){
  document.body.classList.add('sub-view','borrow-view');
  let p;try{p=await api('/api/property/'+encodeURIComponent(code))}catch(e){app.innerHTML=`<div class="card">${esc(e.message)}</div>`;return}
  const down=['屋主不賣','已成交','委託結束'].includes(p.status),expired=!!p.expired;
  app.innerHTML=`<div class="card"><h2>${esc(p.code)}</h2>
  <p>地址：${esc(p.address)}<br>承辦人：${esc(p.agent)}</p>
  <button class="ghost" id="mapBtn">🗺️ 開地圖導航</button>
  ${p.borrower?`<p style="color:#dc2626;font-weight:900;font-size:19px">🔑 已借出：${esc(p.borrower.name)}（${esc(p.borrower.store)}）${esc(p.borrower.phone)}</p>`:''}<p>鑰匙：<span class="badge ${p.keyBorrowed?'out':p.keyInStore?'ok':'over'}">${p.keyReturnPending?'待確認歸還':p.keyBorrowed?'已借出':p.keyInStore?'在店內，可以借出':'未在店內，洽承辦'}</span></p>
  <p>產調：<span class="badge ${p.docBorrowed?'out':p.docPrinted?'ok':'over'}">${p.docReturnPending?'待確認歸還':p.docBorrowed?'已借出':p.docPrinted?'已列印，在店內':'未列印，不能外借'}</span></p>
  ${down?'<p>此物件已下架，請洽承辦人。</p><button class="ghost" onclick="location.href=\'/counter\'">⬅️ 返回櫃檯</button><button class="page-back" onclick="location.href=\'/\'">🏠 首頁</button>':expired?`<p>此物件委託已過期，請洽詢秘書或承辦。想外借請填資料，一鍵通知承辦。</p>
  <label>姓名</label><input id="n_name"><label>電話</label><input id="n_phone" inputmode="tel">
  <label>店名</label><input id="n_store">
  <button id="notifyBtn">一鍵通知承辦</button><p id="msg"></p><button class="ghost" onclick="location.href='/counter'">⬅️ 返回櫃檯</button><button class="page-back" aria-label="返回首頁" title="返回首頁" onclick="location.href='/'">🏠 首頁</button>`:`
  ${((p.keyBorrowed||!p.keyInStore)&&(p.docBorrowed||!p.docPrinted))?'<input id="name" type="hidden"><input id="phone" type="hidden"><input id="store" type="hidden">':`<label>姓名</label><input id="name" autocomplete="off"><label>電話</label><input id="phone" inputmode="tel" autocomplete="off"><label>店名</label><input id="store" autocomplete="off"><p style="font-weight:800;font-size:20px">選擇要借什麼（可複選）</p>`}
  <div class="pickrow"><button type="button" id="pickKey" class="${(p.keyBorrowed||!p.keyInStore)?'ghost':''}" ${(p.keyBorrowed||!p.keyInStore)?'disabled':''}>借鑰匙${p.keyBorrowed?'（已借出）':!p.keyInStore?'（未在店內，洽承辦）':' ✓'}</button>
  <button type="button" id="pickDoc" class="ghost" ${(p.docBorrowed||!p.docPrinted)?'disabled':''}>借產調${p.docBorrowed?'（已借出）':!p.docPrinted?'（未列印，不能外借）':''}</button></div>
  ${((p.keyBorrowed||!p.keyInStore)&&(p.docBorrowed||!p.docPrinted))?'':'<button id="borrowBtn" style="background:linear-gradient(180deg,#ff7043,#d84315);font-size:24px;width:100%;margin:14px 0">🔑 確認借出</button>'}
  ${(p.keyReturnPending||p.docReturnPending)?'<p style="font-weight:800;font-size:20px">已申請歸還，等店內人員確認。</p>':(p.keyBorrowed||p.docBorrowed)?`<label>帶看回饋（可不選）</label><select id="feedback"><option value="">不填</option><option>買方有興趣</option><option>買方考慮中</option><option>買方會出價</option><option>買方沒興趣</option><option>價格太高</option><option>格局不合</option></select><button id="returnBtn" style="background:linear-gradient(180deg,#00acc1,#006064);width:100%;margin:10px 0;font-size:22px">↩️ 申請歸還</button>`:''}
  <p id="msg"></p><button class="page-back" aria-label="返回首頁" title="返回首頁" onclick="location.href='/'">🏠 首頁</button>`}</div>`;
  const mb=document.getElementById('mapBtn');
  if(mb)mb.onclick=()=>window.open('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.address),'_blank');
  const nb=document.getElementById('notifyBtn');
  if(nb)nb.onclick=async()=>{const _nn=document.getElementById('n_name').value.trim(),_np=document.getElementById('n_phone').value.trim(),_ns=document.getElementById('n_store').value.trim();if(!_nn||_np.replace(/\D/g,'').length<9||!_ns){document.getElementById('msg').textContent='請填姓名、正確電話、店名';return}nb.disabled=true;nb.textContent='通知中…';try{const d=await post('/api/notify-agent-expired',{code,
    name:document.getElementById('n_name').value,phone:document.getElementById('n_phone').value,store:document.getElementById('n_store').value});
    document.getElementById('msg').textContent=d.agentNotified?'已通知承辦人，請等承辦確認委託狀態。':'已送到後台待審核，請等店內確認。'}
    catch(e){document.getElementById('msg').textContent=e.message;nb.disabled=false;nb.textContent='一鍵通知承辦'}};
  const phone=document.getElementById('phone');
  if(phone){const _lookup=async()=>{const _v=phone.value,digits=_v.replace(/\D/g,'');if(digits.length!==10)return;try{const d=await api('/api/borrower-lookup?phone='+encodeURIComponent(_v));if(phone.value!==_v)return;if(d.name){document.getElementById('name').value=d.name;document.getElementById('store').value=d.store}}catch(e){}};phone.addEventListener('input',_lookup);phone.addEventListener('blur',async()=>{const digits=phone.value.replace(/\D/g,'');if(digits.length<9||digits.length>10){document.getElementById('msg').textContent='⚠️ 電話號碼好像少一位，請檢查';return}_lookup()})}
  const nameInput=document.getElementById('name');
  if(nameInput)nameInput.addEventListener('blur',async()=>{const _v=nameInput.value.trim();if(!_v||!token)return;try{const d=await api('/api/borrower-by-name?name='+encodeURIComponent(_v));if(nameInput.value.trim()!==_v)return;if(d.phone){document.getElementById('phone').value=d.phone;document.getElementById('store').value=d.store}}catch(e){}});
  const pick={key:!(p.keyBorrowed||!p.keyInStore),doc:false};
  try{localStorage.removeItem('borrower')}catch(e){}
  const pk=document.getElementById('pickKey'),pd=document.getElementById('pickDoc');
  if(pk)pk.onclick=()=>{pick.key=!pick.key;pk.className=pick.key?'':'ghost';pk.textContent='借鑰匙'+(pick.key?' ✓':'')};
  if(pd)pd.onclick=()=>{pick.doc=!pick.doc;pd.className=pick.doc?'':'ghost';pd.textContent='借產調'+(pick.doc?' ✓':'')};
  const bb=document.getElementById('borrowBtn');
  if(bb)bb.onclick=async()=>{if(bb.disabled)return;if(!pick.key&&!pick.doc){alert('請先選要借鑰匙或產調');return}const digits=phone.value.replace(/\D/g,'');
    if(digits.length<9||digits.length>10){alert('電話號碼好像少一位，請檢查再借出');return}
    bb.disabled=true;bb.textContent='借出處理中…';try{await post('/api/borrow',{code,name:nameEl(),phone:phone.value,store:document.getElementById('store').value,
    borrowKey:pick.key,borrowDoc:pick.doc});
    app.innerHTML='<div class="card result-card result-borrow"><img src="/cheer.gif" alt="祝你成交，冒泡連連"><p class="result-status">借出完成，逾時 10 小時將提醒歸還。</p><button class="result-done" onclick="location.href=&quot;/counter&quot;">完成</button></div>';window.scrollTo(0,0)}
    catch(e){const _m=document.getElementById('msg');if(_m)_m.textContent=e.message;bb.disabled=false;bb.textContent='確認借出'}};
  function nameEl(){return document.getElementById('name').value}
  window._checkDiff=async()=>true;
  const rb=document.getElementById('returnBtn');
  if(rb)rb.onclick=async()=>{if(rb.disabled)return;rb.disabled=true;rb.textContent='歸還處理中…';try{await post('/api/return-request',{code,feedback:(document.getElementById('feedback')||{}).value||''});
    app.innerHTML='<div class="card result-card result-return"><img src="/thanks.gif" alt="謝謝帶看，收斡不斷"><p class="result-status">↩️ 已歸還，謝謝帶看。</p><button class="result-done" onclick="location.href=&quot;/counter&quot;">完成</button></div>';window.scrollTo(0,0)}
    catch(e){rb.disabled=false;rb.textContent='確認歸還';alert(e.message)}};
}

// ---------- admin ----------
async function homeInner(keep){const _keepY=keep?window.scrollY:0;const _keepQ=keep?(document.getElementById('q')?.value||''):'';const _keepAgent=keep?(document.getElementById('agentFilter')?.value||''):'';const _keepStore=keep?(document.getElementById('storeFilter')?.value||''):'';
  const st=await api('/api/setup-status');
  if(st.needsSetup){app.innerHTML=`<div class="card"><h2>第一次設定</h2>
    <label>完整管理員 PIN（最高權限，含賀成交圖，至少 6 碼）</label><input id="sup" type="password">
    <label>管理員 PIN（店長/秘書，看不到賀成交圖，至少 6 碼）</label><input id="ap" type="password">
    <label>店內人員 PIN</label><input id="sp" type="password">
    <button id="setupBtn">設定完成</button></div>`;
    document.getElementById('setupBtn').onclick=async()=>{try{await post('/api/setup',{superPin:sup.value,adminPin:ap.value,staffPin:sp.value});home()}catch(e){alert(e.message)}};return}
  if(!token){app.innerHTML=`<div class="card"><h2>店內登入</h2><input id="loginName" type="hidden" value=""><label>PIN</label><input id="pin" type="password">
    <button id="loginBtn">登入</button><p>借鑰匙的人不用登入，掃櫃檯 QR 進櫃檯版。</p></div>`;
    document.getElementById('loginBtn').onclick=async()=>{try{const d=await post('/api/login',{name:document.getElementById('loginName').value.trim(),pin:pin.value});localStorage.setItem('loginName',d.name||'');localStorage.setItem('confirmer',d.name||'');
      token=d.token;role=d.role;sharedPin=!!d.sharedPin;superAdminSet=!!d.superAdminSet;localStorage.setItem('token',token);localStorage.setItem('role',role);localStorage.setItem('sharedPin',sharedPin?'1':'0');localStorage.setItem('superAdminSet',superAdminSet?'1':'0');home()}catch(e){alert(e.message)}};return}
  const s=await api('/api/state'+(window._storeSite?'?store='+encodeURIComponent(window._storeSite):''));if(s.auth){role=s.auth.role||role;sharedPin=!!s.auth.sharedPin;superAdminSet=!!s.auth.superAdminSet;localStorage.setItem('role',role);localStorage.setItem('sharedPin',sharedPin?'1':'0');localStorage.setItem('superAdminSet',superAdminSet?'1':'0')}window._guestNeeds=s.guestNeeds||[];
  const now=Date.now();
  const _codes=new Set(s.properties.map(p=>p.code));const _recs=s.records.filter(r=>_codes.has(r.code));
  const overdue=_recs.filter(r=>r.status==='借出中'&&now-new Date(r.borrowedAt)>10*3600e3);
  const pending=_recs.filter(r=>r.status==='待確認歸還');
  const out=_recs.filter(r=>r.status==='借出中');
  const expiring=s.properties.filter(p=>p.commissionEnd&&['委託中','已延期'].includes(p.status)&&new Date(p.commissionEnd+'T23:59:59+08:00')-now<7*86400e3&&new Date(p.commissionEnd+'T23:59:59+08:00')>now);
  const unbound=s.properties.filter(p=>p.agent&&!/^\d{4}[\/\-]\d{1,2}/.test(p.agent)&&['委託中','已延期'].includes(p.status)&&!p.agentLineId&&!(s.contacts||[]).some(c=>c.name&&c.name===p.agent));
  const expired=s.properties.filter(p=>p.status==='已過期'||(p.commissionEnd&&new Date(p.commissionEnd+'T23:59:59+08:00')<now&&['委託中','已延期'].includes(p.status)));
  {const _hr=document.getElementById('headRole');if(_hr)_hr.textContent=roleLabel(role)}window._contacts=s.contacts||[];window._duty=s.duty||{};window._secretaryId=s.settings.secretaryId||'';
  app.innerHTML=`
  <div class="page" data-page="home"><div class="card stats-card">${storeSwitchHtml()}<div class="stats">
    <div class="card stat" style="cursor:pointer" onclick="statGo('all')"><span class="stat-label"><i class="dot navy"></i>有效物件</span><b>${s.properties.filter(p=>['委託中','已延期'].includes(p.status)).length}</b></div>
    <div class="card stat" style="cursor:pointer" onclick="statGo('out')"><span class="stat-label"><i class="dot orange"></i>借出中</span><b>${out.length}</b></div>
    <div class="card stat" style="cursor:pointer" onclick="goPage('pending')"><span class="stat-label"><i class="dot blue"></i>待確認歸還</span><b>${pending.length}</b></div>
    <div class="card stat" style="cursor:pointer" onclick="statGo('overdue')"><span class="stat-label"><i class="dot red"></i>逾時未還</span><b>${overdue.length}</b></div>
    <div class="card stat" style="cursor:pointer" onclick="goPage('reviews')"><span class="stat-label"><i class="dot teal"></i>待審核</span><b>${(s.reviews||[]).length}</b></div><div class="card stat" style="cursor:pointer" onclick="goPage('needs')"><span class="stat-label"><i class="dot purple"></i>客人需求</span><b>${(s.guestNeeds||[]).filter(n=>!n.done).length}</b></div>
  </div></div>
  <div class="card app-apps"><h3 class="section-title">常用功能</h3><div class="app-grid">
    <button class="app-icon" onclick="goPage('cabinet')"><span class="ai ai-blue">🔑</span>鑰匙櫃</button>
    <button class="app-icon" onclick="goPage('org')"><span class="ai ai-teal">🏠</span>物件</button>
    <button class="app-icon" onclick="goPage('outlist')"><span class="ai ai-orange">👤</span>在誰身上</button>
    <button class="app-icon" onclick="goPage('intake');loadIntake()"><span class="ai ai-purple">📥</span>進案統計</button>
    <button class="app-icon" onclick="goPage('duty')"><span class="ai ai-pink">🗓️</span>值班班表</button>
    <button class="app-icon" onclick="goPage('food');loadFood()"><span class="ai ai-green">🍱</span>團隊點餐</button>
    <button class="app-icon" onclick="goPage('sales');loadSales()"><span class="ai ai-red">📊</span>成交明細</button>
    <button class="app-icon" onclick="goPage('more')"><span class="ai ai-gray">•••</span>更多</button>
  </div></div>
  <div class="card" id="intakeHomeCard"><h3 class="section-title">📥 本月進案</h3><p style="font-weight:800;color:#5b6b82">載入進案小卡中…</p></div>
  ${(overdue.length||pending.length||(isAdmin()&&(expiring.length||expired.length||unbound.length)))?`<div class="card"><h3 class="section-title">今日待辦</h3>
  ${overdue.map(r=>`<div class="todo-row"><p style="margin:0"><span class="badge over">逾時未還</span> <b>${esc(r.code)} ${r.itemType==='doc'?'產調':'鑰匙'}</b> ${esc(r.name)} ${esc(r.phone)}</p><div class="todo-actions"><button class="ghost small" onclick="location.href='tel:${esc(r.phone)}'">📞 打給借用人</button><button id="cfbtn_${esc(r.id)}" class="small" style="background:#00838f" onclick="confirmOutReturn('${esc(r.id)}')">✅ 確認收回</button></div></div>`).join('')}
  ${pending.map(r=>`<div class="todo-row"><p style="margin:0"><span class="badge out">待確認歸還</span> <b>${esc(r.code)} ${r.itemType==='doc'?'產調':'鑰匙'}</b> ${esc(r.name)}</p><div class="todo-actions"><button id="cfbtn_${esc(r.id)}" class="small" style="background:#00838f" onclick="confirmOutReturn('${esc(r.id)}')">✅ 確認收回</button><button class="danger small" onclick="rejectReturn('${esc(r.id)}')">還沒收到</button></div></div>`).join('')}
  ${isAdmin()&&expiring.length?`<button style="background:#f0b429;color:#333" onclick="document.getElementById('expSoon').style.display=document.getElementById('expSoon').style.display==='none'?'block':'none'">⚠️ 快過期 ${expiring.length} 件（點開看清單）</button><div id="expSoon" style="display:none"><label>選業務查詢</label><select onchange="document.querySelectorAll('#expSoon p[data-agent]').forEach(el=>el.style.display=(!this.value||el.dataset.agent===this.value)?'block':'none')"><option value="">全部業務（${expiring.length} 件）</option>${[...new Set(expiring.map(p=>p.agent||'未填'))].sort().map(n=>'<option value="'+esc(n)+'">'+esc(n)+'（'+expiring.filter(p=>(p.agent||'未填')===n).length+' 件）</option>').join('')}</select>${expiring.map(p=>`<div data-agent="${esc(p.agent||'未填')}" class="todo-row" style="background:#fff3b0;border:2px solid #f0b429;border-radius:12px;padding:10px 14px"><p style="margin:0"><b>${esc(p.code)}</b> ${esc(p.address)}（${esc(p.commissionEnd)}）承辦人 ${esc(p.agent)}</p><div class="todo-actions"><button class="ghost small" onclick="jumpCabinet('${esc(p.code)}')">查鑰匙</button><button class="ghost small" onclick="editProperty('${esc(p.code)}')">編輯／延期</button></div></div>`).join('')}</div>`:''}
  ${false?`<button class="danger" onclick="document.getElementById('expDone').style.display=document.getElementById('expDone').style.display==='none'?'block':'none'">委託已過期 ${expired.length} 件（點開看清單）</button><div id="expDone" style="display:none"><button class="danger" onclick="batchExpired('close')">批次改委託結束</button><button class="ghost" onclick="batchExpired('transfer')">批次轉承辦</button> <button class="danger" onclick="deleteAgent()">移除該業務全部資料</button><label>選業務查詢</label><select id="expAgentSel" onchange="document.querySelectorAll('#expDone p[data-agent]').forEach(el=>el.style.display=(!this.value||el.dataset.agent===this.value)?'block':'none')"><option value="">全部業務（${expired.length} 件）</option>${[...new Set(expired.map(p=>p.agent||'未填'))].sort().map(n=>'<option value="'+esc(n)+'">'+esc(n)+'（'+expired.filter(p=>(p.agent||'未填')===n).length+' 件）</option>').join('')}</select>${expired.map(p=>`<p data-agent="${esc(p.agent||'未填')}"><span class="badge over">已過期</span> ${esc(p.code)} ${esc(p.address)}（${esc(p.commissionEnd)}）承辦人 ${esc(p.agent)}</p>`).join('')}</div>`:''}
  ${isAdmin()&&unbound.length?`<button class="danger" onclick="document.getElementById('unboundBox').style.display=document.getElementById('unboundBox').style.display==='none'?'block':'none'">承辦未綁 LINE ${unbound.length} 件（點開看清單）</button><div id="unboundBox" style="display:none">${unbound.map(p=>`<div class="todo-row"><p style="margin:0">${esc(p.agent)}（${esc(p.address)}）</p><div class="todo-actions"><button class="ghost small" onclick="goPage('settings')">去綁定設定</button><button class="ghost small" onclick="editProperty('${esc(p.code)}')">編輯物件</button></div></div>`).join('')}</div>`:''}
  </div>`:''}
  ${(()=>{const _out3=out.filter(r=>Date.now()-new Date(r.borrowedAt).getTime()>3*86400e3);const _needOld=(s.guestNeeds||[]).filter(n=>!n.done&&Date.now()-new Date(n.lastAt||n.at).getTime()>86400e3);const _noDoc=s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&!(p.docs&&p.docs['謄本']&&(Array.isArray(p.docs['謄本'])?p.docs['謄本'].length:p.docs['謄本'])));const _byAgent={};_noDoc.forEach(p=>{_byAgent[p.agent||'未填']=(_byAgent[p.agent||'未填']||0)+1});return `<div class="card"><h3>🔔 待處理</h3><p style="font-size:20px;font-weight:900">🔑 借出超過3天 ${_out3.length} 件・🆕 客人需求超過1天未處理 <span style="color:${_needOld.length?'#c00':'inherit'}">${_needOld.length} 件</span>・📄 缺謄本 ${_noDoc.length} 件</p>${_out3.length?'<button class="ghost" onclick="document.getElementById(\'out3Box\').style.display=document.getElementById(\'out3Box\').style.display===\'none\'?\'block\':\'none\'">🔑 借出超過3天清單</button><div id="out3Box" style="display:none">'+_out3.map(r=>{const p=s.properties.find(x=>x.code===r.code);return '<p>'+esc(p?p.address:r.code)+'（'+esc(r.name)+'，借 '+Math.floor((Date.now()-new Date(r.borrowedAt).getTime())/86400e3)+' 天）</p>'}).join('')+'</div>':''}${_noDoc.length?'<button class="ghost" onclick="document.getElementById(\'noDocBox\').style.display=document.getElementById(\'noDocBox\').style.display===\'none\'?\'block\':\'none\'">📄 缺謄本依承辦人</button><div id="noDocBox" style="display:none">'+(()=>{const _pri=p=>{const _dl=p.commissionEnd?(new Date(p.commissionEnd+'T23:59:59+08:00')-Date.now())/86400e3:999;const _age=p.commissionStart?(Date.now()-new Date(p.commissionStart).getTime())/86400e3:999;if((p.weekCount||0)>=1)return 1;if(_age<=30)return 2;if(_dl>60&&parseFloat(p.price)<=1000)return 3;if(_dl<=30)return 5;return 4};const _sorted=_noDoc.slice().sort((x,y)=>_pri(x)-_pri(y));return '<p><b>優先順序：1本週帶看 2新委託30天內 3委託剩60天以上且1000萬內 4其他 5快到期暫緩</b></p>'+Object.entries(_byAgent).sort((x,y)=>y[1]-x[1]).map(([n,c])=>'<p>'+esc(n)+'：'+c+' 件</p>').join('')+'<hr>'+_sorted.slice(0,100).map(p=>'<p>優先'+_pri(p)+'｜'+esc(p.code)+' '+esc(p.address)+'（'+esc(p.agent||'')+'）</p>').join('')+'<p>先顯示前100件，補完自動往下</p>'})()+'</div>':''}</div>`})()}
  ${(()=>{const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});
  const tb=_recs.filter(r=>new Date(r.borrowedAt).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'})===today);
  return `<div class="card"><h3>📋 今日彙總</h3><p style="font-size:20px;font-weight:800">今天借出 ${tb.length} 件・今天歸還 ${_recs.filter(r=>r.returnedAt&&new Date(r.returnedAt).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'})===today).length} 件・目前在外 ${out.length} 件・還沒還 ${out.length} 件・待確認歸還 ${pending.length} 件・逾時 ${overdue.length} 件${isAdmin()?'・委託 7 天內到期 '+expiring.length+' 件':''}</p>${overdue.length?'<p style=\'color:#c00;font-weight:900\'>⚠️ 逾時未還：'+overdue.map(r=>{const p=s.properties.find(x=>x.code===r.code);return esc(p?p.address:r.code)+'（'+esc(r.name)+'）'}).join('、')+'</p>':''}</div>`})()}
  </div>
<div class="page" data-page="needs" style="display:none"><div class="card"><h3>🆕 客人需求（訂閱新物件：${s.subscribers||0} 人）</h3><p style="font-size:20px;font-weight:900;background:#fff3e0;border-radius:12px;padding:10px">🗓️ ${esc(todayDutyText())}</p><h4>🔴 未處理</h4>${(s.guestNeeds||[]).filter(n=>!n.done).map(needCard).join('')||'<p>尚無未處理需求。</p>'}<h4>🟢 已處理</h4>${(s.guestNeeds||[]).filter(n=>n.done).map(needCard).join('')||'<p>尚無已處理。</p>'}</div></div>
  <div class="page" data-page="more" style="display:none"><h2 class="page-title">更多</h2>
  <div class="card more-card">
    ${isStandaloneApp()?'':'<button class="more-row" onclick="installApp()"><span class="ai ai-red">📱</span><span class="more-label">加入主畫面（像 App 開啟）</span><span class="more-chev">›</span></button>'}
    <button class="more-row" onclick="goPage('cabinet')"><span class="ai ai-blue">🔑</span><span class="more-label">鑰匙櫃</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('org')"><span class="ai ai-teal">🗂️</span><span class="more-label">物件清單</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('outlist')"><span class="ai ai-orange">👤</span><span class="more-label">鑰匙在誰身上</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('pending')"><span class="ai ai-green">↩️</span><span class="more-label">待確認歸還</span><span class="more-badge">${pending.length}</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('ranking')"><span class="ai ai-yellow">🏆</span><span class="more-label">本週排行榜</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('intake');loadIntake()"><span class="ai ai-purple">📥</span><span class="more-label">進案統計</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('records')"><span class="ai ai-gray">🧾</span><span class="more-label">借還紀錄</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('duty')"><span class="ai ai-pink">🗓️</span><span class="more-label">值班班表</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('food');loadFood()"><span class="ai ai-green">🍱</span><span class="more-label">團隊點餐</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('sales');loadSales()"><span class="ai ai-red">📊</span><span class="more-label">成交明細</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('needs')"><span class="ai ai-orange">🆕</span><span class="more-label">客人需求</span><span class="more-badge">${(s.guestNeeds||[]).filter(n=>!n.done).length}</span><span class="more-chev">›</span></button>
    <button class="more-row" onclick="goPage('reviews')"><span class="ai ai-teal">🔍</span><span class="more-label">待審核</span><span class="more-badge">${(s.reviews||[]).length}</span><span class="more-chev">›</span></button>
    ${isSuper()?'<button class="more-row" onclick="goPage(\'deal\');renderDeal()"><span class="ai ai-red">🎉</span><span class="more-label">賀成交圖</span><span class="more-chev">›</span></button>':''}
    ${sharedPin?'<button class="more-row" onclick="goPage(\'nego\');renderNegotiation()"><span class="ai ai-purple">🤝</span><span class="more-label">議價分析</span><span class="more-chev">›</span></button><button class="more-row" onclick="goPage(\'peer\');renderPeer()"><span class="ai ai-teal">🏘️</span><span class="more-label">同業比對</span><span class="more-chev">›</span></button>':''}
    ${isAdmin()?'<button class="more-row" onclick="goPage(\'manage\')"><span class="ai ai-blue">🛠️</span><span class="more-label">物件管理</span><span class="more-chev">›</span></button><button class="more-row" onclick="goPage(\'settings\')"><span class="ai ai-green">💬</span><span class="more-label">LINE 設定</span><span class="more-chev">›</span></button>':''}
  </div>
  <div class="card more-card"><div class="more-row static"><span class="ai ai-gray">👤</span><span class="more-label">目前身分</span><span class="more-value">${roleLabel(role)}</span></div>
  <button class="more-row danger-row" onclick="logout()"><span class="ai ai-red">⎋</span><span class="more-label">登出</span><span class="more-chev">›</span></button></div>
  </div>
  <div class="page" data-page="cabinet" style="display:none"><div id="sec-cabinet"></div></div><div class="page" data-page="org" style="display:none">${isAdmin()?`<div class="card"><h3>🔗 一鍵自動比對網址</h3><button onclick="autoMatchUrls()" style="width:100%;font-size:20px">🔗 一鍵自動比對網址</button><button class="ghost" onclick="rematchUrls()">只看目前配對數字</button><div id="rematchResult">${window._autoMatchMsg?'<p style="font-weight:900">🔗 '+esc(window._autoMatchMsg)+'</p>':''}</div>${warnHtml(s)}</div>`:''}    <div class="card"><h3>🗂️ 物件整理</h3><p>貼上有效物件編號（一行一個），不在清單的自動改解約</p><textarea id="validCodes" rows="5" placeholder="AA1234567"></textarea><button onclick="markValid()" style="width:100%">⚡ 依有效清單整理</button><div id="validBox"></div><div class="tabs">
    <button class="ghost" onclick="orgList('valid')">✅ 有效 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&!(p.commissionEnd&&new Date(p.commissionEnd+'T23:59:59+08:00')<Date.now())).length}</button>
    <button class="ghost" onclick="orgList('expired')">⏰ 過期 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&p.commissionEnd&&new Date(p.commissionEnd+'T23:59:59+08:00')<Date.now()).length}</button>
    <button class="ghost" onclick="orgList('closed')">❌ 解約 ${s.properties.filter(p=>['委託結束','屋主不賣'].includes(p.status)).length}</button>
    <button class="ghost" onclick="orgList('sold')">🎉 成交 ${s.properties.filter(p=>p.status==='已成交').length}</button></div>
    <p><b>吉安和平 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&p.store==='吉安和平').length} 件</b>　<b>重劃和平 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&p.store==='重劃和平').length} 件</b></p><label>選業務</label><select id="orgAgent" onchange="orgList(window._org||'valid')"><option value="">全部業務</option>${["何怡珍","唐語茜","陳子茜","林紫羚","瞿君容","鄭志偉","許耕豪","何佳蓉","彭康治","彭穎蓁","沈慕凡","洪傑紳","唐嘉萍","邱廉芳","盧姿妙", "古家銘", "葉蕙菱", "戴淑萍", "王靜雪", "黎杭菊", "黃進財", "周靖富", "洪慈君", "邱慧玲", "林煥鈞", "羅毅展", "彭曉君", "温珞廷", "錢宜邦", "陳詩羽", "林瑋倢", "馮郁涵", "陳姸妤", "黃玥靜", "賴柏元", "陳姸邑", "楊居龍", "彭穎蓁", "鍾元迪", "余立夫", "林億盈", "高銘謙", "彭康政", "羅建櫻", "周麗娟", "李麗華", "李建明", "楊耀華", "許琳", "吳福隆", "林宣瑤", "郭逢英", "游貴宏", "張秀娟", "彭康治", "張美姝", "鍾嘉祐", "陳芊卉", "韓叢任", "彭勝銀", "賴偉鴻", "楊士寬", "游立銘", "林佳樺"].map(n=>'<option>'+esc(n)+'</option>').join('')}</select>
    <div id="orgBox"></div><h4>🔗 網址未比對分類（有效物件）</h4><div class="tabs">
<button class="ghost" onclick="missCat('all')">全部未比對 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&!p.url).length}</button>
<button class="ghost" onclick="missCat('general')">一般缺網址 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&!p.url&&!noWebsite(p)&&!TRANSFER_AGENTS.includes(p.agent)).length}</button>
<button class="ghost" onclick="missCat('taipei')">台北特區 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&!p.url&&isTaipeiSpecial(p)).length}</button>
<button class="ghost" onclick="missCat('presale')">預售總表 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&!p.url&&isPresaleMaster(p)).length}</button>
<button class="ghost" onclick="missCat('ji')">吉安和平未比對 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&!p.url&&p.store==='吉安和平').length}</button>
<button class="ghost" onclick="missCat('chong')">重劃和平未比對 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&!p.url&&p.store==='重劃和平').length}</button>
<button class="ghost" onclick="missList('doc')">📄 缺謄本 ${s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&!(p.docs&&p.docs['謄本'])).length}</button></div><div id="missBox"></div></div>
</div>
  <div class="page" data-page="outlist" style="display:none"><div id="tab-outlist"></div></div>
  <div class="page" data-page="pending" style="display:none"><h2 style="margin:16px 4px 8px">待確認歸還</h2><div id="tab-pending"></div></div>
  <div class="page" data-page="ranking" style="display:none"><div id="tab-ranking"></div></div>
  <div class="page" data-page="intake" style="display:none"><div id="tab-intake"><div class="card"><p>載入進案統計中…</p></div></div></div>
  <div class="page" data-page="food" style="display:none"><div id="tab-food"><div class="card"><p>載入點餐中…</p></div></div></div>
  ${isSuper()?'<div class="page" data-page="deal" style="display:none"><div id="tab-deal"></div></div>':''}
  ${sharedPin?'<div class="page" data-page="nego" style="display:none"><div id="tab-nego"></div></div>':''}
  ${sharedPin?'<div class="page" data-page="peer" style="display:none"><div id="tab-peer"></div></div>':''}
  <div class="page" data-page="sales" style="display:none"><div id="tab-sales"></div></div>
  <div class="page" data-page="records" style="display:none"><h2 style="margin:16px 4px 8px">借還紀錄</h2><div id="tab-records"></div></div>
  ${isAdmin()?'<div class="page" data-page="manage" style="display:none"><h2 style="margin:16px 4px 8px">物件管理／匯入</h2><div id="tab-manage"></div></div><div class="page" data-page="settings" style="display:none"><h2 style="margin:16px 4px 8px">LINE 設定</h2><div id="tab-settings"></div></div>':''}
  <div class="page" data-page="duty" style="display:none">${isAdmin()?'<div class="card"><h3>🎲 自動排班</h3><p style="font-weight:800">每天每店2人（早班1人＋晚班1人、同日不重複），隨機分配、次數盡量平均、盡量不連續值班。</p><p>不排班：吉安和平 古家銘、唐嘉萍；重劃和平 羅建櫻、林佳樺、唐嘉萍。</p><label style="display:block;font-weight:900;font-size:18px;max-width:100%;min-width:0">月份 <input type="month" id="dutyAutoMonth" style="display:block;width:100%;max-width:100%;min-width:0;box-sizing:border-box;font-size:18px;padding:12px;margin-top:6px"></label><button onclick="dutyAutoPreview()" style="width:100%;font-size:20px;margin-top:10px">🎲 自動排班（先預覽）</button><div id="dutyAutoBox"></div></div>':''}<div class="card"><h3>✏️ 手動修改班表</h3><p style="font-weight:800">點月曆任一天，輸入早班、晚班姓名（空格分開），清空按確定可刪除當天班表。</p><div class="tabs"><button class="ghost" onclick="window._dutyOff=(window._dutyOff||0)-1;home(true);goPage('duty')">⬅️ 上個月</button><button class="ghost" onclick="window._dutyOff=0;home(true);goPage('duty')">本月</button><button class="ghost" onclick="window._dutyOff=(window._dutyOff||0)+1;home(true);goPage('duty')">下個月 ➡️</button></div></div>${['吉安和平','重劃和平'].map(store=>{const now=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Taipei'}));now.setMonth(now.getMonth()+(window._dutyOff||0));const y=now.getFullYear(),mo=now.getMonth();const first=new Date(y,mo,1).getDay();const days=new Date(y,mo+1,0).getDate();const nameOf=v=>{const ids=Array.isArray(v)?v:(v?[v]:[]);return ids.map(id=>String(id).startsWith('name:')?String(id).slice(5):((s.contacts||[]).find(c=>c.id===id)||{}).name||'').filter(Boolean)};let cells='';const todayDs=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});for(let i=0;i<first;i++)cells+='<div style="min-width:0;min-height:58px"></div>';for(let d=1;d<=days;d++){const ds=y+'-'+String(mo+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');const names=nameOf(((s.duty||{})[store]||{})[ds]);const dow=new Date(y,mo,d).getDay();const weekend=dow===0||dow===6;const isToday=ds===todayDs;const labels=[0,1].map(i=>names[i]?'<div style="background:'+(i===0?'#e3f0ff':'#ffeedd')+';color:'+(i===0?'#0a3d91':'#9a4a00')+';border-radius:5px;padding:2px 1px;margin-top:3px;font-size:11px;line-height:1.25;font-weight:800;white-space:nowrap;overflow:hidden;text-align:center;letter-spacing:-.5px">'+(i===0?'早 ':'晚 ')+esc(names[i])+'</div>':'<div style="margin-top:3px;font-size:11px;line-height:1.25;padding:2px 1px;color:#c3ccd8;text-align:center">—</div>').join('');cells+='<div onclick="editDuty(\''+store+'\',\''+ds+'\')" style="cursor:pointer;min-width:0;min-height:58px;box-sizing:border-box;border:1px solid '+(isToday?'#0a2a5e':'#e2e8f2')+';border-radius:8px;padding:3px 2px;background:#fff;overflow:hidden"><div style="text-align:left;line-height:1"><span style="display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;border-radius:50%;font-size:13px;font-weight:900;'+(isToday?'background:#0a2a5e;color:#fff':'color:'+(weekend?'#d92d20':'#10233f'))+'">'+d+'</span></div>'+labels+'</div>'}return '<div class="card" style="background:#fff;border-radius:16px;padding:12px 8px;box-sizing:border-box;max-width:100%;overflow:hidden"><h3 style="color:#0a2a5e;margin:2px 4px 10px">🗓️ '+store+'店 '+y+'年'+(mo+1)+'月值班表</h3><div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;text-align:center;font-weight:900;font-size:13px;color:#fff;background:#0a2a5e;border-radius:8px;padding:6px 0;margin-bottom:4px"><div style="color:#ffb3ab">日</div><div>一</div><div>二</div><div>三</div><div>四</div><div>五</div><div style="color:#ffb3ab">六</div></div><div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;width:100%;box-sizing:border-box">'+cells+'</div><p style="margin:8px 4px 0;font-size:13px;font-weight:700;color:#5b6b82"><span style="background:#e3f0ff;color:#0a3d91;border-radius:4px;padding:1px 6px">早</span> 早班　<span style="background:#ffeedd;color:#9a4a00;border-radius:4px;padding:1px 6px">晚</span> 晚班　點日期可手動修改</p></div>'}).join('')}${(()=>{const rows=s.dutySwaps||[];const fmt=iso=>{const d=new Date(iso);return isNaN(d)?esc(iso||''):d.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})};return '<div class="card"><button class="ghost" style="width:100%;font-size:20px;font-weight:900;text-align:left" onclick="const b=document.getElementById(\'dutySwapBox\');b.style.display=b.style.display===\'none\'?\'block\':\'none\'">🔄 換班紀錄（'+rows.length+' 筆）▼</button><div id="dutySwapBox" style="display:none"><p style="font-weight:800;color:#5b6b82">申請紀錄不可刪除；業務只看得到與自己相關的紀錄。</p>'+(rows.length?rows.map(r=>'<div style="border:1px solid #dbe4f0;border-radius:12px;padding:10px 12px;margin:8px 0;background:#f8fbff"><b>'+fmt(r.at)+' 申請</b>　'+esc(r.applicantName||r.from||'')+'（'+esc(r.applicantRole||'業務')+'・'+esc(r.source||'私訊')+'）<br><b>'+esc(r.store||'')+' '+esc(r.date||'')+' '+esc(r.shift||'')+'</b>：'+esc(r.from||'')+' → '+esc(r.to||'')+'</div>').join(''):'<p>尚無換班紀錄。</p>')+'</div></div>'})()}</div>
<div class="page" data-page="reviews" style="display:none"><h2 style="margin:16px 4px 8px">待審核</h2><div id="tab-reviews"></div></div>
`;
  const _rank=p=>{const od=r=>r&&r.status==='借出中'&&now-new Date(r.borrowedAt)>10*3600e3;
if(od(p.keyRecord)||od(p.docRecord))return 0;
if((p.keyRecord&&p.keyRecord.status==='待確認歸還')||(p.docRecord&&p.docRecord.status==='待確認歸還'))return 1;
if(p.keyRecord||p.docRecord)return 2;
if(p.commissionEnd&&['委託中','已延期'].includes(p.status)&&new Date(p.commissionEnd+'T23:59:59+08:00')-now<14*86400e3&&new Date(p.commissionEnd+'T23:59:59+08:00')>now)return 3;
if(p.status==='已過期')return 4;
return 5};
s.properties.sort((x,y)=>_rank(x)-_rank(y));
window._state=s;
showTab('cabinet',document.getElementById('sec-cabinet'));
showTab('outlist',document.getElementById('tab-outlist'));
showTab('pending',document.getElementById('tab-pending'));
showTab('ranking',document.getElementById('tab-ranking'));
showTab('records',document.getElementById('tab-records'));
if(isAdmin()){showTab('manage',document.getElementById('tab-manage'));showTab('settings',document.getElementById('tab-settings'))}
showTab('reviews',document.getElementById('tab-reviews'));
const _pg=window._page||'home';goPage(document.querySelector('.page[data-page="'+_pg+'"]')?_pg:'home',keep);setTimeout(loadIntakeHomeCard,0);if(isAdmin()&&!window._autoMatchChecked){window._autoMatchChecked=1;api('/api/auto-match-urls').then(s=>{if(s&&(s.error||s.running||s.finishedAt)){window._autoMatchMsg=s.msg||'';const el=document.getElementById('rematchResult');if(el)el.innerHTML='<p style="font-weight:900'+(s.error?';color:#c00':'')+'">'+(s.error?'⚠️ ':'🔗 ')+esc(s.msg||'')+'</p>'}}).catch(()=>{})}if(keep){const _q=document.getElementById('q');if(_q)_q.value=_keepQ;const _af=document.getElementById('agentFilter');if(_af)_af.value=_keepAgent;const _sf=document.getElementById('storeFilter');if(_sf)_sf.value=_keepStore;if(_q)filterCabinet();requestAnimationFrame(()=>window.scrollTo(0,_keepY));setTimeout(()=>window.scrollTo(0,_keepY),80);setTimeout(()=>window.scrollTo(0,_keepY),350)}
}
async function logout(){try{await post('/api/logout',{})}catch(e){}token='';role='';sharedPin=false;superAdminSet=false;window._page='home';localStorage.clear();home()}
function recBadge(r){if(!r)return '<span class="badge ok">在店內</span>';
  const hrs=(Date.now()-new Date(r.borrowedAt))/3600e3,over=hrs>10,near=hrs>8;
  const dur=hrs<1?Math.max(1,Math.round(hrs*60))+' 分鐘':hrs.toFixed(1).replace(/\.0$/,'')+' 小時';
  return `<span class="badge ${over?'over':'out'}">${r.status}${over?'・逾時':''}</span> <b style="color:${over||near?'#c00':'#1d1d1f'};font-size:19px">已借出 ${dur}</b><br><small>${esc(r.name)}（${esc(r.store)}）${esc(r.phone)}<br>${new Date(r.borrowedAt).toLocaleString('zh-TW')}</small>${over?`<br><button class="ghost" onclick="location.href='tel:${esc(r.phone)}'">📞 打給借用人</button>`:''}`}
function jumpTo(id){const e=document.getElementById(id);if(e)e.scrollIntoView({behavior:'smooth'})}
function showTab(t,elOverride){
  const s=window._state,el=elOverride||document.getElementById('tab-'+t)||document.getElementById('sec-cabinet');if(!el)return;
  if(t==='cabinet'){
    const _valid=s.properties.filter(p=>['委託中','已延期'].includes(p.status));const _cnt=f=>_valid.filter(p=>{const od=r=>r&&r.status==='借出中'&&Date.now()-new Date(r.borrowedAt)>10*3600e3;
    const st=(od(p.keyRecord)||od(p.docRecord))?'overdue':(p.keyRecord&&p.keyRecord.status==='待確認歸還')||(p.docRecord&&p.docRecord.status==='待確認歸還')?'pending':(p.keyRecord||p.docRecord)?'out':'in';
    const exp=p.commissionEnd&&['委託中','已延期'].includes(p.status)&&new Date(p.commissionEnd+'T23:59:59+08:00')-Date.now()<14*86400e3&&new Date(p.commissionEnd+'T23:59:59+08:00')>Date.now();
    return f==='all'||(f==='expiring'?exp:f==='out'?(st==='out'||st==='overdue'):st===f)}).length;
    el.innerHTML=`<div id="cabinetSearch"><div style="display:flex;gap:8px;align-items:center"><input id="q" type="search" inputmode="search" autocomplete="off" placeholder="搜尋編號／路名門牌／承辦／借用人／電話" oninput="filterCabinetSoon()" style="margin:0;flex:1;min-width:0"><button type="button" class="ghost" onclick="clearCabinetSearch()" style="flex:0 0 auto">清除</button></div><p style="margin:7px 2px 0;font-size:13px;font-weight:800;color:#64748b">可打多個關鍵字，例：吉安 195 郭逢英；也找得到借用人和電話末碼。</p></div>
    <div class="cabinet-tools" aria-label="鑰匙篩選">
    <select id="agentFilter" aria-label="選擇承辦人" onchange="filterCabinet()">
    <option value="">全部承辦人</option>
    ${[...new Set(s.properties.map(p=>p.agent).filter(n=>n&&!/^\d{4}[\/\-]\d{1,2}/.test(n)&&!/^\d+$/.test(n)))].map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}
    </select>
    <button type="button" class="cabinet-filter${_filter==='all'?' active':''}" data-filter="all" onclick="setFilter('all')">全部 ${_cnt('all')}</button>
    <button type="button" class="cabinet-filter${_filter==='in'?' active':''}" data-filter="in" onclick="setFilter('in')">在店內 ${_cnt('in')}</button>
    <button type="button" class="cabinet-filter${_filter==='out'?' active':''}" data-filter="out" onclick="setFilter('out')">借出中 ${_cnt('out')}</button>
    <button type="button" class="cabinet-filter${_filter==='pending'?' active':''}" data-filter="pending" onclick="setFilter('pending')">待確認 ${_cnt('pending')}</button>
    <button type="button" class="cabinet-filter${_filter==='expiring'?' active':''}" data-filter="expiring" onclick="setFilter('expiring')">委託將到期 ${_cnt('expiring')}</button>
    ${isAdmin()?'<button type="button" class="cabinet-add" onclick="toggleAdd()">＋ 新增物件</button>':''}
    </div>
    <div id="addBox"></div>
    <div class="grid" id="cabinetGrid">${_valid.slice(0,40).map(p=>cabinetCard(p)).join('')}</div><div id="cabinetBatchFoot"><p style="text-align:center;font-weight:900">共 ${_valid.length} 件，已顯示 ${Math.min(40,_valid.length)} 件</p>${_valid.length>40?'<button class="ghost batch-more" onclick="cabinetMore()">顯示更多（再 40 件）</button>':''}</div>`;window._cabinetList=_valid;window._cabinetShown=40;
  }
  if(t==='outlist'){
    const codes=new Set(s.properties.map(p=>p.code));
    const list=s.records.filter(r=>codes.has(r.code)&&(r.status==='借出中'||r.status==='待確認歸還'))
      .sort((x,y)=>new Date(x.borrowedAt)-new Date(y.borrowedAt));
    el.innerHTML='<div class="card summary-card"><h3>🔑 鑰匙／產調在誰身上（'+list.length+' 件）</h3></div>'+
    (list.length?list.map(r=>{const p=s.properties.find(x=>x.code===r.code)||{};
      const hrs=(Date.now()-new Date(r.borrowedAt))/3600e3,over=r.status==='借出中'&&hrs>10;
      const dur=hrs<1?Math.max(1,Math.round(hrs*60))+' 分鐘':hrs.toFixed(1).replace(/\.0$/,'')+' 小時';
      const map='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.address||'');
      const item=r.itemType==='doc'?'產調':'鑰匙';
      return `<div class="card out-card" style="${over?'border:3px solid #e03131':''}"><h3>${esc(r.code)} ${item} <span class="badge ${over?'over':'out'}">${r.status}${over?'・逾時':''}</span></h3>
      <p>${esc(p.address||'')}<br>承辦人：${esc(p.agent||'')}<br><b class="out-holder">在 ${esc(r.name)}（${esc(r.store)}）身上</b><br>電話：${esc(r.phone)}<br>借出：${new Date(r.borrowedAt).toLocaleString('zh-TW')}（已 ${dur}）</p>
      <button class="ghost" onclick="location.href='tel:${esc(r.phone)}'">📞 打給借用人</button>
      <button class="ghost" onclick="window.open('${map}','_blank')">🗺️ 物件地圖</button>
      <button id="cfbtn_${esc(r.id)}" onclick="confirmOutReturn('${esc(r.id)}')" style="display:block;width:100%;margin-top:10px;background:#00838f;font-size:19px;font-weight:900">✅ 確認${item}已收回</button></div>`}).join('')
      :'<div class="card">目前沒有借出中的鑰匙或產調，全部在店內。</div>');
  }
  if(t==='pending'){
    const list=s.records.filter(r=>r.status==='待確認歸還');
    el.innerHTML=list.length?list.map(r=>{const p=s.properties.find(x=>x.code===r.code)||{};
      const item=r.itemType==='doc'?'產調':'鑰匙';
      return `<div class="card"><h3>${esc(r.code)} ${item} 待確認歸還</h3>
      <p>${esc(p.address||'')}<br>承辦人：${esc(p.agent||'')}<br>借用人：${esc(r.name)}（${esc(r.store)}）${esc(r.phone)}<br>借出：${new Date(r.borrowedAt).toLocaleString('zh-TW')}</p>
      <input id="cf_${r.id}" type="hidden" value="${esc(localStorage.getItem('confirmer')||'店內人員')}">
      <button onclick="confirmReturn('${r.id}')" style="width:100%;font-size:22px">✅ 確認收到${item}</button>
      <button class="danger" onclick="rejectReturn('${r.id}')">還沒收到，退回借出中</button></div>`}).join('')
      :'<div class="card">目前沒有待確認歸還的鑰匙或產調。</div>';
  }
  if(t==='ranking'){
    const codes=new Set(s.properties.map(p=>p.code));
    const wk=s.records.filter(r=>codes.has(r.code)&&Date.now()-new Date(r.borrowedAt)<7*86400e3);
    const rank=(key,label)=>{const m={};wk.forEach(r=>{const k=key(r);if(k)m[k]=(m[k]||0)+1});
      const list=Object.entries(m).sort((x,y)=>y[1]-x[1]).slice(0,10);
      return '<div class="card"><h3>'+label+'</h3>'+(list.length?list.map(([k,v],i)=>'<p style="font-size:20px"><b>'+(i+1)+'. '+esc(k)+'</b> — '+v+' 次</p>').join(''):'<p>本週尚無紀錄。</p>')+'</div>'};
    el.innerHTML='<div class="card"><h3>🏆 本週排行榜（近 7 天借出 '+wk.length+' 次）</h3></div>'
      +rank(r=>{const p=s.properties.find(x=>x.code===r.code);return p?p.address:r.code},'🔥 最熱門物件')
      +rank(r=>r.store,'🏪 最常借同業店家')
      +rank(r=>r.name,'👤 最常借的人')
      +rank(r=>{const p=s.properties.find(x=>x.code===r.code);return p?p.agent:''},'💼 承辦物件被借最多')
      +(()=>{const sold=s.properties.filter(p=>p.status==='已成交');
        const withV=sold.map(p=>({p,v:p.soldViewings!==undefined?p.soldViewings:s.records.filter(r=>r.code===p.code&&r.itemType==='key').length}));
        const avg=withV.length?(withV.reduce((t,x)=>t+x.v,0)/withV.length).toFixed(1):'-';
        return '<div class="card"><h3>🎉 帶看轉成交追蹤</h3><p style="font-size:20px">已成交 '+sold.length+' 件，平均帶看 <b>'+avg+' 組</b>成交</p>'
        +(withV.length?withV.map(x=>'<p>'+esc(x.p.address)+'（承辦 '+esc(x.p.agent)+'）：帶看 '+x.v+' 組成交'+(x.p.soldAt?'，'+new Date(x.p.soldAt).toLocaleDateString('zh-TW'):'')+'</p>').join(''):'<p>尚無成交物件，物件改成「已成交」後自動統計。</p>')+'</div>'})();
  }
  if(t==='reviews'){
    const list=s.reviews||[];
    el.innerHTML=list.length?list.map(r=>{const cp=s.properties.find(x=>x.code===r.code)||{};const curStatus=(r.proposed&&r.proposed.status)||cp.status||'委託中';const curEnd=(r.proposed&&r.proposed.commissionEnd)||cp.commissionEnd||'';return `<div class="card"><h3>${esc(r.code)} ${esc(r.type)}</h3>
      <p>${esc(r.address)}<br>承辦人：${esc(r.agent)}<br>回報：${esc(r.text)}<br>
      <label>委託期限（可修正）</label><input id="rve_${r.id}" type="date" value="${esc(curEnd)}">
      <label>委託價格（可修正）</label><input id="rvp_${r.id}" value="${esc(r.proposed&&r.proposed.price||'')}" placeholder="打數字即可，例：980">
      <label>狀態（可修正）</label><select id="rvs_${r.id}">${['委託中','已延期','已過期','屋主不賣','委託結束','已成交'].map(x=>`<option${curStatus===x?' selected':''}>${x}</option>`).join('')}</select>
      <small>${new Date(r.createdAt).toLocaleString('zh-TW')}</small></p>
      <label>審核人姓名</label><input id="rv_${r.id}" placeholder="填審核人姓名">
      <button onclick="reviewAction('${r.id}','approve')">核准並更新</button>
      <button class="danger" onclick="reviewAction('${r.id}','reject')">退回</button></div>`}).join('')
      :'<div class="card">目前沒有待審核的承辦回報。</div>';
  }
  if(t==='records'){
    const _m=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'}).slice(0,7);
    el.innerHTML=`<section class="records-dashboard"><div class="records-dash-head"><div><p>弘天團隊</p><h3>借還統計</h3></div><span>鑰匙・產調</span></div>
    <label class="records-month-label">統計月份</label><div class="records-month-row"><input id="repMonth" type="month" value="${_m}" onchange="renderRecordsDashboard()"><button onclick="monthlyReport()">生成表單</button></div>
    <div id="recordsDashboard"></div><div id="repBox"></div></section>
    <details class="card records-detail-card"><summary><span>🧾 借還明細（${s.records.length} 筆）</span><span class="records-arrow">▼</span></summary>
    <div class="records-tools"><input id="rq" type="search" placeholder="搜尋物件／借用人／電話／確認人" oninput="filterRecords()"><button onclick="exportCsv()">匯出 CSV</button></div>
    <div id="recordsBody" class="record-list">${s.records.slice(0,100).map(recordRowHtml).join('')}</div><div id="recordsBatchFoot"><p class="records-count">共 ${s.records.length} 筆，已顯示 ${Math.min(100,s.records.length)} 筆</p>${s.records.length>100?'<button class="ghost batch-more" onclick="recordsMore()">顯示更多（再 100 筆）</button>':''}</div></details>`;window._recordsShown=100;window._recordsQuery='';renderRecordsDashboard();
  }
  if(t==='manage'){
    el.innerHTML=`<div class="card"><h3>🔍 搜尋物件修正</h3><select id="fixAgent" onchange="fixSearchList()"><option value="">全部業務</option>${agentOptions('')}</select><input id="fixSearch" placeholder="打編號或地址搜尋（可先選業務）" oninput="fixSearchList()"><div id="fixSearchBox"></div></div><div class="card"><h3>新增/編輯物件</h3>
    <label>物件編號</label><input id="m_code">${addrFields('m')}
    <label>承辦人（下拉選單，自動連結 LINE）</label>${agentSelect('m_agent','',"agentPick('m')")}
    <input id="m_agentCustom" placeholder="手動輸入承辦人姓名" style="display:none">
    <label>承辦人 LINE 推播 ID（自動連結，可不填）</label><input id="m_agentLineId">
    <label>委託起日</label><input id="m_start" type="date"><label>委託期限</label><input id="m_end" type="date">
    <label>狀態</label><select id="m_status"><option>委託中</option><option>已延期</option><option>已過期</option><option>屋主不賣</option><option>委託結束</option><option>已成交</option></select>
    <label>土地資料（農地／建地填）縣市</label><select id="m_landCounty"><option value="">不填</option>${['基隆市','臺北市','新北市','桃園市','新竹市','新竹縣','苗栗縣','臺中市','彰化縣','南投縣','雲林縣','嘉義市','嘉義縣','臺南市','高雄市','屏東縣','宜蘭縣','花蓮縣','臺東縣','澎湖縣','金門縣','連江縣'].map(x=>'<option'+''+'>'+x+'</option>').join('')}</select>
<label>鄉鎮市區</label><input id="m_landTown" value="" placeholder="例：吉安鄉">
<label>地段</label><input id="m_landSection" value="" placeholder="例：吉安段">
<label>地號</label><input id="m_landNo" value="" placeholder="例：123-4">
<label>建坪</label><input id="m_buildPing" value="" placeholder="例：35.5"><label>地坪</label><input id="m_landPing" value="" placeholder="例：28"><label>格局（例：3房2廳2衛）</label><input id="m_layout" value=""><label>⚠️ 特別注意（兇殺/非自然死亡/漏水/違建/糾紛等）</label><input id="m_warning" value="" placeholder="沒有就留空"><label>特色（例：近車站、邊間採光好）</label><input id="m_feature" value=""><label>委託價格（打數字即可，例：980）</label><input id="m_price"><label>屋主姓名（只有管理員與承辦本人查得到）</label><input id="m_ownerName" value=""><label>屋主電話</label><input id="m_ownerPhone" value="" placeholder="例：0912345678">
    <label>鑰匙狀態</label><select id="m_keyState"><option>在店內</option><option>未在店內</option></select>
    <label>產調狀態</label><select id="m_docState"><option>已列印</option><option>未列印</option></select>
    <button onclick="saveProperty()">儲存物件</button></div>
    <div class="card"><h3>🔑 有鑰匙但沒有物件（${(s.orphanKeys||[]).length} 筆）</h3><p>一行一個地址，之後新增／匯入同地址物件會自動配鑰匙（有產調就在地址後加「有產調」）。批次修正貼「地址 有鑰匙」也會進這裡。</p><textarea id="orphanBox" rows="4" style="width:100%" placeholder="例：花蓮市林森路100號 有鑰匙"></textarea><button onclick="addOrphanKeys()">存入欄位</button><div id="orphanResult"></div>${(s.orphanKeys||[]).map(o=>'<p>🔑 '+esc(o.address)+(o.hasDoc?'（含產調）':'')+' <button class="danger" onclick="delOrphanKey(\''+o.id+'\')">刪除</button></p>').join('')}</div>
    <div class="card"><h3>⚡ 批次修正（貼上就好，馬上生效）</h3><p>一行一筆，格式照你平常傳的就可以：<br>AG1977650 成交<br>AA1094335 解約<br>北昌三街那種地址先傳給簡87；這裡用編號最準<br>https://buy.yungching.com.tw/house/7309960<br>BA0212906<br>網址和編號同一行也可以。成交／解約／過期／委託結束／屋主不賣都行。</p><textarea id="batchFixBox" rows="6" style="width:100%" placeholder="貼上清單，一行一筆"></textarea><button onclick="batchFix()">套用修正</button><button class="danger" onclick="removeClosed()">🗑️ 移除解約／成交／過期物件</button><button class="danger" onclick="removePresale()">🗑️ 移除預售總表</button><p style="font-weight:900">🔗 一鍵自動比對網址已移到「🗂️ 物件清單」最上面</p><div id="batchFixResult"></div></div>
    <div class="card"><h3>Excel/CSV 匯入</h3>
    <p>匯入欄位：物件編號,物件型態,類型,總售價,合併地址,委託起始,委託到期,主建物面積,土地持分,屋齡,房,衛,廳,委託客戶,客戶行動電話,主要承辦人,特別注意（兩店資料互通；同編號或同地址自動更新合併不重複建；空白欄位不會覆蓋原資料）</p>
    <input type="file" id="csvFile" accept=".csv,.xlsx,.xls"><button onclick="importCsv()">上傳檔案匯入（Excel 直接上傳）</button><div id="importPreview"></div><p>或在 Excel 全選複製，貼到下面直接匯入：</p><textarea id="pasteBox" rows="5" style="width:100%" placeholder="貼上 Excel 內容（含標題列）"></textarea><button onclick="importPaste()">貼上匯入</button>
    <button class="ghost" onclick="downloadTemplate()">下載範本</button>
    <button class="ghost" onclick="downloadBackup()">⬇️ 下載全部資料備份</button></div>
    ${(s.duplicates||[]).length?'<div class="card"><h3>⚠️ 重複物件（同地址）</h3>'+s.duplicates.map(d=>'<p>'+esc(d.address)+'：'+d.codes.map(esc).join('、')+' <button data-keep="'+esc(d.codes[0])+'" data-drop="'+esc(d.codes[1])+'" onclick="mergeDup(this.dataset.keep,this.dataset.drop)">合併保留 '+esc(d.codes[0])+'</button></p>').join('')+'</div>':''}
    <div class="card"><h3>📦 批次上傳謄本／照片／地籍圖／成果圖</h3><p>檔名用物件編號命名：AA1234567_謄本.jpg、AA1234567_地籍圖.jpg、AA1234567_成果圖.jpg、AA1234567_照片1.jpg，一次全選上傳，自動分到各物件。</p><input type="file" id="bulkFiles" multiple accept="image/jpeg,image/png"><button onclick="bulkUpload()" style="width:100%;font-size:20px">⚡ 批次上傳</button><div id="bulkBox"></div></div>
    <div class="card"><h3>👥 批次轉承辦（離職員工）</h3><p>沒有接手人就選「秘書代管」，物件照樣查得到，到期通知改給秘書主管。</p><label>原承辦</label><select id="trFrom">${["何怡珍","唐語茜","陳子茜","林紫羚","瞿君容","鄭志偉","許耕豪","何佳蓉","彭康治","彭穎蓁","沈慕凡","洪傑紳","唐嘉萍","邱廉芳","盧姿妙", "古家銘", "葉蕙菱", "戴淑萍", "王靜雪", "黎杭菊", "黃進財", "周靖富", "洪慈君", "邱慧玲", "林煥鈞", "羅毅展", "彭曉君", "温珞廷", "錢宜邦", "陳詩羽", "林瑋倢", "馮郁涵", "陳姸妤", "黃玥靜", "賴柏元", "陳姸邑", "楊居龍", "彭穎蓁", "鍾元迪", "余立夫", "林億盈", "高銘謙", "彭康政", "羅建櫻", "周麗娟", "李麗華", "李建明", "楊耀華", "許琳", "吳福隆", "林宣瑤", "郭逢英", "游貴宏", "張秀娟", "彭康治", "張美姝", "鍾嘉祐", "陳芊卉", "韓叢任", "彭勝銀", "賴偉鴻", "楊士寬", "游立銘", "林佳樺"].map(n=>'<option>'+esc(n)+'</option>').join('')}</select><label>接手人</label><select id="trTo"><option value="">秘書代管（無接手人）</option>${["何怡珍","唐語茜","陳子茜","林紫羚","瞿君容","鄭志偉","許耕豪","何佳蓉","彭康治","彭穎蓁","沈慕凡","洪傑紳","唐嘉萍","邱廉芳","盧姿妙", "古家銘", "葉蕙菱", "戴淑萍", "王靜雪", "黎杭菊", "黃進財", "周靖富", "洪慈君", "邱慧玲", "林煥鈞", "羅毅展", "彭曉君", "温珞廷", "錢宜邦", "陳詩羽", "林瑋倢", "馮郁涵", "陳姸妤", "黃玥靜", "賴柏元", "陳姸邑", "楊居龍", "彭穎蓁", "鍾元迪", "余立夫", "林億盈", "高銘謙", "彭康政", "羅建櫻", "周麗娟", "李麗華", "李建明", "楊耀華", "許琳", "吳福隆", "林宣瑤", "郭逢英", "游貴宏", "張秀娟", "彭康治", "張美姝", "鍾嘉祐", "陳芊卉", "韓叢任", "彭勝銀", "賴偉鴻", "楊士寬", "游立銘", "林佳樺"].map(n=>'<option>'+esc(n)+'</option>').join('')}</select><button onclick="transferAgent()">批次轉移</button> <button class="danger" onclick="deleteAgent()">移除該業務全部資料</button></div>
    
    ${(s.trash||[]).length?'<div class="card"><h3>🗑️ 回收桶（30 天可還原）</h3>'+s.trash.map(t=>'<p>'+esc(t.code)+' '+esc(t.address)+' <button onclick="restoreTrash(\''+t.code+'\')">還原</button></p>').join('')+'</div>':''}
`;
  }
  if(t==='settings'){
    el.innerHTML=`<div class="tabs no-print" style="margin-bottom:12px">
<button data-sub="contacts" onclick="goSub('contacts')">👥 綁定名單</button>
<button data-sub="push" onclick="goSub('push')">⚙️ 推播與金鑰</button>
<button data-sub="birthday" onclick="goSub('birthday')">🎂 生日管理</button><button data-sub="audit" onclick="goSub('audit')">📜 處理紀錄</button></div>
<div class="subpage" data-sub="push" style="display:none"><div class="card"><h3>LINE 通知設定</h3>
    <p>目前狀態：${s.settings.lineConnected?'已填入 Token':'尚未連結'}（目前身分：${roleLabel(role)}）</p>
    ${isSuper()?'<label>Channel access token</label><input id="lineToken" type="password" placeholder="填入後儲存（不會顯示）"><label>Channel secret（驗證 webhook 用）</label><input id="lineSecret" type="password" placeholder="填入後儲存（不會顯示）">':''}
    <p>Webhook URL（貼到 LINE Developers 的 Messaging API 設定並開啟 Use webhook）：<br><b>${location.origin}/line/webhook</b></p>
    <p>秘書與承辦人加官方帳號好友後，傳一句「綁定」，ID 就會出現在下面，不用自己找。</p>
    <h3>🌅 群組晨間推播（預設開）</h3>
    <p>傳到最近有訊息的 LINE 群組。注意：群組推播依群組人數計則（200則免費額度），都開每天約2-3張圖×群組人數（生日圖只有壽星當天才發）。</p>
    <label style="display:block;font-size:19px;font-weight:800"><input type="checkbox" id="morningDutyPush" ${s.settings.morningDutyPush!==false?'checked':''} style="width:auto"> 08:20 今日值班提醒圖</label>
    <label style="display:block;font-size:19px;font-weight:800"><input type="checkbox" id="intakeMorningPush" ${s.settings.intakeMorningPush!==false?'checked':''} style="width:auto"> 08:35 進案晨報圖（PK＋未達標人數）</label>
    <label style="display:block;font-size:19px;font-weight:800"><input type="checkbox" id="birthdayPush" ${s.settings.birthdayPush!==false?'checked':''} style="width:auto"> 08:25 生日慶祝圖（有壽星才發）</label>
    <button onclick="saveSettings(this)" style="width:100%;font-size:20px">儲存推播開關</button>
    </div></div><div class="subpage" data-sub="contacts"><div class="card"><h3>綁定名單</h3><label>找名單（搜尋姓名或 ID）</label><input id="contactSearch" placeholder="打姓名找人" oninput="renderLineContacts()">
    <label>身分選單</label><select id="contactRoleFilter" onchange="renderLineContacts()"><option>全部</option><option>秘書</option><option>主管</option><option>業務</option><option>非公司人員</option></select>
    <button class="auto-match-btn" type="button" onclick="autoMatch()">⚡ 一鍵自動核對（名字對上承辦自動設業務＋店別）</button><div id="lineContacts">載入已綁定 ID…</div></div></div><div class="subpage" data-sub="push2" style="display:none"><div class="card"><p style="font-size:20px;font-weight:800">本月 LINE 已發送：${s.settings.lineCount||0} / 200 則${(s.settings.lineCount||0)>=160?' <b style="color:#c00">快到免費額度上限</b>':''}</p>
    ${s.settings.lineLastError?`<p style="font-size:18px;font-weight:800;color:#c00">最近推播失敗：${esc(s.settings.lineLastError)}（失敗不計入上面則數）</p>`:''}
    <p style="font-size:20px;font-weight:800">目前秘書：${s.settings.secretaryId?esc(((s.contacts||[]).find(c=>c.id===s.settings.secretaryId)||{}).name||'已綁定（未標姓名）'):'未設定'}</p>
    <label>秘書推播對象 ID（userId 或 groupId）</label><input id="secretaryId" value="${esc(s.settings.secretaryId||'')}">
    ${s.settings.secretaryId?'<button class="danger" onclick="unbindSecretary()">解綁秘書</button>':'<p>目前未綁定秘書。</p>'}
    ${isSuper()?`<label>OpenAI 金鑰（賀成交圖優先用，較便宜，填入後儲存不會顯示）</label><input id="openaiKey" type="password" placeholder="貼上 OpenAI API key（sk-...）">${s.settings.openaiSet?'<p style="font-weight:900;color:#0a7d33">✅ OpenAI 金鑰已儲存（不用重填）</p>':'<p style="font-weight:800;color:#c00">尚未儲存 OpenAI 金鑰</p>'}
    <label>Gemini AI 金鑰（LINE 智能回覆／成交圖備援，填入後儲存不會顯示）</label><input id="geminiKey" type="password" placeholder="貼上 Gemini API key">${s.settings.geminiSet?'<p style="font-weight:900;color:#0a7d33">✅ Gemini 金鑰已儲存（不用重填）</p>':''}`:''}
    <h3>🔐 安全設定（目前身分：${roleLabel(role)}）</h3>
    ${!superAdminSet&&!isSuper()?'<div style="background:#fff3e0;border:2px solid #f0b429;border-radius:12px;padding:14px;margin:10px 0"><p style="font-weight:900;font-size:19px;margin:0 0 8px">👑 尚未建立完整管理員</p><p style="font-weight:800;margin:0 0 8px">請設定一組新的完整管理員 PIN（至少 6 碼、不可與目前 PIN 相同）。建立後登出，用新 PIN 登入就是完整管理員（含賀成交圖）；目前這組 PIN 之後是管理員，看不到賀成交圖。</p><label>完整管理員 PIN</label><input id="newSuperPinOnce" type="password"><button onclick="createSuperPin()" style="width:100%;font-size:20px">👑 建立完整管理員 PIN</button></div>':''}
    <label>目前${isSuper()?'完整管理員':'管理員'} PIN</label><input id="curPin" type="password">
    ${isSuper()?'<label>新完整管理員 PIN（至少 6 碼，可不填）</label><input id="newSuperPin" type="password">':''}
    <label>新管理員 PIN（至少 6 碼，可不填）</label><input id="newAdminPin" type="password">
    <label>新店內人員 PIN（至少 6 碼，可不填）</label><input id="newStaffPin" type="password">
    <button onclick="changePin()">重設 PIN（重設後全部重新登入）</button>
    <h3>👥 個人帳號管理</h3>
    <div id="userList">載入帳號中…</div>
    <label>姓名</label><input id="u_name"><label>PIN（管理員至少 6 碼）</label><input id="u_pin" type="password">
    <label>身分</label><select id="u_role">${isSuper()?'<option value="superadmin">完整管理員</option>':''}<option value="admin">管理員</option><option value="staff">店內人員</option></select>
    <button onclick="saveUser()">儲存個人帳號</button>
    ${isSuper()?'<button class="ghost" onclick="downloadBackup()">⬇️ 下載完整備份</button>':''}
    <label>逾時提醒（小時）</label><input id="overdueHours" type="number" value="${s.settings.overdueHours||10}">
    <button onclick="saveSettings(this)" style="width:100%;font-size:21px;padding:18px">💾 儲存設定</button><p id="saveSettingsMsg" style="font-weight:900;font-size:19px"></p>
    <button class="ghost" onclick="lineTest()">傳送測試通知</button> ${isSuper()?'<button class="danger" onclick="clearLine()">刪除 LINE 設定</button>':''}
    <p>借出、確認歸還、逾時、委託到期只通知該物件承辦人，不通知秘書（主管借出不通知；承辦未綁 LINE 時改通知主管；申請歸還不通知，由店內人員在後台確認）。</p></div>
    </div></div><div class="subpage" data-sub="birthday" style="display:none"><div class="card birthday-card"><div class="birthday-head"><h3>🎂 生日管理</h3><span id="birthdayCount">${(s.birthdayPeople||[]).filter(p=>p.birthday).length} / ${(s.birthdayPeople||[]).length} 人已填</span></div>
    <p class="birthday-hint">只存月／日。每天 08:25 有壽星自動發慶祝圖到群組。</p>
    <details class="birthday-import"><summary><span>⚡ 批次匯入生日</span><span class="birthday-chevron">⌄</span></summary><div class="birthday-import-body">
    <label for="birthdayPaste">一行一人：姓名 生日</label>
    <textarea id="birthdayPaste" rows="5" placeholder="王小明 3/5&#10;李小華 12月25日&#10;陳小美 1990-07-08"></textarea>
    <button class="birthday-import-btn" type="button" onclick="birthdayImport()">⚡ 批次匯入</button>
    <div id="birthdayImportBox"></div></div></details>
    <label class="birthday-search-label" for="birthdaySearch">找人</label><input class="birthday-search" id="birthdaySearch" placeholder="搜尋姓名" oninput="birthdayFilter()">
    <div id="birthdayList">${(s.birthdayPeople||[]).map(p=>`<div class="birthday-row" data-name="${esc(p.name)}" data-filled="${p.birthday?'1':'0'}"><span class="birthday-person"><strong>${esc(p.name)}</strong><small>${esc(p.store||'未設店別')}${p.store?'店':''} · <span class="birthday-status">${p.birthday?'已填':'未填'}</span></small></span><input class="birthday-input" value="${p.birthday?Number(p.birthday.slice(0,2))+'/'+Number(p.birthday.slice(3)):''}" placeholder="月/日" inputmode="numeric" aria-label="${esc(p.name)}生日" onkeydown="if(event.key==='Enter')this.nextElementSibling.click()"><button class="ghost birthday-save" type="button" data-name="${esc(p.name)}" onclick="birthdaySave(this)">儲存</button></div>`).join('')||'<p class="birthday-empty">尚無人員名單。</p>'}</div>
    <p class="birthday-note">清空生日欄位按儲存＝刪除該人生日。</p></div></div><div class="subpage" data-sub="audit" style="display:none"><div class="card audit-card"><div class="audit-head"><h3>🤖 AI 回覆審核</h3><span>${(s.audit||[]).filter(x=>x.by==='AI').length} 筆</span></div><p class="audit-hint">先看時間、類型與問題，點一筆展開完整回覆。</p>${auditListHtml((s.audit||[]).filter(x=>x.by==='AI'),'ai','尚無 AI 回覆紀錄。')}</div><div class="card audit-card"><div class="audit-head"><h3>📜 處理紀錄</h3><span>${(s.audit||[]).length} 筆</span></div><p class="audit-hint">先看時間、類型與內容摘要，點一筆展開完整紀錄。</p>${auditListHtml(s.audit||[],'record','尚無紀錄。')}</div></div>`;
    loadLineContacts();loadUsers();goSub(window._sub||'contacts',true);
  }
}

function auditTime(at,full){const d=new Date(at);if(isNaN(d))return String(at||'時間未記錄');return d.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',...(full?{year:'numeric',month:'numeric',day:'numeric'}:{month:'numeric',day:'numeric'}),hour:'2-digit',minute:'2-digit',hour12:false})}
function auditParts(x){const detail=String(x?.detail||'');if(x?.by==='AI'&&x?.action==='AI回覆'){const at=detail.indexOf(' → ');if(at>=0)return{question:detail.slice(0,at),reply:detail.slice(at+3)}}return{question:detail,reply:''}}
function auditItemHtml(x,kind){const parts=auditParts(x),type=x?.action||'紀錄',question=parts.question||'（無內容）',operator=x?.by||'系統',isError=/錯誤|失敗/.test(type);const detail=kind==='ai'
?`<div class="audit-detail"><section><h4>問題</h4><p>${esc(question)}</p></section><section><h4>${isError?'錯誤內容':'完整回覆'}</h4><p>${esc(parts.reply||(isError?question:'（未記錄回覆）'))}</p></section><p class="audit-meta">${esc(auditTime(x.at,true))} · ${esc(operator)} · ${esc(type)}</p></div>`
:`<div class="audit-detail"><section><h4>完整內容</h4><p>${esc(question)}</p></section><p class="audit-meta">${esc(auditTime(x.at,true))} · 處理人 ${esc(operator)} · ${esc(type)}</p></div>`;
return `<details class="audit-item${isError?' error':''}"><summary><span class="audit-time">${esc(auditTime(x.at))}</span><span class="audit-type">${esc(type)}</span><span class="audit-question">${esc(question)}</span><span class="audit-chevron" aria-hidden="true">⌄</span></summary>${detail}</details>`}
function auditListHtml(list,kind,empty){return list.length?`<div class="audit-list">${list.map(x=>auditItemHtml(x,kind)).join('')}</div>`:`<p class="audit-empty">${empty}</p>`}
function cabinetCard(p){
  const exp=p.commissionEnd&&new Date(p.commissionEnd)-Date.now()<7*86400e3&&new Date(p.commissionEnd)>Date.now();
  const _od=r=>r&&r.status==='借出中'&&Date.now()-new Date(r.borrowedAt)>10*3600e3;const st=(_od(p.keyRecord)||_od(p.docRecord))?'overdue':p.keyRecord&&p.keyRecord.status==='待確認歸還'||p.docRecord&&p.docRecord.status==='待確認歸還'?'pending':(p.keyRecord||p.docRecord)?'out':'in';
  return `<div class="card prop-card" data-state="${st}" data-exp="${exp?'1':'0'}" data-agent="${esc(p.agent)}" data-store="${esc(p.store||'吉安和平')}" data-text="${esc(p.code+p.address+p.agent)}">
  <h3>${esc(p.code)} <span class="badge">${esc(p.status)}</span>${exp?'<span class="badge over">委託將到期</span>':''}${(p.weekCount||0)>=3?'<span class="badge over">🔥 本週熱門</span>':(p.weekCount||0)>=1?'<span class="badge out">本週有人帶看</span>':'<span class="badge">本週冷清</span>'}${p.keyReturned?'<span class="badge ok">鑰匙已交還</span>':''}</h3>
  <p>${esc(p.address)}<br>🏪 ${esc(p.store||'吉安和平')}店　承辦人：${esc(p.agent)}${isAdmin()?'<br>委託期限：'+esc(p.commissionEnd||'-')+(p.commissionEnd?(()=>{const dl=Math.ceil((new Date(p.commissionEnd+'T23:59:59+08:00')-Date.now())/86400e3);return dl<0?' <b style="color:#c00">已過期</b>':dl<=7?' <b style="color:#c00">剩 '+dl+' 天到期</b>':' 剩 '+dl+' 天'})():''):''}${p.price?'<br>委託價格：'+esc(p.price):''}</p>
  <p>鑰匙已借出 ${p.borrowCount||0} 次（近30天 ${p.borrowCount30||0} 次）${p.lastBorrowedAt?'，最近 '+new Date(p.lastBorrowedAt).toLocaleDateString('zh-TW'):''}<br>鑰匙 ${p.keyRecord?recBadge(p.keyRecord):'<span class="badge '+((p.keyState||'在店內')==='在店內'?'ok':'over')+'">'+((p.keyState||'在店內')==='在店內'?'在店內，可以借出':'未在店內，洽承辦')+'</span>'}</p>
  <p>產調${p.docDate?'（'+esc(p.docDate)+' 列印）':''} ${p.docRecord?recBadge(p.docRecord):'<span class="badge '+((p.docState||'已列印')==='已列印'?'ok':'over')+'">'+((p.docState||'已列印')==='已列印'?'已列印，在店內':'未列印，不能外借')+'</span>'}</p>
  ${p.keyRecord&&(p.keyRecord.status==='待確認歸還'||p.keyRecord.status==='借出中')?`<input id="cf_${p.keyRecord.id}" type="hidden" value="${esc(localStorage.getItem('confirmer')||'店內人員')}"><button onclick="confirmReturn('${p.keyRecord.id}')">確認收到鑰匙</button>`:''}
  ${p.docRecord&&(p.docRecord.status==='待確認歸還'||p.docRecord.status==='借出中')?`<input id="cf_${p.docRecord.id}" type="hidden" value="${esc(localStorage.getItem('confirmer')||'店內人員')}"><button onclick="confirmReturn('${p.docRecord.id}')">確認收到產調</button>`:''}
  <div class="btnrow">
  <button class="ghost" onclick="location.href='/borrow/${encodeURIComponent(p.code)}'">借鑰匙頁</button>
  ${isAdmin()?`<button class="ghost" onclick="uploadDoc('${esc(p.code)}','謄本',this)">📄 謄本${p.docs&&p.docs['謄本']?'✓':''}</button>
  <button class="ghost" onclick="uploadDoc('${esc(p.code)}','地籍圖',this)">🗺️ 地籍圖${p.docs&&p.docs['地籍圖']?'✓':''}</button>
  <button class="ghost" onclick="uploadDoc('${esc(p.code)}','建物成果圖',this)">🏠 成果圖${p.docs&&p.docs['建物成果圖']?'✓':''}</button>
  <button class="ghost" onclick="uploadDoc('${esc(p.code)}','國有承租租約',this)">📜 租約${p.docs&&p.docs['國有承租租約']?'✓':''}</button>`:''}${p.warning?' <span class="badge" style="background:#c0392b;color:#fff">⚠️ '+esc(p.warning)+'</span>':''}
  ${role==='staff'?`<button class="ghost" onclick="copyOwnerReport('${esc(p.code)}')">📋 複製屋主回報</button><button class="ghost" onclick="ownerMonthImage('${esc(p.code)}')">🖼️ 屋主週報圖</button>`:''}
  <button class="ghost" onclick="toggleMore('${esc(p.code)}')">更多</button>
  </div>
  <div id="more_${esc(p.code)}" style="display:none">
  <div class="btnrow">
  ${isAdmin()?`<button class="ghost" onclick="toggleEdit('${esc(p.code)}')">編輯</button>`:''}
  </div>
  <div class="btnrow">
  ${isAdmin()?`<button class="ghost" onclick="copyProperty('${esc(p.code)}')">複製物件</button>`:''}
  </div>
  ${['已成交','委託結束'].includes(p.status)&&!p.keyReturned?`<button onclick="keyReturned('${esc(p.code)}')">🏠 鑰匙已交還屋主</button>`:''}
  ${isAdmin()?`<div style="text-align:center"><button class="danger small" onclick="deleteProperty('${esc(p.code)}')">刪除物件</button></div>`:''}
  </div>
  <div id="qrbox_${esc(p.code)}"></div><div id="editbox_${esc(p.code)}"></div></div>`;
}
function storeOf(p){const c=(window._contacts||[]).find(x=>x.name&&p.agent&&x.name.trim()===p.agent.trim());return (c&&c.store)||p.store||'吉安和平'}
async function copyOwnerReport(code){
const s=window._state;const p=s.properties.find(x=>x.code===code);if(!p)return;
const recs=s.records.filter(r=>r.code===code&&r.itemType==='key');
const week=recs.filter(r=>Date.now()-new Date(r.borrowedAt)<7*86400e3);
const month=recs.filter(r=>Date.now()-new Date(r.borrowedAt)<30*86400e3);
const last=recs[0];const fb=recs.filter(r=>r.feedback).slice(0,3);
const heat=week.length>=3?'🔥 本週熱門':week.length>=1?'本週有人帶看':'本週尚無帶看';
const text='您好，跟您回報「'+p.address+'」帶看狀況：\n'
+'・本週帶看：'+week.length+' 組（'+heat+'）\n'
+'・近 30 天帶看：'+month.length+' 組\n'
+'・累計帶看：'+recs.length+' 組\n'
+(last?'・最近一次帶看：'+new Date(last.borrowedAt).toLocaleDateString('zh-TW')+'\n':'・目前尚無帶看紀錄\n')
+(fb.length?'・同業回饋：'+fb.map(r=>r.feedback).join('、')+'\n':'')
+(()=>{const c={};recs.filter(r=>r.feedback).forEach(r=>c[r.feedback]=(c[r.feedback]||0)+1);const t=Object.entries(c).sort((x,y)=>y[1]-x[1])[0];return t?'・⚠️ 最多人反應：'+t[0]+'（'+t[1]+' 組）\n':''})()
+(week.length===0?'・建議：近期帶看較少，可考慮調整價格或加強曝光，我再跟您討論。\n':'・目前持續有買方來看，我會繼續追蹤回饋。\n')
+'有進一步消息我會第一時間通知您，謝謝！\n— 永慶不動產花蓮'+storeOf(p)+'加盟店 弘天團隊 '+(p.agent||'');
try{await navigator.clipboard.writeText(text);alert('屋主回報已複製，貼到 LINE 就能傳給屋主。')}
catch(e){prompt('複製這段回報文字：',text)}}
function ownerMonthImage(code){
const s=window._state;const p=s.properties.find(x=>x.code===code);if(!p)return;
const recs=s.records.filter(r=>r.code===code&&r.itemType==='key');
const month=recs.filter(r=>Date.now()-new Date(r.borrowedAt)<30*86400e3);
const week=recs.filter(r=>Date.now()-new Date(r.borrowedAt)<7*86400e3);
const fb=recs.filter(r=>r.feedback).slice(0,5);
const img=new Image();
img.onload=()=>{
const c=document.createElement('canvas');c.width=1080;c.height=1600;const x=c.getContext('2d');
x.drawImage(img,0,0,1080,1600);
x.textAlign='center';
x.fillStyle='rgba(255,255,255,.92)';x.beginPath();x.roundRect(215,150,650,140,36);x.fill();
x.strokeStyle='#c47b12';x.lineWidth=5;x.stroke();
x.fillStyle='#5d3a00';x.font='900 96px "Noto Serif TC","Songti TC",serif';
x.fillText('屋 主 週 報',540,252);
x.fillStyle='#c47b12';x.fillRect(380,288,320,6);
x.fillStyle='#3d2b12';x.font='900 60px sans-serif';
x.fillText(p.address.length>16?p.address.slice(0,16):p.address,540,375);
x.fillStyle='#8a6d3b';x.font='800 44px sans-serif';
x.fillText(new Date().toLocaleDateString('zh-TW')+'　帶看彙報',540,442);
const rows=[['本週帶看',week.length+' 組'],['近 30 天帶看',month.length+' 組'],['累計帶看',recs.length+' 組'],['委託價格',p.price||'洽承辦']];
let y=535;
rows.forEach(([k,v])=>{
x.fillStyle='rgba(255,255,255,.85)';x.beginPath();x.roundRect(120,y-54,840,90,24);x.fill();
x.strokeStyle='rgba(196,123,18,.5)';x.lineWidth=3;x.stroke();
x.textAlign='left';x.fillStyle='#7a5a22';x.font='900 48px sans-serif';x.fillText(k,175,y+8);
x.textAlign='right';x.fillStyle='#2e1f08';x.font='900 60px sans-serif';x.fillText(v,905,y+10);
y+=112});
x.textAlign='center';x.fillStyle='#8a5a12';x.font='900 56px "Noto Serif TC",serif';
x.fillText('同 業 回 饋 明 細',540,y+42);y+=105;
const _fc={};recs.filter(r=>r.feedback).forEach(r=>_fc[r.feedback]=(_fc[r.feedback]||0)+1);
const _top=Object.entries(_fc).sort((x,y)=>y[1]-x[1])[0];
if(_top){x.fillStyle='#c62828';x.font='900 54px sans-serif';
x.fillText('⚠️ 最多人反應：'+_top[0]+'（'+_top[1]+' 組）',540,y+30);y+=100}
if(fb.length){
fb.forEach(r=>{
x.fillStyle='rgba(255,255,255,.88)';x.beginPath();x.roundRect(120,y-54,840,90,24);x.fill();
x.strokeStyle='rgba(196,123,18,.5)';x.lineWidth=3;x.stroke();
x.textAlign='left';x.fillStyle='#8a6d3b';x.font='800 42px sans-serif';
x.fillText(new Date(r.borrowedAt).toLocaleDateString('zh-TW'),165,y+8);
x.textAlign='right';x.fillStyle='#2e1f08';x.font='900 52px sans-serif';
x.fillText(r.feedback,905,y+10);
y+=112});
}else{
x.fillStyle='#3d2b12';x.font='900 50px sans-serif';
x.fillText('本週持續追蹤買方回饋中',540,y+20);y+=110}
x.fillStyle='#ffffff';x.beginPath();x.roundRect(120,1410,840,130,26);x.fill();
x.strokeStyle='#c47b12';x.lineWidth=4;x.stroke();
x.textAlign='center';x.fillStyle='#8a5a12';x.font='900 48px sans-serif';
x.fillText('永慶不動產花蓮'+storeOf(p)+'加盟店',540,1472);
x.fillStyle='#3d2b12';x.font='900 48px sans-serif';
x.fillText('弘天團隊　'+(p.agent||''),540,1532);
const url=c.toDataURL('image/png');
const box=document.getElementById('qrbox_'+code);
if(box){box.innerHTML='<div class="card" style="text-align:center"><p style="font-weight:900;font-size:20px">屋主週報圖好了，長按儲存，或傳到承辦 LINE</p><img src="'+url+'" style="width:100%;max-width:420px;border-radius:16px"><br><button onclick="sendWeekly(this)" data-code="'+code+'" style="width:100%;font-size:20px">📩 傳到承辦 LINE</button></div>';window._weeklyUrl=url;
box.scrollIntoView({behavior:'smooth'})}};
img.src='/month-tpl.webp';}
async function sendWeekly(btn){try{btn.disabled=true;btn.textContent='傳送中…';
await post('/api/weekly-image',{code:btn.dataset.code,image:window._weeklyUrl});
btn.textContent='✅ 已傳到承辦 LINE'}catch(e){btn.disabled=false;btn.textContent='📩 傳到承辦 LINE';alert(e.message)}}
let _filter='all';
function setFilter(f){_filter=f;filterCabinet()}
function goSub(sub,keep){window._sub=sub;document.querySelectorAll('.subpage').forEach(el=>el.style.display=(el.dataset.sub===sub||(sub==='push'&&el.dataset.sub==='push2'))?'block':'none');
document.querySelectorAll('button[data-sub]').forEach(b=>{b.style.background=b.dataset.sub===sub?'linear-gradient(135deg,#ff7a45,#e64a19)':'';b.style.color=b.dataset.sub===sub?'#fff':''});
if(!keep)window.scrollTo(0,0)}
function ensurePageBackButtons(){document.querySelectorAll('.page[data-page]').forEach(el=>{if(el.dataset.page==='home'||el.querySelector(':scope > .page-back'))return;const btn=document.createElement('button');btn.type='button';btn.className='page-back no-print';btn.textContent='🏠 首頁';btn.setAttribute('aria-label','返回首頁');btn.title='返回首頁';btn.onclick=()=>goPage('home');el.prepend(btn)})}
function goPage(pg,keep){if(pg==='deal'&&!isSuper())pg='home';if((pg==='nego'||pg==='peer')&&!sharedPin)pg='home';if((pg==='manage'||pg==='settings')&&!isAdmin())pg='home';window._page=pg;document.body.classList.toggle('sub-view',pg!=='home');ensurePageBackButtons();document.querySelectorAll('.page').forEach(el=>el.style.display=el.dataset.page===pg?'block':'none');
if(!keep)window.scrollTo(0,0);const _cs=document.getElementById('cabinetSearch');if(_cs)_cs.style.top='8px'}
function statGo(f){goPage('cabinet');setTimeout(()=>{setFilter(f);const q=document.getElementById('q');if(q)q.scrollIntoView({behavior:'smooth'})},50)}
function filterCabinet(){const qEl=document.getElementById('q');if(!qEl||!window._state)return;const rawQ=qEl.value.trim();const terms=rawQ.split(/\s+/).map(searchNorm).filter(Boolean);
  const af=document.getElementById('agentFilter');const agent=af?af.value:'';const sf=document.getElementById('storeFilter');const store=sf?sf.value:'';
  const score=p=>{const code=searchNorm(p.code),addr=searchNorm(p.address);let n=0;terms.forEach(t=>{if(code===t)n+=100;else if(code.includes(t))n+=60;if(addr.includes(t))n+=30;if(searchNorm(p.agent).includes(t))n+=20});const od=r=>r&&r.status==='借出中'&&Date.now()-new Date(r.borrowedAt)>10*3600e3;if(od(p.keyRecord)||od(p.docRecord))n+=8;else if(p.keyRecord||p.docRecord)n+=4;return n};
  const list=window._state.properties.filter(p=>['委託中','已延期'].includes(p.status)).filter(p=>{const _od=r=>r&&r.status==='借出中'&&Date.now()-new Date(r.borrowedAt)>10*3600e3;const st=(_od(p.keyRecord)||_od(p.docRecord))?'overdue':(p.keyRecord&&p.keyRecord.status==='待確認歸還')||(p.docRecord&&p.docRecord.status==='待確認歸還')?'pending':(p.keyRecord||p.docRecord)?'out':'in';
    const exp=p.commissionEnd&&new Date(p.commissionEnd+'T23:59:59+08:00')-Date.now()<14*86400e3&&new Date(p.commissionEnd+'T23:59:59+08:00')>Date.now();
    const okF=_filter==='all'||(_filter==='expiring'?exp:_filter==='out'?(st==='out'||st==='overdue'):st===_filter);
    const hay=cabinetSearchText(p);return okF&&terms.every(t=>hay.includes(t))&&(!agent||p.agent===agent)&&(!store||(p.store||'吉安和平')===store)}).sort((a,b)=>score(b)-score(a));
  window._cabinetList=list;window._cabinetShown=40;renderCabinetBatch();
  const base=window._state.properties.filter(p=>['委託中','已延期'].includes(p.status)).filter(p=>(!agent||p.agent===agent)&&(!store||(p.store||'吉安和平')===store));
  const stOf=p=>{const od=r=>r&&r.status==='借出中'&&Date.now()-new Date(r.borrowedAt)>10*3600e3;return (od(p.keyRecord)||od(p.docRecord))?'overdue':(p.keyRecord&&p.keyRecord.status==='待確認歸還')||(p.docRecord&&p.docRecord.status==='待確認歸還')?'pending':(p.keyRecord||p.docRecord)?'out':'in'};
  const expOf=p=>p.commissionEnd&&new Date(p.commissionEnd+'T23:59:59+08:00')-Date.now()<14*86400e3&&new Date(p.commissionEnd+'T23:59:59+08:00')>Date.now();
  document.querySelectorAll('.cabinet-filter[data-filter]').forEach(b=>{const on=b.dataset.filter===_filter;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false');const f=b.dataset.filter;const n=f==='all'?base.length:f==='in'?base.filter(p=>stOf(p)==='in').length:f==='out'?base.filter(p=>['out','overdue'].includes(stOf(p))).length:f==='pending'?base.filter(p=>stOf(p)==='pending').length:f==='expiring'?base.filter(expOf).length:0;const label=f==='all'?'全部':f==='in'?'在店內':f==='out'?'借出中':f==='pending'?'待確認':'委託將到期';b.textContent=label+' '+n})}
function filterRecords(){clearTimeout(_recordsTimer);_recordsTimer=setTimeout(()=>{window._recordsQuery=(document.getElementById('rq')||{}).value||'';window._recordsShown=100;renderRecordBatch()},120)}
function agentOptions(sel){const names=[...new Set([...(window._contacts||[]).filter(c=>c.name&&['業務','主管'].includes(c.role)).map(c=>c.name),...(window._state?window._state.properties.map(p=>p.agent).filter(Boolean):[])])];
return names.map(n=>{const c=(window._contacts||[]).find(x=>x.name===n);return `<option value="${esc(n)}"${n===sel?' selected':''}>${esc(n)}${c&&c.store?'（'+esc(c.store)+'）':''}</option>`}).join('')}
function agentSelect(id,sel,onchange){return `<select id="${id}" onchange="${onchange}"><option value="">請選擇承辦人</option>${agentOptions(sel)}${sel&&!agentOptions(sel).includes('value="'+esc(sel)+'"')?`<option value="${esc(sel)}" selected>${esc(sel)}</option>`:''}<option value="__custom__">其他（手動輸入）</option></select>`}
function autoLinkAgent(){const c=(window._contacts||[]).find(x=>x.name&&x.name===m_agent.value.trim());
  if(c)m_agentLineId.value=c.id}

const TOWNS=['花蓮市','吉安鄉','新城鄉','壽豐鄉','鳳林鎮','光復鄉','瑞穗鄉','玉里鎮','富里鄉','秀林鄉','萬榮鄉','卓溪鄉','豐濱鄉'];
function addrFields(pre){return `<label>地址（像郵局一樣分欄填）</label>
<div style="display:flex;gap:8px;flex-wrap:wrap">
<select id="${pre}_city" style="flex:1 1 40%" onchange="addrPreview('${pre}')">${['基隆市','臺北市','新北市','桃園市','新竹市','新竹縣','苗栗縣','臺中市','彰化縣','南投縣','雲林縣','嘉義市','嘉義縣','臺南市','高雄市','屏東縣','宜蘭縣','花蓮縣','臺東縣','澎湖縣','金門縣','連江縣'].map(c=>`<option${c==='花蓮縣'?' selected':''}>${c}</option>`).join('')}</select>
<input id="${pre}_town" list="${pre}_towns" value="花蓮市" placeholder="鄉鎮市區" style="flex:1 1 40%" oninput="addrPreview('${pre}')"><datalist id="${pre}_towns">${TOWNS.map(t=>`<option value="${t}">`).join('')}</datalist></div>
<input id="${pre}_road" placeholder="路／街／段／巷／弄（例：和平路一段）" oninput="addrPreview('${pre}')">
<div style="display:flex;gap:8px;flex-wrap:wrap">
<input id="${pre}_no" placeholder="號（例：6號）" style="flex:1 1 40%" oninput="addrPreview('${pre}')">
<input id="${pre}_floor" placeholder="樓之（例：4樓之1，可不填）" style="flex:1 1 40%" oninput="addrPreview('${pre}')"></div>
<p id="${pre}_addrPreview" style="font-size:18px;font-weight:800"></p>
<input id="${pre}_address" type="hidden">`}
function addrCompose(pre){const g=id=>document.getElementById(pre+'_'+id);if(!g('city'))return g('address')?g('address').value:'';
let no=g('no').value.trim();if(no&&!/號$/.test(no))no+='號';
let fl=g('floor').value.trim();if(fl&&/^\d+$/.test(fl))fl+='樓';else if(fl&&/^\d+之\d+$/.test(fl))fl=fl.replace('之','樓之');const addr=(g('city').value==='其他'?'':g('city').value)+(g('town').value==='其他'?'':g('town').value)+g('road').value.trim()+no+fl;
g('address').value=addr;return addr}
function addrPreview(pre){const p=document.getElementById(pre+'_addrPreview');if(p)p.textContent='📍 '+addrCompose(pre)}
function addrFill(pre,addr){const g=id=>document.getElementById(pre+'_'+id);if(!g('city'))return;
let rest=(addr||'').replace(/\s/g,'').replace(/^台北市/,'臺北市').replace(/^台中市/,'臺中市').replace(/^台南市/,'臺南市').replace(/^台東縣/,'臺東縣');
const city=['基隆市','臺北市','新北市','桃園市','新竹市','新竹縣','苗栗縣','臺中市','彰化縣','南投縣','雲林縣','嘉義市','嘉義縣','臺南市','高雄市','屏東縣','宜蘭縣','花蓮縣','臺東縣','澎湖縣','金門縣','連江縣'].find(c=>rest.startsWith(c));g('city').value=city||'花蓮縣';if(city)rest=rest.slice(city.length);
const tm=city?rest.match(/^(.{2,4}?(?:市|鄉|鎮|區))/):null;const town=tm?tm[1]:'';g('town').value=town||(city==='花蓮縣'?'花蓮市':'');if(town)rest=rest.slice(town.length);
const m=rest.match(/^(.*?)(\d+(?:之\d+)?號)?(\d+樓(?:之\d+)?)?$/);
g('road').value=m?m[1]:rest;g('no').value=m&&m[2]?m[2]:'';g('floor').value=m&&m[3]?m[3]:'';addrPreview(pre)}

function propForm(p,pre){return `<label>物件編號</label><input id="${pre}_code" value="${esc(p?p.code:'')}">
  ${addrFields(pre)}
  <label>標的物類型</label><select id="${pre}_type">${['透天','別墅','華廈','大樓','公寓','套房','店面','土地','農地','廠房','其他'].map(x=>`<option${p&&p.type===x?' selected':''}>${x}</option>`).join('')}</select>
  <label>店別</label><select id="${pre}_store">${['吉安和平','重劃和平'].map(x=>`<option${(p?p.store||'吉安和平':'吉安和平')===x?' selected':''}>${x}</option>`).join('')}</select>
  <label>承辦人（下拉選單，自動連結 LINE）</label>${agentSelect(pre+'_agent',p?p.agent:'',"agentPick('"+pre+"')")}
  <input id="${pre}_agentCustom" placeholder="手動輸入承辦人姓名" style="display:none">
  <label>承辦人 LINE ID（自動連結，可不填）</label><input id="${pre}_line" value="${esc(p?p.agentLineId||'':'')}">
  <label>委託起日</label><input id="${pre}_start" type="date" value="${esc(p?p.commissionStart||'':'')}"><label>委託期限</label><input id="${pre}_end" type="date" value="${esc(p?p.commissionEnd||'':'')}">
  <label>狀態</label><select id="${pre}_status">${['委託中','已延期','已過期','屋主不賣','委託結束','已成交'].map(x=>`<option${p&&p.status===x?' selected':''}>${x}</option>`).join('')}</select>
  <label>土地資料（農地／建地填）縣市</label><select id="${pre}_landCounty"><option value="">不填</option>${['基隆市','臺北市','新北市','桃園市','新竹市','新竹縣','苗栗縣','臺中市','彰化縣','南投縣','雲林縣','嘉義市','嘉義縣','臺南市','高雄市','屏東縣','宜蘭縣','花蓮縣','臺東縣','澎湖縣','金門縣','連江縣'].map(x=>'<option'+(p&&p.landCounty===x?' selected':'')+'>'+x+'</option>').join('')}</select>
<label>鄉鎮市區</label><input id="${pre}_landTown" value="${esc(p?p.landTown||'':'')}" placeholder="例：吉安鄉">
<label>地段</label><input id="${pre}_landSection" value="${esc(p?p.landSection||'':'')}" placeholder="例：吉安段">
<label>地號</label><input id="${pre}_landNo" value="${esc(p?p.landNo||'':'')}" placeholder="例：123-4">
<label>建坪</label><input id="${pre}_buildPing" value="${esc(p?p.buildPing||'':'')}" placeholder="例：35.5"><label>地坪</label><input id="${pre}_landPing" value="${esc(p?p.landPing||'':'')}" placeholder="例：28"><label>格局（例：3房2廳2衛）</label><input id="${pre}_layout" value="${esc(p?p.layout||'':'')}"><label>⚠️ 特別注意（兇殺/非自然死亡/漏水/違建/糾紛等）</label><input id="${pre}_warning" value="${esc(p?p.warning||'':'')}" placeholder="沒有就留空"><label>特色（例：近車站、邊間採光好）</label><input id="${pre}_feature" value="${esc(p?p.feature||'':'')}"><label>委託價格（打數字即可，例：980）</label><input id="${pre}_price" value="${esc(p?p.price||'':'')}"><label>屋主姓名</label><input id="${pre}_ownerName" value="${esc(p?p.ownerName||'':'')}"><label>屋主電話</label><input id="${pre}_ownerPhone" value="${esc(p?p.ownerPhone||'':'')}" placeholder="例：0912345678">
  <label>鑰匙狀態</label><select id="${pre}_keyState">${['在店內','未在店內'].map(x=>`<option${p&&(p.keyState||'在店內')===x?' selected':''}>${x}</option>`).join('')}</select>
  <label>產調列印日期</label><input id="${pre}_docDate" type="date" value="${esc(p?p.docDate||'':'')}">
  <label>產調狀態</label><select id="${pre}_docState">${['已列印','未列印'].map(x=>`<option${p&&(p.docState||'已列印')===x?' selected':''}>${x}</option>`).join('')}</select>
  <button onclick="saveInline('${pre}')">儲存</button>`}
function agentPick(pre){const ag=document.getElementById(pre+'_agent'),cu=document.getElementById(pre+'_agentCustom'),li=document.getElementById(pre+'_line');
  cu.style.display=ag.value==='__custom__'?'':'none';
  const c=(window._contacts||[]).find(x=>x.name&&x.name===ag.value);li.value=c?c.id:''}
function agentValue(pre){const ag=document.getElementById(pre+'_agent');
  return ag.value==='__custom__'?document.getElementById(pre+'_agentCustom').value.trim():ag.value}
async function saveInline(pre){const g=id=>document.getElementById(pre+'_'+id).value;
  try{await post('/api/property',{code:g('code'),address:addrCompose(pre),type:g('type'),store:g('store'),agent:agentValue(pre),agentLineId:g('line'),commissionStart:g('start'),commissionEnd:g('end'),status:g('status'),price:g('price'),layout:g('layout'),feature:g('feature'),warning:g('warning'),buildPing:g('buildPing'),landPing:g('landPing'),landCounty:g('landCounty'),landTown:g('landTown'),landSection:g('landSection'),landNo:g('landNo'),ownerName:g('ownerName'),ownerPhone:g('ownerPhone'),keyState:g('keyState'),docState:g('docState'),docDate:g('docDate')});
  alert('已儲存');home()}catch(e){alert(e.message)}}
async function keyReturned(code){if(!confirm('確定鑰匙已交還屋主？'))return;
  try{await post('/api/key-returned',{code,returned:true});home()}catch(e){alert(e.message)}}
async function toggleLost(code,lost){if(!confirm(lost?'確定登記鑰匙遺失？會通知秘書與承辦補打。':'確定鑰匙已補打完成？'))return;
  try{await post('/api/key-lost',{code,lost});home()}catch(e){alert(e.message)}}
async function cancelReserve(code,id){try{await post('/api/reserve',{code,cancel:true,id});home()}catch(e){alert(e.message)}}
function copyProperty(code){const p=(window._state.properties||[]).find(x=>x.code===code);if(!p)return;
  toggleAdd();const set=(id,v)=>{const e=document.getElementById('add_'+id);if(e)e.value=v||''};
  addrFill('add',p.address);set('agent',p.agent);set('price',p.price);
  document.getElementById('addBox').scrollIntoView({behavior:'smooth'});
  alert('已帶入舊物件資料，改編號後儲存即可')}
function closePage(){if(window.liff&&liff.closeWindow)liff.closeWindow();else window.close();setTimeout(()=>{location.href='/'},300)}
function toggleMore(code){const b=document.getElementById('more_'+code);b.style.display=b.style.display==='none'?'block':'none'}
function toggleAdd(){const b=document.getElementById('addBox');
  b.innerHTML=b.innerHTML?'':`<div class="card"><h3>新增物件</h3>${propForm(null,'add')}</div>`;if(b.innerHTML)addrPreview('add')}
function toggleEdit(code){const p=window._state.properties.find(x=>x.code===code);
  const b=document.getElementById('editbox_'+code);
  b.innerHTML=b.innerHTML?'':`<div style="margin-top:12px"><h3>編輯物件</h3>${propForm(p,'ed_'+code)}</div>`;if(b.innerHTML)addrFill('ed_'+code,p.address)}
function showQr(code){const p=window._state.properties.find(x=>x.code===code);
  const b=document.getElementById('qrbox_'+code);
  if(b.innerHTML){b.innerHTML='';return}
  b.innerHTML=`<div class="label-card" style="margin:12px auto"><div id="qr_${esc(code)}"></div><div class="code">${esc(p.code)}</div>
  <div class="addr">${esc(p.address)}</div><div class="agent">承辦人：${esc(p.agent)}</div></div>
  <div style="text-align:center"><button class="ghost" onclick="window.print()">列印此頁</button></div>`;
  new QRCode(document.getElementById('qr_'+code),{text:location.origin+'/borrow/'+encodeURIComponent(code),width:180,height:180})}
async function confirmReturnOne(id,firstId){const el=document.getElementById('cf_'+firstId);const by=el?el.value.trim():'';
  
  try{localStorage.setItem('confirmer',by);await post('/api/return-confirm',{recordId:id,confirmedBy:by});home()}catch(e){alert(e.message)}}
async function confirmReturnAll(ids,firstId){const el=document.getElementById('cf_'+firstId);const by=el?el.value.trim():'';
  
  try{localStorage.setItem('confirmer',by);for(const id of ids.split(','))await post('/api/return-confirm',{recordId:id,confirmedBy:by});home()}catch(e){alert(e.message)}}
async function rejectReturnAll(ids){if(!confirm('確定還沒收到？狀態會退回借出中。'))return;
  try{for(const id of ids.split(','))await post('/api/return-reject',{recordId:id});alert('已退回借出中');home()}catch(e){alert(e.message)}}

// ===== 2027-01-02 優化批次：首頁待辦／搜尋／異常／進案小卡／分批清單 =====
function searchNorm(v){return String(v||'').toLowerCase().replace(/臺/g,'台').replace(/溫/g,'温').replace(/[\s\-_/／・,，.。:：;；()（）\[\]]+/g,'').replace(/之(?=\d)/g,'-')}
function cabinetSearchText(p){if(p._searchText)return p._searchText;const recs=[p.keyRecord,p.docRecord].filter(Boolean);const borrower=recs.map(r=>[r.name,r.phone,r.store,r.status].join(' ')).join(' ');p._searchText=searchNorm([p.code,p.address,p.agent,p.store,p.status,p.type,p.layout,p.price,p.commissionEnd,p.keyState,p.docState,borrower].filter(Boolean).join(' '));return p._searchText}
let _cabinetTimer=null;
function filterCabinetSoon(){clearTimeout(_cabinetTimer);_cabinetTimer=setTimeout(()=>filterCabinet(),120)}
function clearCabinetSearch(){const q=document.getElementById('q');if(q){q.value='';q.focus()}filterCabinet()}
function renderCabinetBatch(){const grid=document.getElementById('cabinetGrid');if(!grid)return;const list=window._cabinetList||[];const shown=Math.min(window._cabinetShown||40,list.length);const agent=(document.getElementById('agentFilter')||{}).value||'';
grid.innerHTML=(list.length?((agent?'<div class="card"><h3>👤 '+esc(agent)+' 的物件清單：'+list.length+' 件</h3></div>':'')+list.slice(0,shown).map(p=>cabinetCard(p)).join('')):'<div class="card">查不到符合的物件，試試只打路名、門牌、借用人或電話末碼。</div>');
const foot=document.getElementById('cabinetBatchFoot');if(foot)foot.innerHTML='<p style="text-align:center;font-weight:900;margin:14px 0 8px">符合 '+list.length+' 件，已顯示 '+shown+' 件</p>'+(shown<list.length?'<button class="ghost batch-more" onclick="cabinetMore()">顯示更多（再 40 件）</button>':'')}
function cabinetMore(){window._cabinetShown=(window._cabinetShown||40)+40;renderCabinetBatch()}
function jumpCabinet(code){goPage('cabinet');const q=document.getElementById('q');if(q)q.value=code;_filter='all';filterCabinet();setTimeout(()=>{const el=document.getElementById('cabinetSearch');if(el)el.scrollIntoView({behavior:'smooth'})},50)}
async function loadIntakeHomeCard(){const el=document.getElementById('intakeHomeCard');if(!el)return;try{const st=await api('/api/intake-stats');window._intakeHome=st;const people=st.people||[];const totalPeople=people.length;const rate=totalPeople?Math.round((st.summary.met||0)/totalPeople*100):0;const totalCount=Math.round(people.reduce((a,p)=>a+(+p.count||0),0)*100)/100;
const storeHtml=(st.stores&&st.stores.length)?st.stores.map(x=>'<span style="flex:1;min-width:120px;background:#f4f7fb;border-radius:12px;padding:9px 11px"><b>'+esc(x.store)+'</b><br>達標率 <b>'+x.rate+'%</b>・'+x.met+'/'+x.people+'人</span>').join(''):(people.length===1?'<span style="flex:1;background:#f4f7fb;border-radius:12px;padding:9px 11px"><b>'+esc(people[0].name)+'</b> '+people[0].count.toFixed(2)+'/2 件'+(people[0].met?' ✅已達標':'，還差 '+people[0].remaining.toFixed(2)+' 件')+'</span>':'');
el.innerHTML='<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><h3 class="section-title" style="margin:0">📥 本月進案</h3><p style="margin:5px 0 0;color:#5b6b82;font-weight:800">'+esc(st.period)+'・每人目標 2 件</p></div><button class="ghost" onclick="goPage(\'intake\');loadIntake()">看統計 ›</button></div>'
+'<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;text-align:center;margin:12px 0"><div><b style="font-size:26px">'+(st.summary.counted||0)+'</b><br><small>計入進案</small></div><div><b style="font-size:26px;color:#0a7d33">'+(st.summary.met||0)+'</b><br><small>已達標人數</small></div><div><b style="font-size:26px;color:#c2410c">'+(st.summary.unmet||0)+'</b><br><small>未達標人數</small></div></div>'
+'<div style="height:12px;background:#e5e7eb;border-radius:999px;overflow:hidden"><div style="width:'+rate+'%;height:100%;background:linear-gradient(90deg,#0ea5e9,#16a34a)"></div></div><p style="font-weight:900;margin:7px 0">全體達標率 '+rate+'%・進案合計 '+totalCount.toFixed(2)+' 件</p>'
+(storeHtml?'<div style="display:flex;gap:8px;flex-wrap:wrap">'+storeHtml+'</div>':'');
}catch(e){el.innerHTML='<h3 class="section-title">📥 本月進案</h3><p style="font-weight:800;color:#c00">載入失敗：'+esc(e.message)+'</p><button class="ghost" onclick="loadIntakeHomeCard()">重新載入</button>'}}
function toggleWarnCat(key){const box=document.getElementById('warn-'+key);if(!box)return;box.style.display=box.style.display==='none'?'block':'none';if(box.style.display==='block')renderWarnCat(key)}
function anomalyRow(p,badge){return '<details class="anomaly-item"><summary><span class="anomaly-code">'+esc(p.code||'（無編號）')+'</span><span class="anomaly-meta">承辦 '+esc(p.agent||'未填')+'・'+esc(p.store||'未設定店別')+'</span>'+(badge?'<span class="anomaly-badge">'+esc(badge)+'</span>':'')+'<span class="anomaly-chevron" aria-hidden="true">›</span></summary><div class="anomaly-detail"><p class="anomaly-address">'+esc(p.address||'（無地址）')+'</p><p class="anomaly-sub">'+esc(p.store||'未設定店別')+'／承辦 '+esc(p.agent||'未填')+(p.status?'／'+esc(p.status):'')+(p.commissionEnd?'／到期 '+esc(p.commissionEnd):'')+'</p><div class="warn-actions"><button class="ghost small" onclick="jumpCabinet(\''+esc(p.code)+'\')">查鑰匙</button>'+(isAdmin()?'<button class="ghost small" onclick="editProperty(\''+esc(p.code)+'\')">編輯修正</button>':'')+'<button class="ghost small" onclick="copyTextFallback(\''+esc(p.code)+'\').then(ok=>{if(ok)alert(\'已複製編號\')})">複製編號</button></div></div></details>'}
function warnRow(p){return anomalyRow(p)}
function anomalyDistribution(by){const rows=Object.entries(by).sort((a,b)=>b[1]-a[1]);if(!rows.length)return '';return '<details class="anomaly-distribution"><summary>承辦分布（'+rows.length+' 人）<span>›</span></summary><div>'+rows.map(([a,n])=>'<span>'+esc(a||'未填')+' <b>'+n+'</b></span>').join('')+'</div></details>'}
function renderWarnCat(key){const cat=(window._warnCats||[]).find(c=>c.key===key);const box=document.getElementById('warn-list-'+key)||document.getElementById('warn-'+key);if(!cat||!box)return;const list=(window._warnFiltered&&window._warnFiltered[key])||cat.list;const shown=Math.min((window._warnShown&&window._warnShown[key])||50,list.length);
box.innerHTML=(list.length?list.slice(0,shown).map(warnRow).join(''):'<p>沒有符合搜尋的異常物件。</p>')+'<p style="font-weight:900">符合 '+list.length+' 件，已顯示 '+shown+' 件</p>'+(shown<list.length?'<button class="ghost batch-more" onclick="warnMore(\''+key+'\')">顯示更多（再 50 件）</button>':'')}
function warnMore(key){window._warnShown=window._warnShown||{};window._warnShown[key]=(window._warnShown[key]||50)+50;renderWarnCat(key)}
function warnFilter(q){const terms=searchNorm(q).split(/\s+/).filter(Boolean);window._warnFiltered={};window._warnShown={};(window._warnCats||[]).forEach(cat=>{window._warnFiltered[cat.key]=cat.list.filter(p=>{const hay=searchNorm([p.code,p.address,p.agent,p.store,p.status].join(' '));return terms.every(t=>hay.includes(t))});window._warnShown[cat.key]=50;const _box=document.getElementById('warn-'+cat.key);if(_box)_box.style.display=(terms.length&&window._warnFiltered[cat.key].length)?'block':'none';renderWarnCat(cat.key)})}
async function copyWarnCodes(key){const cat=(window._warnCats||[]).find(c=>c.key===key);if(!cat)return;const list=(window._warnFiltered&&window._warnFiltered[key])||cat.list;const ok=await copyTextFallback(list.map(p=>p.code).join('\n'));if(ok)alert('已複製 '+list.length+' 個物件編號')}
let _recordsTimer=null;
function recordRowHtml(r){const item=r.itemType==='doc'?'產調':'鑰匙';const phone=String(r.phone||'');const tel=phone.replace(/[^0-9+]/g,'');return '<details class="record-card"><summary class="record-head"><span><b>'+esc(r.code)+' '+item+'</b><small>'+esc(r.name)+'・'+esc(r.store)+'</small></span><span class="record-status">'+esc(r.status)+'</span></summary><div class="record-person"><b>'+esc(r.name)+'</b><span>'+esc(r.store)+'</span>'+(phone?'<a href="tel:'+esc(tel)+'">'+esc(phone)+'</a>':'')+'</div><dl class="record-times"><div><dt>借出</dt><dd>'+new Date(r.borrowedAt).toLocaleString('zh-TW')+'</dd></div>'+(r.returnedAt?'<div><dt>歸還</dt><dd>'+new Date(r.returnedAt).toLocaleString('zh-TW')+'</dd></div>':'')+(r.confirmedBy?'<div><dt>確認人</dt><dd>'+esc(r.confirmedBy)+'</dd></div>':'')+'</dl></details>'}
function renderRecordsDashboard(){const box=document.getElementById('recordsDashboard');if(!box||!window._state)return;const month=(document.getElementById('repMonth')||{}).value||new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'}).slice(0,7);const all=window._state.records||[];const list=all.filter(r=>new Date(r.borrowedAt).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'}).slice(0,7)===month);const borrowed=list.filter(r=>r.status==='借出中').length;const pending=list.filter(r=>r.status==='待確認歸還').length;const returned=list.filter(r=>r.status==='已歸還').length;const keys=list.filter(r=>r.itemType!=='doc').length;const docs=list.filter(r=>r.itemType==='doc').length;const rate=list.length?Math.round(returned/list.length*100):0;const rank=(key)=>{const m={};list.forEach(r=>{const k=key(r);if(k)m[k]=(m[k]||0)+1});return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,5)};const rankHtml=(title,rows,color)=>'<div class="records-rank"><h4>'+title+'</h4>'+(rows.length?rows.map(([k,v],i)=>{const pct=Math.max(8,Math.round(v/rows[0][1]*100));return '<div class="records-rank-row"><span class="records-rank-no">'+(i+1)+'</span><span class="records-rank-name">'+esc(k)+'</span><span class="records-rank-bar"><i style="width:'+pct+'%;background:'+color+'"></i></span><b>'+v+'次</b></div>'}).join(''):'<p class="records-empty">本月尚無資料</p>')+'</div>';box.innerHTML='<div class="records-metrics"><div><span>本月借出</span><b>'+list.length+'</b><small>鑰匙 '+keys+'・產調 '+docs+'</small></div><div><span>借出中</span><b>'+borrowed+'</b><small>待確認 '+pending+'</small></div><div><span>已歸還</span><b>'+returned+'</b><small>歸還率 '+rate+'%</small></div><div><span>全部紀錄</span><b>'+all.length+'</b><small>累計筆數</small></div></div><div class="records-return"><div><span>本月歸還進度</span><b>'+rate+'%</b></div><div class="records-return-bar"><i style="width:'+rate+'%"></i></div></div><div class="records-ranks">'+rankHtml('🏢 最常借店家',rank(r=>r.store),'#38bdf8')+rankHtml('👤 最常借的人',rank(r=>r.name),'#f59e0b')+rankHtml('🔥 熱門物件',rank(r=>r.code),'#fb7185')+'</div><p class="records-note">LINE 打「排行」也可查詢，不推播。</p>'}
function renderRecordBatch(){const body=document.getElementById('recordsBody');if(!body||!window._state)return;const q=searchNorm(window._recordsQuery||'');const terms=q?[q]:[];const list=(window._state.records||[]).filter(r=>{const hay=searchNorm([r.code,r.name,r.phone,r.store,r.status,r.itemType==='doc'?'產調':'鑰匙',r.confirmedBy].join(' '));return terms.every(t=>hay.includes(t))});window._recordsFiltered=list;const shown=Math.min(window._recordsShown||100,list.length);body.innerHTML=list.slice(0,shown).map(recordRowHtml).join('')||'<p class="record-empty">查不到符合紀錄</p>';const foot=document.getElementById('recordsBatchFoot');if(foot)foot.innerHTML='<p style="font-weight:900">符合 '+list.length+' 筆，已顯示 '+shown+' 筆</p>'+(shown<list.length?'<button class="ghost batch-more" onclick="recordsMore()">顯示更多（再 100 筆）</button>':'')}
function recordsMore(){window._recordsShown=(window._recordsShown||100)+100;renderRecordBatch()}
async function confirmOutReturn(id){const r=(window._state&&window._state.records||[]).find(x=>x.id===id);if(!r){alert('找不到這筆借出紀錄，請重新整理');return}const p=(window._state.properties||[]).find(x=>x.code===r.code)||{};const item=r.itemType==='doc'?'產調':'鑰匙';if(!confirm('確定已收到 '+r.code+' '+item+'？\n'+(p.address||'')+'\n借用人：'+r.name+'（'+r.store+'）\n確認後會改成已歸還並留下紀錄。'))return;const btn=document.getElementById('cfbtn_'+id);const old=btn?btn.textContent:'';if(btn){btn.disabled=true;btn.textContent='處理中…'}const by=(localStorage.getItem('confirmer')||roleLabel(role)||'店內人員').trim();try{await post('/api/return-confirm',{recordId:id,confirmedBy:by});alert('✅ 已確認'+item+'收回');await home(true)}catch(e){if(btn){btn.disabled=false;btn.textContent=old}alert(e.message)}}
async function confirmReturn(id){const el=document.getElementById('cf_'+id);const by=el?el.value.trim():'';
  
  try{localStorage.setItem('confirmer',by);await post('/api/return-confirm',{recordId:id,confirmedBy:by});home()}catch(e){alert(e.message)}}
async function rejectReturn(id){if(!confirm('確定還沒收到？狀態會退回借出中。'))return;
  try{await post('/api/return-reject',{recordId:id});alert('已退回借出中');home()}catch(e){alert(e.message)}}
async function reviewAction(id,action){const by=document.getElementById('rv_'+id).value.trim();
  if(!by){alert('請先填審核人姓名');return}
  const correctedEnd=document.getElementById('rve_'+id).value;
  const correctedStatus=document.getElementById('rvs_'+id).value;
  const correctedPrice=document.getElementById('rvp_'+id).value;
  try{await post('/api/review-action',{id,action,by,correctedEnd,correctedStatus,correctedPrice});alert(action==='approve'?'已核准並更新':'已退回');home()}catch(e){alert(e.message)}}
function editProperty(code){const p=window._state.properties.find(x=>x.code===code);goPage('manage');showTab('manage');
  m_code.value=p.code;addrFill('m',p.address);m_agent.value=p.agent;m_agentLineId.value=p.agentLineId||'';document.getElementById('m_agent').innerHTML='<option value="">請選擇承辦人</option>'+agentOptions(p.agent)+'<option value="__custom__">其他（手動輸入）</option>';document.getElementById('m_agent').value=p.agent;
  m_start.value=p.commissionStart||'';m_end.value=p.commissionEnd||'';m_ownerName.value=p.ownerName||'';m_ownerPhone.value=p.ownerPhone||'';m_status.value=p.status;m_price.value=p.price||'';m_keyState.value=p.keyState||'在店內';m_docState.value=p.docState||'已列印';m_layout.value=p.layout||'';m_feature.value=p.feature||'';m_warning.value=p.warning||'';m_buildPing.value=p.buildPing||'';m_landPing.value=p.landPing||'';m_landCounty.value=p.landCounty||'';m_landTown.value=p.landTown||'';m_landSection.value=p.landSection||'';m_landNo.value=p.landNo||'';window.scrollTo(0,0)}
async function saveProperty(){const _btn=document.querySelector('button[onclick="saveProperty()"]');if(_btn&&_btn.disabled)return;const _price=parseFloat(String(m_price.value).replace(/[^0-9.]/g,''));if(m_price.value&&(_price>20000||_price<10)&&!confirm('價格 '+m_price.value+' 萬看起來異常，確定沒打錯位數？'))return;
  if(m_ownerPhone.value&&!/^0\d{8,9}$/.test(m_ownerPhone.value.replace(/[\s-]/g,''))&&!confirm('屋主電話格式看起來不對：'+m_ownerPhone.value+'，確定儲存？'))return;
  if(m_start.value&&m_end.value&&m_end.value<m_start.value)return alert('委託到期日比起始日早，請修正');
  if(_btn){_btn.disabled=true;_btn.textContent='儲存中…'}try{await post('/api/property',{code:m_code.value,address:addrCompose('m'),agent:agentValue('m'),
  agentLineId:m_agentLineId.value,commissionStart:m_start.value,commissionEnd:m_end.value,status:m_status.value,price:m_price.value,layout:m_layout.value,feature:m_feature.value,warning:m_warning.value,buildPing:m_buildPing.value,landPing:m_landPing.value,landCounty:m_landCounty.value,landTown:m_landTown.value,landSection:m_landSection.value,landNo:m_landNo.value,ownerName:m_ownerName.value,ownerPhone:m_ownerPhone.value,keyState:m_keyState.value,docState:m_docState.value});alert('已儲存');home()}catch(e){alert(e.message)}finally{if(_btn){_btn.disabled=false;_btn.textContent='儲存物件'}}}
async function deleteProperty(code){const t=prompt('刪除後進回收桶 30 天可還原。請輸入物件編號確認刪除：'+code);if(t!==code)return alert('編號不符，已取消刪除');
  await post('/api/property-delete',{code});home()}
function parseCsv(text){const lines=text.replace(/^\ufeff/,'').trim().split(/\r?\n/);
  const sep=lines[0].includes('\t')?'\t':',';const head=lines[0].split(sep).map(h=>h.trim());
  return lines.slice(1).filter(l=>l.trim()).map(l=>{const cells=l.split(sep);const o={};head.forEach((h,i)=>o[h]=(cells[i]||'').trim());return o})}
function normDate(v){if(!v)return '';const m=String(v).trim().match(/(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);return m?m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'):String(v).trim()}
function mapRows(list){return list.map(r=>({code:r['物件編號']||r.code,address:r['合併地址']||r['地址']||r.address,agent:r['主要承辦人']||r['主要承辦']||r['承辦人']||r.agent,
    commissionStart:normDate(r['委託起始']||r['委託起始日']||r['委託起日']||r.commissionStart),commissionEnd:normDate(r['委託到期']||r['委託到期日']||r['委託期限']||r.commissionEnd),ownerName:r['委託客戶']||r['屋主姓名']||r.ownerName,ownerPhone:r['客戶行動電話']||r['屋主電話']||r.ownerPhone,status:r['狀態']||r.status,agentLineId:r['承辦人LINE_ID']||r.agentLineId,price:r['總售價']||r['總售價(含車位)']||r['委託價格']||r.price,keyState:r['鑰匙狀態']||r.keyState,docState:r['產調狀態']||r.docState,type:r['物件型態']||r['標的物類型']||r.type,category:r['類型']||r.category,store:r['店別']||r.store,layout:r['格局']||((r['房']||r['廳']||r['衛'])?((r['房']||0)+'房'+(r['廳']||0)+'廳'+(r['衛']||0)+'衛'):''),feature:r['特色'],warning:r['特別注意'],age:r['屋齡'],buildPing:r['主建物面積']||r['建坪'],landPing:r['土地持分']||r['土地持分面積坪']||r['地坪'],landCounty:r['縣市'],landTown:r['鄉鎮市區'],landSection:r['地段'],landNo:r['地號']}))}
async function doImport(rows){if(!rows.length)return alert('沒有可匯入的資料，請確認有標題列和地址');
  const codes=new Set(window._state.properties.map(p=>p.code));const dup=rows.filter(r=>codes.has(r.code)).length;const noPhone=rows.filter(r=>!r.ownerPhone).length;const noAddr=rows.filter(r=>!r.address).length;
  if(!window._importOk){window._pendingImport=rows;const el=document.getElementById('importPreview');if(el){el.innerHTML='<p style="font-weight:900">匯入預覽：共 '+rows.length+' 筆・與系統重複（自動合併）'+dup+' 筆・缺屋主電話 '+noPhone+' 筆・缺地址（跳過）'+noAddr+' 筆</p><button onclick="window._importOk=1;doImport(window._pendingImport)">確定匯入</button>';el.scrollIntoView()}return}window._importOk=0;
  const d=await post('/api/import',{rows});alert('匯入完成：新增 '+d.added+' 筆、更新舊資料 '+d.updated+' 筆（其中同地址合併 '+d.merged+' 筆）'+(d.missingCount?'\n有 '+d.missingCount+' 筆缺委託期間或屋主資料：\n'+d.missing.join('\n'):''));home(true)}
async function importPaste(){const t=document.getElementById('pasteBox').value;if(!t.trim())return alert('先貼上 Excel 內容');doImport(mapRows(parseCsv(t)))}
async function importCsv(){const f=document.getElementById('csvFile').files[0];if(!f)return alert('請先選檔案');
  if(/\.xlsx?$/i.test(f.name)){if(!window.XLSX){await new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';s.onload=res;s.onerror=rej;document.head.appendChild(s)})}
    const wb=XLSX.read(await f.arrayBuffer());const ws=wb.Sheets[wb.SheetNames[0]];
    const list=XLSX.utils.sheet_to_json(ws,{defval:'',raw:false});return doImport(mapRows(list))}
  doImport(mapRows(parseCsv(await f.text())))}
function downloadTemplate(){const csv='\ufeff物件編號,物件型態,類型,總售價,合併地址,委託起始,委託到期,主建物面積,土地持分,屋齡,房,衛,廳,委託客戶,客戶行動電話,主要承辦人,特別注意\n';
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='物件匯入範本.csv';a.click()}

function monthlyData(){
  const s=window._state,m=document.getElementById('repMonth').value;
  const recs=s.records.filter(r=>new Date(r.borrowedAt).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'}).slice(0,7)===m);
  const byProp={},byStore={},byName={};
  recs.forEach(r=>{const p=s.properties.find(x=>x.code===r.code)||{};
    const k=r.code;byProp[k]=byProp[k]||{code:k,address:p.address||'',agent:p.agent||'',n:0,over:0};
    byProp[k].n++;if(r.overdueNotified)byProp[k].over++;
    byStore[r.store]=(byStore[r.store]||0)+1;byName[r.name]=(byName[r.name]||0)+1});
  return {m,recs,byProp:Object.values(byProp).sort((x,y)=>y.n-x.n),
    byStore:Object.entries(byStore).sort((x,y)=>y[1]-x[1]),
    byName:Object.entries(byName).sort((x,y)=>y[1]-x[1])};
}
function monthlyReport(){
  const d=monthlyData();window._monthly=d;
  const over=d.recs.filter(r=>r.overdueNotified).length;
  const back=d.recs.filter(r=>r.status==='已歸還').length;
  const pend=d.recs.filter(r=>r.status==='待確認歸還').length;
  const key=d.recs.filter(r=>r.itemType!=='doc').length,doc=d.recs.length-key;
  document.getElementById('repBox').innerHTML=`
  <h3 style="margin-top:16px">弘天團隊 ${esc(d.m)} 借閱統計表</h3>
  <table><tr><th>項目</th><th>數量</th></tr>
  <tr><td>借出總次數</td><td>${d.recs.length}</td></tr>
  <tr><td>鑰匙／產調</td><td>${key}／${doc}</td></tr>
  <tr><td>逾時次數</td><td>${over}</td></tr>
  <tr><td>已歸還／待確認歸還</td><td>${back}／${pend}</td></tr></table>
  <h4>各物件借出次數</h4>
  <table><tr><th>物件</th><th>地址</th><th>承辦</th><th>借出</th><th>逾時</th></tr>
  ${d.byProp.map(p=>`<tr><td>${esc(p.code)}</td><td>${esc(p.address)}</td><td>${esc(p.agent)}</td><td>${p.n}</td><td>${p.over}</td></tr>`).join('')||'<tr><td colspan="5">本月尚無借出紀錄</td></tr>'}</table>
  <h4>同業排行</h4>
  <p><b>店家：</b>${d.byStore.slice(0,10).map(([k,v])=>esc(k)+' '+v+'次').join('、')||'尚無'}</p>
  <p><b>借用人：</b>${d.byName.slice(0,10).map(([k,v])=>esc(k)+' '+v+'次').join('、')||'尚無'}</p>
  <button onclick="printMonthly()">🖨️ 列印表單</button>
  <button class="ghost" onclick="downloadMonthly()">下載 Excel（CSV）</button>`;
}
function printMonthly(){
  const d=window._monthly||monthlyData();const box=document.getElementById('repBox');
  const w=window.open('','_blank');
  w.document.write('<html><head><meta charset="utf-8"><title>弘天團隊 '+d.m+' 借閱統計表</title><style>body{font-family:sans-serif;padding:24px}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #999;padding:8px;text-align:left}button{display:none}</style></head><body>'+box.innerHTML+'</body></html>');
  w.document.close();w.focus();setTimeout(()=>w.print(),300);
}
function downloadMonthly(){
  const d=window._monthly||monthlyData();const s=window._state;
  const q=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
  let csv='弘天團隊 '+d.m+' 借閱統計表\n\n各物件借出次數\n物件編號,地址,承辦人,借出次數,逾時次數\n';
  csv+=d.byProp.map(p=>[p.code,p.address,p.agent,p.n,p.over].map(q).join(',')).join('\n');
  csv+='\n\n借出明細\n物件編號,地址,項目,借用人,電話,店名,狀態,借出時間,歸還時間\n';
  csv+=d.recs.map(r=>{const p=s.properties.find(x=>x.code===r.code)||{};
    return [r.code,p.address||'',r.itemType==='doc'?'產調':'鑰匙',r.name,r.phone,r.store,r.status,
    new Date(r.borrowedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}),
    r.returnedAt?new Date(r.returnedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):''].map(q).join(',')}).join('\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
  a.download='弘天借閱統計_'+d.m+'.csv';a.click();
}
async function exportCsv(){const r=await fetch('/api/export.csv',{headers:{Authorization:'Bearer '+token}});
  const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());a.download='借還紀錄.csv';a.click()}
async function autoMatch(){try{const d=await post('/api/line-auto-match',{});alert('自動核對完成：'+d.matched+' 人已對上承辦，共 '+d.total+' 人');loadLineContacts()}catch(e){alert(e.message)}}
async function loadLineContacts(){try{const d=await api('/api/line-contacts');window._lineContacts=d.contacts;renderLineContacts()}catch(e){}}
function contactDone(c){const role=window._secretaryId===c.id?'秘書':c.role||'非公司人員';return ['秘書','主管','業務'].includes(role)}
function toggleContactDetail(i){const c=(window._lineContacts||[])[i];if(!c)return;window._openContacts=window._openContacts||new Set();window._openContacts.has(c.id)?window._openContacts.delete(c.id):window._openContacts.add(c.id);renderLineContacts()}
function renderLineContacts(){const el=document.getElementById('lineContacts');if(!el)return;const q=(document.getElementById('contactSearch')?.value||'').trim();const rf=document.getElementById('contactRoleFilter')?.value||'全部';
const all=(window._lineContacts||[]).map((c,i)=>({...c,_i:i})).filter(c=>{const role=window._secretaryId===c.id?'秘書':c.role||'非公司人員';return (rf==='全部'||role===rf)&&(!q||(c.name||'').includes(q)||c.id.includes(q))});
const card=c=>{const i=c._i,role=window._secretaryId===c.id?'秘書':c.role||'非公司人員',open=!!(window._openContacts&&window._openContacts.has(c.id)),type=c.type==='group'?'群組':c.type==='room'?'聊天室':'個人',name=(c.name||'').trim()||'未命名',meta=[role,c.store||'未設店別',type].join(' · ');return `<article class="contact-item${open?' open':''}">
<button class="contact-summary" type="button" aria-expanded="${open}" onclick="toggleContactDetail(${i})"><span class="contact-main"><strong>${esc(name)}</strong><small>${esc(meta)}</small></span><span class="contact-summary-side">${window._secretaryId===c.id?'<span class="badge ok">目前秘書</span>':''}${c.card?'<span class="badge ok">已有名片</span>':''}<span class="contact-chevron">${open?'收合⌃':'編輯⌄'}</span></span></button>
${open?`<div class="contact-detail"><label>姓名／備註</label><div class="contact-name-row"><input id="contactName${i}" value="${esc(c.name||'')}" placeholder="例：秘書小美、承辦人阿明"><button class="ghost" type="button" onclick="saveContactName('${esc(c.id)}',${i})">儲存姓名</button></div>
<div class="contact-selects"><div><label>身分</label><select onchange="setContactRole('${esc(c.id)}',this.value)">${['秘書','主管','業務','非公司人員'].map(r=>`<option${role===r?' selected':''}>${r}</option>`).join('')}</select></div><div><label>店別</label><select onchange="setContactStore('${esc(c.id)}',this.value)"><option value="">未設定</option>${['吉安和平','重劃和平'].map(r=>`<option${c.store===r?' selected':''}>${r}</option>`).join('')}</select></div></div>
<div class="contact-secondary"><p><span>${type} ID</span><code>${esc(c.id)}</code></p><p><span>綁定時間</span><time>${new Date(c.lastSeenAt).toLocaleString('zh-TW')}</time></p>
<div class="contact-actions">${window._secretaryId===c.id?'<span class="badge ok">目前秘書</span>':`<button class="ghost" type="button" onclick="setSecretaryCandidate('${esc(c.id)}',this)">設為秘書</button>`}<button class="ghost" type="button" onclick="navigator.clipboard.writeText('${esc(c.id)}');alert('已複製，貼到承辦人 LINE ID')">複製 ID</button><label class="contact-upload">📇 ${c.card?'更換名片':'上傳名片'}<input type="file" accept="image/*" onchange="uploadCard('${esc(c.id)}',this)"></label><button class="danger" type="button" onclick="deleteContact('${esc(c.id)}')">解綁此 ID</button></div></div></div>`:''}</article>`};
const todo=all.filter(c=>!contactDone(c)),done=all.filter(c=>contactDone(c));
el.innerHTML=`<div class="contact-group-head todo"><h3>🔴 未處理</h3><span>${todo.length} 人</span></div>${todo.length?todo.map(card).join(''):'<p class="contact-empty">沒有未處理的人，全部綁定完成 🎉</p>'}
<div class="contact-group-head done"><h3>🟢 已綁定完成</h3><span>${done.length} 人</span></div>${done.length?done.map(card).join(''):'<p class="contact-empty">尚無已完成綁定的人。</p>'}`}
function setSecretaryCandidate(id,btn){const input=document.getElementById('secretaryId');if(input)input.value=id;if(btn)btn.textContent='已填入，請儲存設定'}
async function setDuty(store,date,contactId){try{await post('/api/duty',{store,date,contactId});alert('值班已設定')}catch(e){alert(e.message)}}
async function needDone(id){try{await post('/api/guest-need-done',{id});home(true)}catch(e){alert(e.message)}}
async function uploadDoc(code,kind,btn){const _y=window.scrollY;const inp=document.createElement('input');inp.type='file';inp.multiple=true;inp.accept='image/jpeg,image/png';inp.onchange=async()=>{const files=[...inp.files];if(!files.length)return;let ok=0,conv='';for(const f of files){try{const data=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(f)});const img=await new Promise(res=>{const im=new Image();im.onload=()=>{const cv=document.createElement('canvas');const sc=Math.min(1,3000/im.width);cv.width=im.width*sc;cv.height=im.height*sc;cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);res(cv.toDataURL('image/jpeg',0.92))};im.onerror=()=>res(data);im.src=data});const r=await post('/api/property-doc',{code,kind,image:img});ok++;if(r.converted)conv=r.converted}catch(e){alert(e.message)}}if(btn&&ok&&!btn.textContent.includes('✓'))btn.textContent=btn.textContent+'✓';alert(kind+'已上傳 '+ok+' 張'+(conv?' '+conv:''));window.scrollTo(0,_y)};inp.click()}
async function uploadPhoto(code,input){const f=input.files[0];if(!f)return;const _y=window.scrollY;const r=new FileReader();r.onload=async()=>{try{const res=await post('/api/property-photo',{code,image:r.result});const lb=input.closest('label');if(lb){let b=lb.parentElement.querySelector('.photo-count');if(!b){b=document.createElement('span');b.className='badge ok photo-count';lb.after(b)}b.textContent='照片 '+(res.count||1)+' 張'}alert('照片已上傳，目前共 '+(res.count||1)+' 張');window.scrollTo(0,_y)}catch(e){alert(e.message)}};r.readAsDataURL(f)}
async function dutyAuto(store){const ids=[...document.querySelectorAll('.dutyPick[data-store="'+store+'"]:checked')].map(x=>x.value);try{await post('/api/duty-auto',{store,ids});alert(store+'店已自動排未來30天');home(true)}catch(e){alert(e.message)}}
async function uploadCard(id,input){const f=input.files[0];if(!f)return;const _y=window.scrollY;const r=new FileReader();r.onload=async()=>{try{await post('/api/contact-card',{id,image:r.result});const c=(window._lineContacts||[]).find(x=>x.id===id);if(c)c.card=true;renderLineContacts();alert('名片已上傳，客人打姓名＋名片就會自動發送');window.scrollTo(0,_y)}catch(e){alert(e.message)}};r.readAsDataURL(f)}
async function saveContactName(id,i){const name=document.getElementById('contactName'+i).value;try{await post('/api/line-contact-name',{id,name});const c=(window._lineContacts||[]).find(x=>x.id===id);if(c)c.name=name;renderLineContacts()}catch(e){alert(e.message)}}
async function refreshTab(t){const y=window.scrollY;try{const s=await api('/api/state'+(window._storeSite?'?store='+encodeURIComponent(window._storeSite):''));window._state=s;{const _hr=document.getElementById('headRole');if(_hr)_hr.textContent=roleLabel(role)}window._contacts=s.contacts||[];window._duty=s.duty||{};window._secretaryId=s.settings.secretaryId||'';showTab(t);window.scrollTo(0,y)}catch(e){}}
async function unbindSecretary(){if(!confirm('確定解綁秘書？解綁後秘書不會再收到 LINE 通知。'))return;
try{await post('/api/line-unbind-secretary',{});await refreshTab('settings')}catch(e){alert(e.message)}}
async function deleteContact(id){if(!confirm('確定解綁此 ID？'))return;
try{await post('/api/line-contact-delete',{id});window._openContacts?.delete(id);await refreshTab('settings')}catch(e){alert(e.message)}}
async function clearLine(){if(!confirm('確定刪除全部 LINE 設定？Token、Secret、秘書、已綁定 ID、承辦 LINE 連結都會清除，之後不會再發 LINE 通知。'))return;
try{await post('/api/line-clear',{});await refreshTab('settings')}catch(e){alert(e.message)}}
async function setContactRole(id,role){try{await post('/api/line-contact-role',{id,role});const c=(window._lineContacts||[]).find(x=>x.id===id);if(c)c.role=role;renderLineContacts()}catch(e){alert(e.message);renderLineContacts()}}
async function setContactStore(id,store){try{await post('/api/line-contact-role',{id,store});const c=(window._lineContacts||[]).find(x=>x.id===id);if(c)c.store=store;renderLineContacts()}catch(e){alert(e.message);renderLineContacts()}}
async function loadUsers(){try{const d=await api('/api/users');const el=document.getElementById('userList');if(!el)return;
const _users=d.users.filter(u=>isSuper()||u.role!=='superadmin');el.innerHTML=_users.length?_users.map(u=>`<p><b>${esc(u.name)}</b>（${roleLabel(u.role)}）${(u.role==='superadmin'&&!isSuper())?'':'<button class="danger small" data-name="'+esc(u.name)+'" onclick="deleteUser(this.dataset.name)">刪除</button>'}</p>`).join(''):'<p>尚無個人帳號。</p>'}catch(e){}}
async function saveUser(){try{await post('/api/user-save',{name:document.getElementById('u_name').value.trim(),pin:document.getElementById('u_pin').value,role:document.getElementById('u_role').value});alert('帳號已儲存');loadUsers()}catch(e){alert(e.message)}}
async function deleteUser(name){if(!confirm('確定刪除帳號 '+name+'？'))return;try{await post('/api/user-delete',{name});loadUsers()}catch(e){alert(e.message)}}
async function saveSettings(btn){const _v=id=>{const e=document.getElementById(id);return e?e.value.trim():''};const _ck=id=>{const e=document.getElementById(id);return e?e.checked:undefined};const _old=btn?btn.textContent:'';if(btn){btn.disabled=true;btn.textContent='儲存中…'}try{const _oa=_v('openaiKey'),_gm=_v('geminiKey');const _payload={secretaryId:document.getElementById('secretaryId')?_v('secretaryId'):undefined,overdueHours:document.getElementById('overdueHours')?_v('overdueHours'):undefined,morningDutyPush:_ck('morningDutyPush'),intakeMorningPush:_ck('intakeMorningPush'),birthdayPush:_ck('birthdayPush')};if(_v('lineToken'))_payload.lineToken=_v('lineToken');if(_v('lineSecret'))_payload.lineSecret=_v('lineSecret');if(_gm)_payload.geminiKey=_gm;if(_oa)_payload.openaiKey=_oa;const d=await post('/api/settings',_payload);await refreshTab('settings');alert('✅ 設定已儲存'+(_oa?'，OpenAI 金鑰已存入':d&&d.openaiSet?'（OpenAI 金鑰之前已儲存）':'')+(_gm?'，Gemini 金鑰已存入':''))}catch(e){if(btn){btn.disabled=false;btn.textContent=_old}alert('儲存失敗：'+e.message)}}
async function birthdayImport(){const box=document.getElementById('birthdayImportBox');try{const d=await post('/api/birthday-import',{text:document.getElementById('birthdayPaste').value});box.innerHTML='<p class="birthday-import-result">匯入完成：新增 '+d.added+' 人、更新 '+d.updated+' 人，目前共 '+d.total+' 人有生日資料。</p>'+(d.errors&&d.errors.length?'<p class="birthday-import-error">以下沒匯入，請修正後再貼一次：<br>'+d.errors.map(e=>'第'+e.line+'行「'+esc(e.text)+'」'+esc(e.reason)).join('<br>')+'</p>':'');setTimeout(()=>refreshTab('settings'),600)}catch(e){alert(e.message)}}
async function birthdaySave(btn){const row=btn.closest('.birthday-row'),input=row.querySelector('.birthday-input'),v=input.value.trim();try{const d=await post('/api/birthday-set',{name:btn.dataset.name,birthday:v});input.value=d.birthday?Number(d.birthday.slice(0,2))+'/'+Number(d.birthday.slice(3)):'';row.dataset.filled=d.birthday?'1':'0';const st=row.querySelector('.birthday-status');if(st)st.textContent=d.birthday?'已填':'未填';const rows=[...document.querySelectorAll('.birthday-row')],count=document.getElementById('birthdayCount');if(count)count.textContent=rows.filter(r=>r.dataset.filled==='1').length+' / '+rows.length+' 人已填';btn.textContent=d.birthday?'已存 ✓':'已清除 ✓';setTimeout(()=>btn.textContent='儲存',1500)}catch(e){alert(e.message)}}
function birthdayFilter(){const q=(document.getElementById('birthdaySearch')?.value||'').trim();document.querySelectorAll('.birthday-row').forEach(r=>r.style.display=(!q||r.dataset.name.includes(q))?'grid':'none')}
async function lineTest(){try{await post('/api/line-test',{});alert('測試通知已送出')}catch(e){alert(e.message)}}

// ---------- labels ----------
async function printUnprinted(){window.print();
  if(window._unprintedCodes&&window._unprintedCodes.length){try{await post('/api/qr-printed',{codes:window._unprintedCodes,printed:true});setTimeout(()=>labelsPage(),800)}catch(e){}}}
async function reprintSelected(){const codes=[...document.querySelectorAll('.reprint:checked')].map(x=>x.value);
  if(!codes.length){alert('請先勾選要補印的物件');return}
  if(!confirm('這些 QR 之前印過，確定要補印 '+codes.length+' 張？'))return;
  try{await post('/api/qr-printed',{codes,printed:false});await labelsPage();setTimeout(()=>printUnprinted(),600)}catch(e){alert(e.message)}}
async function resetPrinted(){if(!confirm('確定全部改回未列印？'))return;
  try{await post('/api/qr-printed',{codes:window._printedCodes,printed:false});labelsPage()}catch(e){alert(e.message)}}
async function bookPage(){
  const d=await api('/api/public-list');
  app.innerHTML=`<div class="card"><h2>弘天團隊 鑰匙預約</h2>
  <p style="font-weight:800;font-size:19px">出門前先查鑰匙在不在店內、哪個時段有人預約，避免白跑。</p>
  <input id="bq" placeholder="搜尋地址 / 編號 / 承辦人" oninput="filterBook()"></div>
  <div id="bookList">${d.properties.map(p=>`<div class="card book-card" data-agent="${esc(p.agent)}" data-store="${esc(p.store||'吉安和平')}" data-text="${esc(p.code+p.address+p.agent)}">
  <h3>${esc(p.code)} ${p.expired?'<span class="badge over">委託過期</span>':p.keyOut?'<span class="badge out">鑰匙已借出</span>':p.keyInStore?'<span class="badge ok">鑰匙在店內</span>':'<span class="badge over">鑰匙未在店內</span>'}</h3>
  <p>${esc(p.address)}<br>承辦人：${esc(p.agent)}</p>
  ${(p.reservations||[]).map(r=>`<p style="font-weight:800;color:#b26a00">📅 已預約：${esc(r.when)} ${esc(r.by)}</p>`).join('')}
  <button onclick="toggleBook('${esc(p.code)}')">預約帶看</button>
  <div id="book_${esc(p.code)}" style="display:none">
  <label>姓名</label><input id="bn_${esc(p.code)}"><label>電話</label><input id="bp_${esc(p.code)}" inputmode="tel">
  <label>店名</label><input id="bs_${esc(p.code)}"><label>預約時間（例：明天上午10點）</label><input id="bw_${esc(p.code)}">
  <button onclick="submitBook('${esc(p.code)}')">送出預約</button></div></div>`).join('')||'<div class="card">目前沒有可預約物件。</div>'}</div>`;
}
function filterBook(){const q=document.getElementById('bq').value;
  document.querySelectorAll('.book-card').forEach(c=>c.style.display=c.dataset.text.includes(q)?'':'none')}
function toggleBook(code){const b=document.getElementById('book_'+code);b.style.display=b.style.display==='none'?'block':'none'}
async function submitBook(code){try{await post('/api/public-reserve',{code,
  name:document.getElementById('bn_'+code).value.trim(),phone:document.getElementById('bp_'+code).value.trim(),
  store:document.getElementById('bs_'+code).value.trim(),when:document.getElementById('bw_'+code).value.trim()});
  alert('預約完成，秘書與承辦已收到通知');bookPage()}catch(e){alert(e.message)}}
async function labelsPage(){
  if(!token){app.innerHTML='<div class="card">請先回首頁登入</div>';return}
  const s=await api('/api/state');
  const unprinted=s.properties.filter(p=>!p.qrPrinted),printed=s.properties.filter(p=>p.qrPrinted);
  const card=(p,i)=>`<div class="label-card"><div id="qr${i}"></div><div class="code">${esc(p.code)}</div><div class="addr">${esc(p.address)}</div><div class="agent">承辦人：${esc(p.agent)}</div></div>`;
  app.innerHTML=`<div class="no-print"><button onclick="printUnprinted()">🖨️ 列印未列印的 QR（${unprinted.length} 張）</button>
  <button class="ghost" onclick="location.href='/'">回鑰匙櫃</button>
  <p style="font-weight:800;font-size:19px">未列印 ${unprinted.length} 張、已列印 ${printed.length} 張。列印後會自動標記已列印，下次不會重複。</p></div>
  <h3 class="no-print">未列印（${unprinted.length}）</h3>
  <div class="label-sheet" id="sheetUnprinted">${unprinted.map((p,i)=>card(p,i)).join('')||'<p>全部都列印過了。</p>'}</div>
  <div class="no-print"><h3>已列印（${printed.length}）</h3>
  <p style="font-weight:800;font-size:19px">遺失要補印：勾選要補印的，再按補印。</p>
  <div class="label-sheet">${printed.map((p,i)=>`<label style="display:block"><input type="checkbox" class="reprint" value="${esc(p.code)}" style="width:26px;height:26px"> 補印${card(p,unprinted.length+i)}</label>`).join('')||'<p>尚無。</p>'}</div>
  ${printed.length?`<button onclick="reprintSelected()">🖨️ 補印勾選的</button>
  <button class="ghost" onclick="resetPrinted()">全部改回未列印</button>`:''}</div>`;
  window._unprintedCodes=unprinted.map(p=>p.code);window._printedCodes=printed.map(p=>p.code);
  [...unprinted,...printed].forEach((p,i)=>{const el=document.getElementById('qr'+i);if(el&&window.QRCode)new QRCode(el,
    {text:location.origin+'/borrow/'+encodeURIComponent(p.code),width:110,height:110})});
}

const path=location.pathname;
if(path.startsWith('/borrow/')){try{borrowPage(decodeURIComponent(path.slice(8)))}catch(e){borrowPage(path.slice(8))}}
else if(path==='/labels')labelsPage();
else if(path==='/counter')counterPage();
else home();
async function counterPage(){
document.body.classList.add('sub-view','borrow-view','counter-view');
localStorage.removeItem('counterStore');let d;try{d=await api('/api/public-list')}catch(e){app.innerHTML='<div class="card"><h2>櫃檯載入失敗</h2><p>'+esc(e.message)+'</p><button onclick="counterPage()">重新載入</button></div>';return}const props=d.properties||[];
app.innerHTML=`<div class="card"><h1 style="text-align:center;font-size:30px;white-space:nowrap">🔑 弘天鑰匙櫃檯</h1><p style="text-align:center;font-size:20px;font-weight:900;margin:4px 0 12px">吉安和平・重劃和平 兩店全部物件</p>
<button id="voiceBtn" style="width:100%;padding:26px;font-size:26px;font-weight:900;border-radius:18px;background:#f97316;color:#fff;border:none">🎤 點一下說地址</button>
<p style="text-align:center">說出地址自動搜尋，或打字：</p>
<input id="cq" placeholder="🔍 搜尋地址或編號" style="font-size:20px;padding:16px">
<div id="clist" style="display:grid;grid-template-columns:1fr;gap:10px;margin-top:14px"></div></div>`;
function render(q){const _nq=String(q||'').replace(/之/g,'-');const list=q?props.filter(p=>String(p.address||'').replace(/之/g,'-').includes(_nq)||String(p.code||'').includes(q)||String(p.agent||'').includes(q.replace('借',''))).slice(0,20):[];
document.getElementById('clist').innerHTML=list.map(p=>`<button onclick="location.href='/borrow/${encodeURIComponent(p.code)}'" style="padding:18px;font-size:18px;font-weight:800;text-align:left;border-radius:14px">${esc(p.address)}<br><span style="color:#475569;font-size:16px">${esc(p.store||'')}・承辦 ${esc(p.agent||'未填')}・${esc(p.code||'')}</span><br><span style="color:${p.keyOut?'#dc2626':'#16a34a'}">${p.keyOut?'🔑 已借出':'🔑 在店內'}</span></button>`).join('')||(q?'<p>查無物件</p>':'<p style="grid-column:1/-1;text-align:center">說地址或打字搜尋</p>')}
render('');
document.getElementById('cq').oninput=e=>render(e.target.value.trim());
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
document.getElementById('voiceBtn').onclick=()=>{if(!SR){alert('這個瀏覽器不支援語音，請打字搜尋');return}
const r=new SR();r.lang='zh-TW';document.getElementById('voiceBtn').textContent='🎤 正在聽…請說地址';r.onerror=e=>{alert('語音錯誤：'+e.error);document.getElementById('voiceBtn').textContent='🎤 點一下說地址'};r.onend=()=>{document.getElementById('voiceBtn').textContent='🎤 點一下說地址'};r.onresult=e=>{const t=e.results[0][0].transcript.replace(/[，。\s]/g,'');document.getElementById('cq').value=t;render(t)};r.start()};}


async function home(keep){try{await homeInner(keep)}catch(e){if(/權限不足|請先登入/.test(e.message||'')){localStorage.removeItem('token');token='';homeInner(keep)}else app.innerHTML='<div class="card"><h3>載入出錯</h3><p>'+esc(e.message||e)+'</p><button onclick="location.reload()">重新整理</button></div>'}}

async function restoreTrash(code){await post('/api/trash-restore',{code});alert('已還原');home(true)}
async function mergeDup(keep,drop){if(!confirm('把 '+drop+' 合併到 '+keep+'？'))return;await post('/api/merge-duplicate',{keep,drop});alert('已合併');home(true)}
async function downloadBackup(){const r=await fetch('/api/backup-download',{headers:{Authorization:'Bearer '+localStorage.getItem('token')}});if(!r.ok)return alert('下載失敗');const b=await r.blob();const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='hongtian-backup.json';a.click()}

async function createSuperPin(){try{await post('/api/super-pin',{pin:document.getElementById('newSuperPinOnce').value});superAdminSet=true;localStorage.setItem('superAdminSet','1');alert('👑 完整管理員 PIN 已建立。請登出後用新 PIN 登入，就能看到賀成交圖；目前這組 PIN 是管理員。');home(true)}catch(e){alert(e.message)}}
async function changePin(){try{await post('/api/change-pin',{currentPin:curPin.value,newSuperPin:document.getElementById('newSuperPin')?document.getElementById('newSuperPin').value:'',newAdminPin:newAdminPin.value,newStaffPin:newStaffPin.value});alert('PIN 已重設，請用新 PIN 重新登入');localStorage.clear();location.reload()}catch(e){alert(e.message)}}

async function batchExpired(action){const agent=document.getElementById('expAgentSel')?document.getElementById('expAgentSel').value:'';let to='';if(action==='transfer'){to=prompt('轉給哪位承辦？');if(!to)return}if(!confirm('確定批次處理'+(agent?'「'+agent+'」的':'全部')+'已過期物件？'))return;const d=await post('/api/batch-expired',{action,agent,to});alert('已處理 '+d.n+' 件');home(true)}
async function transferAgent(){if(!confirm('把「'+trFrom.value+'」的物件全部轉給「'+(trTo.value||'秘書代管')+'」？'))return;const d=await post('/api/transfer-agent',{from:trFrom.value,to:trTo.value});alert('已轉移 '+d.n+' 件');home(true)}

async function deleteAgent(){const from=document.getElementById('trFrom').value;if(!from)return alert('先選原承辦');let b=document.getElementById('delConfirm');if(!b){b=document.createElement('div');b.id='delConfirm';document.getElementById('trFrom').closest('.card').appendChild(b)}b.innerHTML='<p><b>確定移除 '+esc(from)+' 的全部物件資料？（進回收桶30天）</b></p><button class="danger" id="delYes">確定移除</button>';document.getElementById('delYes').onclick=async()=>{const r=await api('/api/delete-agent',{method:'POST',body:JSON.stringify({from})});alert('已移除 '+r.n+' 件');home()}}

function orgList(k){window._org=k;const ag=document.getElementById('orgAgent').value;const list=window._state.properties.filter(p=>{const e=p.commissionEnd&&new Date(p.commissionEnd+'T23:59:59+08:00')<Date.now();const ok=k==='valid'?['委託中','已延期'].includes(p.status)&&!e:k==='expired'?['委託中','已延期'].includes(p.status)&&e:k==='closed'?['委託結束','屋主不賣'].includes(p.status):p.status==='已成交';return ok&&(!ag||p.agent===ag)});document.getElementById('orgBox').innerHTML='<p><b>'+list.length+' 件</b></p>'+list.slice(0,100).map(p=>'<p>'+esc(p.code)+' '+esc(p.address)+'（承辦 '+esc(p.agent)+'）</p>').join('')+(list.length>100?'<p>先顯示100件</p>':'')}

async function bulkUpload(){const files=[...document.getElementById('bulkFiles').files];if(!files.length)return alert('先選檔案');
let ok=0;const miss=[];
for(const f of files){const m=f.name.match(/^([A-Za-z]{2}\d+)[_\- ]?(謄本|地籍圖|成果圖|建物成果圖|租約|照片)?/);
if(!m){miss.push(f.name);continue}
const code=m[1].toUpperCase();let kind=m[2]||'照片';if(kind==='成果圖')kind='建物成果圖';if(kind==='租約')kind='國有承租租約';
try{const data=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(f)});
const img=await new Promise(res=>{const im=new Image();im.onload=()=>{const cv=document.createElement('canvas');const sc=Math.min(1,3000/im.width);cv.width=im.width*sc;cv.height=im.height*sc;cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);res(cv.toDataURL('image/jpeg',0.92))};im.onerror=()=>res(data);im.src=data});
if(kind==='照片')await post('/api/property-photo',{code,image:img});else await post('/api/property-doc',{code,kind,image:img});ok++}catch(e){miss.push(f.name)}}
document.getElementById('bulkBox').innerHTML='<p><b>成功 '+ok+' 張</b>'+(miss.length?'<br>失敗 '+miss.length+' 張：<br>'+miss.slice(0,20).map(esc).join('<br>'):'')+'</p>'}

async function markValid(){const codes=document.getElementById('validCodes').value.split(/\s+/).filter(Boolean);const r=await api('/api/mark-valid',{method:'POST',body:JSON.stringify({codes})});document.getElementById('validBox').innerHTML='<p><b>有效 '+r.valid+' 件，改解約 '+r.closed+' 件，總數 '+r.total+'</b></p>'}

async function dutyAutoPreview(){const inp=document.getElementById('dutyAutoMonth');let month=inp&&inp.value;if(!month){const now=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Taipei'}));now.setMonth(now.getMonth()+(window._dutyOff||0));month=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');if(inp)inp.value=month}
const box=document.getElementById('dutyAutoBox');box.innerHTML='<p style="font-weight:900">排班中…</p>';
try{const r=await post('/api/duty-auto-month',{month,mode:'preview'});window._dutyPlan=r;
const exist=r.existingDays['吉安和平']+r.existingDays['重劃和平'];
box.innerHTML='<p style="font-weight:900;font-size:18px">👀 '+esc(r.month)+' 預覽（尚未儲存）'+(exist?'⚠️ 這個月已有班表：吉安和平 '+r.existingDays['吉安和平']+' 天、重劃和平 '+r.existingDays['重劃和平']+' 天，儲存會覆蓋':'')+'</p>'
+['吉安和平','重劃和平'].map(store=>{const cs=Object.entries(r.counts[store]).sort((x,y)=>y[1]-x[1]);return '<h4>🏠 '+store+'（'+r.poolSizes[store]+'人輪值，每人 '+cs[cs.length-1][1]+'–'+cs[0][1]+' 次）</h4><p>'+cs.map(([n,c])=>esc(n)+' '+c+'次').join('、')+'</p><div style="max-height:300px;overflow:auto;border:1px solid #ccc;border-radius:10px;padding:8px">'+Object.entries(r.plan[store]).map(([ds,v])=>'<div style="font-size:17px;padding:2px 0"><b>'+ds.slice(5)+'</b> 早班 '+esc(v[0])+'／晚班 '+esc(v[1])+'</div>').join('')+'</div>'}).join('')
+'<div style="display:flex;gap:8px;margin-top:10px"><button class="ghost" style="flex:1;font-size:19px" onclick="dutyAutoPreview()">🔄 重新隨機</button><button style="flex:1;font-size:19px" onclick="dutyAutoApply()">✅ 確認儲存</button></div><p>儲存後仍可點月曆任一天手動修改。</p>'}
catch(e){box.innerHTML='<p style="color:#c00;font-weight:900">'+esc(e.message)+'</p>'}}
async function dutyAutoApply(){const r=window._dutyPlan;if(!r)return alert('先產生預覽');
const exist=r.existingDays['吉安和平']+r.existingDays['重劃和平'];
if(exist&&!confirm(r.month+' 已有班表（吉安和平 '+r.existingDays['吉安和平']+' 天、重劃和平 '+r.existingDays['重劃和平']+' 天），確定覆蓋儲存？'))return;
try{const d=await post('/api/duty-auto-month',{month:r.month,mode:'apply',plan:r.plan,overwrite:!!exist});
const now=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Taipei'}));const [yy,mm2]=r.month.split('-').map(Number);window._dutyOff=(yy-now.getFullYear())*12+(mm2-1-now.getMonth());
alert('✅ 已儲存 '+r.month+' 自動排班（兩店共 '+d.n+' 天）');window._dutyPlan=null;home(true);goPage('duty')}
catch(e){alert(e.message)}}

function isTaipeiSpecial(p){return p.taipeiSpecial||/^(臺北市|台北市)/.test(String(p.address||'').trim())}
function isPresaleMaster(p){if(p.presaleMaster)return true;const t=String(p.address||'');return t.includes('【')&&((t.match(/棟/g)||[]).length>=2||(t.match(/【/g)||[]).length>=2)}
const NO_MATCH_CODES=['AG1873257','AA1070088','AA1031798','AA1031784','AA1095870'];function noWebsite(p){return NO_MATCH_CODES.includes(p.code)||isTaipeiSpecial(p)||isPresaleMaster(p)}
const TRANSFER_AGENTS=[];
function anomalyCats(s){const props=(s&&s.properties)||[];const valid=props.filter(p=>['委託中','已延期'].includes(p.status));const now=Date.now();const roster=["唐嘉萍","何怡珍","唐語茜","陳子茜","林紫羚","瞿君容","鄭志偉","許耕豪","何佳蓉","彭康治","彭穎蓁","沈慕凡","洪傑紳","唐嘉萍","邱廉芳","盧姿妙","古家銘","葉蕙菱","戴淑萍","王靜雪","黎杭菊","黃進財","周靖富","洪慈君","邱慧玲","林煥鈞","羅毅展","彭曉君","温珞廷","錢宜邦","陳詩羽","林瑋倢","馮郁涵","陳姸妤","黃玥靜","賴柏元","陳姸邑","楊居龍","彭穎蓁","鍾元迪","余立夫","林億盈","高銘謙","彭康政","羅建櫻","周麗娟","李麗華","李建明","楊耀華","許琳","吳福隆","林宣瑤","郭逢英","游貴宏","張秀娟","彭康治","張美姝","鍾嘉祐","陳芊卉","韓叢任","彭勝銀","賴偉鴻","楊士寬","游立銘","林佳樺"];
const cats=[
['missingUrl','🔗 一般缺網址（台北特區／預售總表不計）',valid.filter(p=>!p.url&&!noWebsite(p)&&!TRANSFER_AGENTS.includes(p.agent))],
['dup','👯 同地址重複物件',(()=>{const byCode={};valid.forEach(p=>byCode[p.code]=p);const out=[];((s&&s.duplicates)||[]).forEach(d=>d.codes.forEach(c=>{if(byCode[c])out.push(byCode[c])}));return out})()],
['expiredValid','⏰ 委託已到期但狀態還是委託中／已延期',valid.filter(p=>p.commissionEnd&&new Date(p.commissionEnd+'T23:59:59+08:00')<now)],
['noEnd','📅 缺委託到期日',valid.filter(p=>!p.commissionEnd)],
['badCode','🔢 物件編號格式異常（非 AA/AG/BA/BG/PA/PG＋數字）',valid.filter(p=>!/^(AA|AG|BA|BG|PA|PG)\d{6,}$/i.test(String(p.code||'').trim()))],
['badAgent','👤 承辦不在名單（或未填）',valid.filter(p=>!roster.includes(String(p.agent||'').trim().replace(/溫/g,'温')))],
['noPrice','💰 缺委託價格',valid.filter(p=>!p.price)],
['noAddr','🏠 缺地址',valid.filter(p=>!String(p.address||'').trim())],
['badUrl','🌐 網址格式異常（非永慶 house 連結）',valid.filter(p=>p.url&&!/yungching\.com\.tw\/house\/\d+/.test(p.url))]];
return cats.filter(c=>c[2].length).map(c=>({key:c[0],label:c[1],list:c[2]}))}
function warnHtml(s){const cats=anomalyCats(s);window._warnCats=cats;window._warnFiltered={};window._warnShown={};if(!cats.length)return '<p style="font-weight:900;color:#0a7d4f">✅ 有誤提醒：目前沒有發現異常</p>';const total=cats.reduce((x,c)=>x+c.list.length,0);
const guide={missingUrl:'先一鍵比對網址；仍缺的複製編號逐筆補。',dup:'同地址多筆不要亂刪，先確認哪筆有效。',expiredValid:'確認延期或改委託結束，避免繼續外借。',noEnd:'補委託到期日，提醒才會準。',badCode:'核對永慶編號格式，避免配不到網址。',badAgent:'轉給現任承辦或補正確姓名。',noPrice:'補委託價格，配案與議價才準。',noAddr:'補完整地址到號。',badUrl:'改成永慶 house 物件連結。'};
const agentCounts={};cats.forEach(c=>c.list.forEach(p=>{const a=p.agent||'未填';agentCounts[a]=(agentCounts[a]||0)+1}));const topAgents=Object.entries(agentCounts).sort((a,b)=>b[1]-a[1]).slice(0,8);
return '<div class="warn-box" style="border:3px solid #c00;border-radius:14px;padding:12px;margin-top:12px;background:#fff5f5"><h4 style="color:#c00;margin:4px 0">⚠️ 有誤提醒：'+cats.length+' 類、共 '+total+' 件次</h4>'
+'<p style="font-weight:800;color:#7f1d1d">先處理件數多的承辦：'+topAgents.map(([a,n])=>esc(a)+' '+n+'件次').join('、')+'</p>'
+'<input type="search" placeholder="搜尋異常清單：編號／地址／承辦" oninput="warnFilter(this.value)" style="width:100%;box-sizing:border-box;margin:8px 0">'
+cats.map(c=>{window._warnFiltered[c.key]=c.list;window._warnShown[c.key]=50;const by={};c.list.forEach(p=>by[p.agent||'未填']=(by[p.agent||'未填']||0)+1);const top=Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,5);
return '<button class="ghost warn-toggle" type="button" onclick="toggleWarnCat(\''+c.key+'\')">'+esc(c.label)+'：'+c.list.length+' 件</button>'
+'<div id="warn-'+c.key+'" style="display:none"><p style="font-weight:800;color:#7f1d1d">'+esc(guide[c.key]||'逐筆確認後修正。')+'<br>承辦分布：'+top.map(([a,n])=>esc(a)+' '+n).join('、')+'</p><button class="ghost small" onclick="copyWarnCodes(\''+c.key+'\')">📋 複製這類全部編號</button><div id="warn-list-'+c.key+'"></div></div>'}).join('')+'</div><script>setTimeout(()=>{(window._warnCats||[]).forEach(c=>{const box=document.getElementById(\'warn-\'+c.key);if(box){const listBox=document.getElementById(\'warn-list-\'+c.key);}})},0)<\/script>'}
function missCat(c){const ag=document.getElementById('orgAgent').value;let list=window._state.properties.filter(p=>['委託中','已延期'].includes(p.status)&&!p.url&&(!ag||p.agent===ag));if(c==='general')list=list.filter(p=>!noWebsite(p)&&!TRANSFER_AGENTS.includes(p.agent));if(c==='transfer')list=list.filter(p=>TRANSFER_AGENTS.includes(p.agent));if(c==='taipei')list=list.filter(isTaipeiSpecial);if(c==='presale')list=list.filter(isPresaleMaster);if(c==='ji')list=list.filter(p=>p.store==='吉安和平');if(c==='chong')list=list.filter(p=>p.store==='重劃和平');const by={};list.forEach(p=>by[p.agent]=(by[p.agent]||0)+1);document.getElementById('missBox').innerHTML='<div class="anomaly-list-head"><b>'+list.length+' 件</b>'+(ag?'<span>'+esc(ag)+'</span>':'')+'</div>'+anomalyDistribution(by)+'<div class="anomaly-list">'+list.slice(0,500).map(p=>anomalyRow(p)).join('')+'</div>'+(list.length>500?'<p class="anomaly-more">先顯示前 500 件，處理後重新整理往下看</p>':'')}
function missList(k){const ag=document.getElementById('orgAgent').value;const list=window._state.properties.filter(p=>['委託中','已延期'].includes(p.status)&&(ag?p.agent===ag:!TRANSFER_AGENTS.includes(p.agent))&&(k==='url'?!p.url&&!noWebsite(p):k==='photo'?!(p.photos&&p.photos.length)&&!p.photo:!(p.docs&&p.docs['謄本'])));const by={};list.forEach(p=>by[p.agent||'未填']=(by[p.agent||'未填']||0)+1);document.getElementById('missBox').innerHTML='<div class="anomaly-list-head"><b>'+list.length+' 件</b>'+(ag?'<span>'+esc(ag)+'</span>':'<span>已排除台北特區＋預售總表</span>')+'</div>'+anomalyDistribution(by)+'<div class="anomaly-list">'+list.slice(0,500).map(p=>anomalyRow(p)).join('')+'</div>'+(list.length>500?'<p class="anomaly-more">先顯示前 500 件，處理後重新整理往下看</p>':'')}

async function addOrphanKeys(){const t=document.getElementById('orphanBox').value;if(!t.trim())return alert('先填地址，一行一個');const d=await post('/api/orphan-keys',{text:t});if(!d||d.error)return alert((d&&d.error)||'失敗');alert('✅ 新增 '+d.added+' 筆'+(d.matched?'，直接配到物件 '+d.matched+' 筆':'')+(d.dup?'，重複跳過 '+d.dup+' 筆':'')+'，欄位共 '+d.total+' 筆');home(true);}
async function delOrphanKey(id){if(!confirm('刪除這筆無物件鑰匙？'))return;const d=await post('/api/orphan-keys-delete',{id});if(d&&d.ok)home(true);else alert('刪除失敗');}
async function batchFix(){const t=document.getElementById('batchFixBox').value;if(!t.trim())return alert('先貼上要修正的清單');const d=await post('/api/batch-fix',{text:t});if(!d||d.error)return alert((d&&d.error)||'失敗');document.getElementById('batchFixResult').innerHTML='<p style="font-weight:900">✅ 套用 '+d.applied.length+' 筆，有效剩 '+d.valid+' 件，缺網址剩 '+d.missingUrl+' 件</p>'+(d.applied.length?'<p>'+d.applied.map(esc).join('<br>')+'</p>':'')+(d.notFound.length?'<p style="color:#c00;font-weight:900">找不到：'+d.notFound.map(esc).join('、')+'</p>':'')+(d.skipped.length?'<p>看不懂跳過：'+d.skipped.map(esc).join('、')+'</p>':'');document.getElementById('batchFixBox').value='';}

async function rematchUrls(){const d=await post('/api/rematch-urls',{});if(!d||d.error)return alert((d&&d.error)||'失敗');document.getElementById('rematchResult').innerHTML='<p style="font-weight:900">有效 '+d.valid+' 件配到網址 '+d.validMatched+' 件（缺 '+(d.validMissing??(d.valid-d.validMatched))+'，台北特區不計 '+(d.taipeiSpecial||0)+'、預售總表不計 '+(d.presaleMaster||0)+'）；全部 '+d.total+' 件配到 '+d.totalMatched+' 件</p>';}

async function autoMatchUrls(){window._page='org';const el=document.getElementById('rematchResult');try{await post('/api/auto-match-urls',{})}catch(e){if(el)el.innerHTML='<p style="color:#c00;font-weight:900">⚠️ 自動比對啟動失敗：'+esc(e.message)+'</p>';return alert('⚠️ 自動比對啟動失敗：'+e.message)}if(el)el.innerHTML='<p style="font-weight:900">🔗 自動比對中，約幾分鐘，不要關頁面…</p>';let fails=0;const timer=setInterval(async()=>{try{const s=await api('/api/auto-match-urls');fails=0;const el2=document.getElementById('rematchResult');if(el2)el2.innerHTML='<p style="font-weight:900">🔗 '+esc(s.msg||'')+(s.total?'（'+s.done+'/'+s.total+'，已新增 '+s.added+'）':'')+'</p>';if(!s.running){clearInterval(timer);window._autoMatchMsg=s.msg||'';window._page='org';await home(true);const cats=anomalyCats(window._state);const miss=(cats.find(c=>c.key==='missingUrl')||{list:[]}).list.length;if(s.error)alert('⚠️ 自動比對失敗：'+s.error+'\n異常已列在物件清單「有誤提醒」');else if(cats.length)alert('🔗 自動比對完成：新增 '+s.added+' 件\n⚠️ 還有異常 '+cats.length+' 類（一般缺網址 '+miss+' 件），已列在物件清單「有誤提醒」，點開看清單');else alert('✅ 自動比對完成：新增 '+s.added+' 件，沒有發現異常')}}catch(e){if(++fails>=5){clearInterval(timer);alert('⚠️ 自動比對狀態查不到（連線異常），請重新整理到物件清單確認結果')}}},3000);}

async function removeClosed(){if(!confirm('確定移除全部解約、已成交、已過期物件？會移到回收桶保留30天。'))return;const d=await post('/api/remove-closed',{});if(!d||d.error)return alert((d&&d.error)||'失敗');alert('已移除 '+d.removed+' 件，有效剩 '+d.valid+' 件，全部剩 '+d.total+' 件');home(true);}

async function removePresale(){const d=await post('/api/remove-presale',{});if(!d||d.error)return alert((d&&d.error)||'失敗');alert('已移除預售總表 '+d.removed+' 件，有效剩 '+d.valid+' 件');home(true);}

async function editDuty(store,date){const cur=(((window._duty||{})[store])||{})[date];const ids=Array.isArray(cur)?cur:(cur?[cur]:[]);const names=ids.map(id=>String(id).startsWith('name:')?String(id).slice(5):(((window._contacts||[]).find(c=>c.id===id)||{}).name||'')).filter(Boolean);const v=prompt(store+' '+date+' 值班（早班 晚班，空格分開；清空刪除）',names.join(' '));if(v===null)return;try{await post('/api/duty',{store,date,names:v.trim().split(/\s+/).filter(Boolean)});alert('已修改 '+date);home(true);goPage('duty')}catch(e){alert(e.message)}}

function fixSearchList(){const q=String((document.getElementById('fixSearch')||{}).value||'').trim();const ag=(document.getElementById('fixAgent')||{}).value||'';const box=document.getElementById('fixSearchBox');if(!box)return;if(!q&&!ag){box.innerHTML='';return}const list=(window._state.properties||[]).filter(p=>(!ag||p.agent===ag)&&(!q||(p.code+' '+p.address+' '+p.agent).includes(q))).slice(0,50);box.innerHTML=list.length?list.map(p=>'<p><button class="ghost" style="width:100%;text-align:left" onclick="editProperty(\''+esc(p.code)+'\')">'+esc(p.code)+' '+esc(p.address)+'（'+esc(p.agent)+'／'+esc(p.status)+'）點我修正</button></p>').join(''):'<p>查不到</p>'}

// ---------- 進案統計 ----------
const INTAKE_AVATAR_COLORS=['#2563eb','#0891b2','#9333ea','#f97316','#0d9488','#ec4899','#64748b','#16a34a','#1e3a8a','#92400e','#dc2626','#4f46e5'];
function intakeAvatarColor(name){let h=0;for(const ch of String(name))h=(h*31+ch.codePointAt(0))>>>0;return INTAKE_AVATAR_COLORS[h%INTAKE_AVATAR_COLORS.length]}
function intakeStatusOf(count){return count>=2?{label:'✓ 達標',bg:'#22c55e',color:'#fff',bar:'linear-gradient(90deg,#22c55e,#0ea5e9)'}:count>=1?{label:'◎ 接近中',bg:'#f97316',color:'#fff',bar:'linear-gradient(90deg,#fbbf24,#f97316)'}:{label:'! 未達標',bg:'#fee2e2',color:'#dc2626',bar:'linear-gradient(90deg,#f87171,#dc2626)'}}
async function loadIntake(month){const el=document.getElementById('tab-intake');if(!el)return;el.innerHTML='<div class="card"><p>載入進案統計中…</p></div>';
try{window._intakeSt=await api('/api/intake-stats'+(month?'?month='+encodeURIComponent(month):''));renderIntake()}catch(e){el.innerHTML='<div class="card"><p>'+esc(e.message)+'</p></div>'}}
function intakeFilter(inp){const q=inp.value.trim().toLowerCase(),box=inp.closest('.intake-search-box'),rows=box.querySelectorAll('.intake-row');let n=0;rows.forEach(r=>{const hit=!q||r.dataset.search.includes(q);r.style.display=hit?'':'none';if(hit)n++});box.querySelector('.intake-hit').textContent=q?('符合 '+n+' 件'):('共 '+rows.length+' 件');const empty=box.querySelector('.intake-empty');if(empty)empty.style.display=n?'none':''}
function renderIntake(){const el=document.getElementById('tab-intake'),st=window._intakeSt;if(!el||!st)return;
const total=Math.round(st.people.reduce((s,pp)=>s+pp.count,0)*100)/100;
const avg=st.people.length?total/st.people.length:0;
const rate=st.people.length?Math.round(st.summary.met/st.people.length*100):0;
const monthNum=parseInt(st.month.slice(5),10);
const cmp=st.compare||null;
const diffHtml=(diff,unit,dec)=>{const d=Math.round(diff*Math.pow(10,dec))/Math.pow(10,dec);const color=d<0?'#dc2626':'#16a34a';const txt=d>0?'▲ +'+d.toFixed(dec)+' '+unit:d<0?'▼ '+d.toFixed(dec)+' '+unit:'— 持平';return '<span style="color:'+color+'">'+txt+'</span>'};
const pkHtml=(cmp&&st.stores)?'<div style="background:#fff;border:2px solid #dbeafe;border-radius:16px;padding:13px 12px;margin-top:12px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span style="font-size:19px;font-weight:900;color:#0b2a5b">🏆 店別對抗 PK</span><span style="font-size:15px;font-weight:900;color:'+(st.pkLeader==='平手'?'#64748b':'#d97706')+'">'+(st.pkLeader==='平手'?'目前平手':'👑 領先：'+esc(st.pkLeader))+'</span></div>'
+st.stores.map((store,i)=>'<div style="display:flex;align-items:center;gap:8px;margin-top:11px"><div style="flex:0 0 76px;font-size:16px;font-weight:900;color:#0f2a52">'+esc(store.store)+(store.leading?' 👑':'')+'</div><div style="flex:1;background:#e5e7eb;border-radius:999px;height:16px;overflow:hidden"><div style="width:'+store.rate+'%;height:100%;background:'+(i===0?'#0ea5e9':'#f97316')+';border-radius:999px"></div></div><div style="flex:0 0 auto;font-size:14px;font-weight:900;color:'+(i===0?'#0284c7':'#ea580c')+'">達標率 '+store.rate+'%</div></div><div style="text-align:right;font-size:13px;font-weight:800;color:#64748b;margin-top:3px">平均 '+store.avg.toFixed(2)+' 件・達標 '+store.met+'/'+store.people+'人</div>').join('')
+'</div>':'';
const editBox=d=>st.canEdit?'<div style="margin:6px 0 12px"><label>開發人員（逗號分隔，多人平分）</label><input id="intake-dev-'+esc(d.code)+'" value="'+esc((d.developers||[]).join(','))+'"><label style="display:block;margin:6px 0"><input type="checkbox" id="intake-ex-'+esc(d.code)+'" style="width:auto" '+(d.reason&&d.reason.indexOf('管理員標記')===0?'checked':'')+'> 管理員標記不計</label><button onclick="saveIntakeEdit(\''+esc(d.code)+'\')">儲存</button></div>':'';
const searchBox=total=>'<div style="display:flex;align-items:center;gap:10px;margin:12px 0 4px"><input type="search" placeholder="🔍 搜尋地址／物件編號／開發人員" oninput="intakeFilter(this)" style="flex:1;font-size:17px;padding:11px 13px;border:2px solid #bfd4f5;border-radius:12px;box-sizing:border-box;min-width:0"><span class="intake-hit" style="flex:0 0 auto;font-size:15px;font-weight:900;color:#475569">共 '+total+' 件</span></div>';
const personRow=pp=>{const s=intakeStatusOf(pp.count),diff=Math.round((pp.count-2)*100)/100,pct=Math.round(pp.count/2*100);
return '<div style="padding:12px 10px 10px;border-bottom:1px solid #e5e7eb;background:#fff">'
+'<div style="display:grid;grid-template-columns:11% 34% 18% 17% 20%;align-items:center;box-sizing:border-box">'
+'<div><span style="display:inline-block;min-width:26px;text-align:center;padding:3px 2px;border-radius:7px;font-size:17px;font-weight:900;box-sizing:border-box;background:'+(pp.rank===1?'#fde68a':pp.rank===2?'#e5e7eb':pp.rank===3?'#fed7aa':'transparent')+';color:#334155">'+pp.rank+'</span></div>'
+'<div style="display:flex;align-items:center;gap:7px;min-width:0"><span style="flex:0 0 36px;width:36px;height:36px;border-radius:50%;background:'+intakeAvatarColor(pp.name)+';color:#fff;display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:900">'+esc(pp.name.slice(0,1))+'</span><span style="font-size:18px;font-weight:900;color:#0f2a52;word-break:break-all;line-height:1.25">'+esc(pp.name)+'</span></div>'
+'<div style="text-align:center;font-size:20px;font-weight:900;color:#0f2a52">'+pp.count.toFixed(2)+'<span style="font-size:14px;font-weight:700;color:#64748b"> 件</span></div>'
+'<div style="text-align:center;font-size:15px;font-weight:900;color:'+(diff>=0?'#16a34a':'#dc2626')+'">'+(diff>=0?'▲ +':'▼ ')+diff.toFixed(2)+'</div>'
+'<div style="text-align:center"><span style="display:inline-block;padding:5px 4px;border-radius:999px;font-size:13px;font-weight:900;background:'+s.bg+';color:'+s.color+';white-space:nowrap">'+s.label+'</span></div>'
+'</div>'
+'<div style="display:flex;align-items:center;gap:10px;margin-top:9px"><div style="flex:1;background:#e5e7eb;border-radius:999px;height:11px;overflow:hidden"><div style="width:'+Math.min(100,pct)+'%;height:100%;background:'+s.bar+';border-radius:999px"></div></div><div style="flex:0 0 auto;font-size:14px;font-weight:700;color:#475569">目標 2 件・'+pct+'%</div></div>'
+'</div>'};
const storeSection=store=>{const list=st.people.filter(pp=>pp.store===store).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'zh-Hant')).map((pp,i)=>({...pp,rank:i+1}));
const met=list.filter(pp=>pp.count>=2).length;
return '<div style="background:#0a2a5e;color:#fff;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;gap:10px"><span style="font-size:23px;font-weight:900">🏠 '+store+'</span><span style="font-size:16px;font-weight:800;color:#bfdbfe">'+list.length+' 人・達標 '+met+' 人</span></div>'
+'<div style="background:#123a73;color:#fff;display:grid;grid-template-columns:11% 34% 18% 17% 20%;padding:11px 10px;font-size:16px;font-weight:900;box-sizing:border-box"><div>排名</div><div>姓名</div><div style="text-align:center">件數</div><div style="text-align:center">差多少</div><div style="text-align:center">狀態</div></div>'
+(list.map(personRow).join('')||'<p style="padding:18px;font-weight:800">此店尚無名單。</p>')};
el.innerHTML=
'<div style="border-radius:24px;overflow:hidden;box-shadow:0 18px 40px rgba(11,42,91,.22);background:#fff;margin:16px 0">'
+'<div style="background:linear-gradient(120deg,#061f47,#0a2a5e 55%,#11458f);color:#fff;padding:20px 18px 18px"><div style="display:flex;align-items:center;gap:12px"><div style="background:#fff;color:#0b2a5b;border-radius:12px;padding:7px 10px;font-size:24px;font-weight:900;line-height:1">弘天</div><div><div style="font-size:15px;letter-spacing:3px;font-weight:700">HONGTIAN</div><div style="font-size:19px;font-weight:900">進案管理系統</div></div></div></div>'
+'<div style="padding:18px 14px 14px;background:linear-gradient(180deg,#f4f8ff,#fff)">'
+'<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0;font-size:32px;font-weight:900;color:#0b2a5b">'+monthNum+'月進案統計</h3><span style="background:#dbeafe;color:#1d4ed8;border-radius:999px;padding:5px 12px;font-size:16px;font-weight:900">📅 1-15 號</span></div>'
+'<p style="margin:8px 0 0;font-size:16px;color:#475569;font-weight:700">統計期間：'+esc(st.period)+'・統計日期 '+esc(st.statDate)+'（每天自動即時計算）</p>'
+'<div style="display:flex;align-items:center;gap:10px;margin-top:10px"><label style="font-weight:900;color:#0b2a5b">月份</label><input type="month" id="intakeMonth" value="'+esc(st.month)+'" onchange="loadIntake(this.value)" style="width:auto;flex:1;min-width:0;max-width:100%"></div>'
+'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:9px;margin-top:14px">'
+'<div style="background:#e8f1fe;border-radius:16px;padding:13px 11px;box-sizing:border-box"><div style="font-size:15px;font-weight:900;color:#1d4ed8">▦ 全公司總件數</div><div style="font-size:27px;font-weight:900;color:#0b2a5b;line-height:1.3">'+total.toFixed(2)+'<span style="font-size:16px"> 件</span></div><div style="font-size:14px;font-weight:800;color:#2563eb">計入 '+st.summary.counted+' 件・排除 '+st.summary.excluded+' 件</div>'+(cmp?'<div style="font-size:13px;font-weight:900;margin-top:3px">較上月同期 '+diffHtml(cmp.totalDiff,'件',2)+'</div>':'')+'</div>'
+'<div style="background:#dcfce7;border-radius:16px;padding:13px 11px;box-sizing:border-box"><div style="font-size:15px;font-weight:900;color:#15803d">👤 已達標人數</div><div style="font-size:27px;font-weight:900;color:#0b2a5b;line-height:1.3">'+st.summary.met+'<span style="font-size:16px"> 人 / '+st.people.length+'人</span></div><div style="font-size:14px;font-weight:800;color:#16a34a">達標率 '+rate+'%</div>'+(cmp?'<div style="font-size:13px;font-weight:900;margin-top:3px">較上月 '+diffHtml(cmp.metDiff,'人',0)+'・達標率 '+diffHtml(cmp.rateDiff,'%',0)+'</div>':'')+'</div>'
+'<div style="background:#ffedd5;border-radius:16px;padding:13px 11px;box-sizing:border-box"><div style="font-size:15px;font-weight:900;color:#ea580c">📊 平均件數</div><div style="font-size:27px;font-weight:900;color:#0b2a5b;line-height:1.3">'+avg.toFixed(2)+'<span style="font-size:16px"> 件</span></div><div style="font-size:14px;font-weight:800;color:#ea580c">目標 2 件 / 人</div>'+(cmp?'<div style="font-size:13px;font-weight:900;margin-top:3px">較上月同期 '+diffHtml(cmp.avgDiff,'件',2)+'</div>':'')+'</div>'
+'</div>'
+pkHtml
+'</div>'
+storeSection('吉安和平')+storeSection('重劃和平')+[...new Set(st.people.map(pp=>pp.store))].filter(x=>x!=='吉安和平'&&x!=='重劃和平').map(storeSection).join('')
+'<div style="padding:14px;background:#eef4ff;color:#334155;font-size:15px;font-weight:700;line-height:1.7">ⓘ 差多少 = 本期件數 − 目標 2 件<br>狀態：達標 ≥2件｜接近中 ≥1件｜未達標 &lt;1件<br>規則：重複件不算、37投資客/建商不算、多人開發平分總和=1（2人0.5/0.5、3人0.34/0.33/0.33）。</div>'
+'</div>'
+'<details class="card" style="padding:0;overflow:hidden" ontoggle="this.querySelector(\'.intake-arrow\').textContent=this.open?\'▲\':\'▼\'"><summary style="list-style:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:16px;font-size:19px;font-weight:900;color:#0b2a5b;background:#eef4ff;border:2px solid #bfd4f5;border-radius:14px;cursor:pointer;user-select:none"><span>📋 計入明細（'+st.detail.length+' 件）</span><span class="intake-arrow" style="flex:0 0 auto;background:#0b2a5b;color:#fff;border-radius:999px;width:34px;height:34px;display:flex;align-items:center;justify-content:center;font-size:16px">▼</span></summary><div class="intake-search-box" style="padding:6px 16px 14px">'+searchBox(st.detail.length)+(st.detail.map(d=>'<div class="intake-row" data-search="'+esc((d.code+' '+d.address+' '+(d.developers||[]).join(' ')+' '+(d.store||'')).toLowerCase())+'"><p style="margin:8px 0"><b>'+esc(d.start)+'</b> '+esc(d.code)+' '+esc(d.address)+'（'+esc(d.store)+'）<br>開發：'+d.developers.map((n,i)=>esc(n)+' '+d.shares[i].toFixed(2)).join('、')+'</p>'+editBox(d)+'</div>').join('')||'<p>本月1-15號尚無計入案件。</p>')+'<p class="intake-empty" style="display:none;font-weight:800;color:#64748b">查無符合案件，清空搜尋可恢復全部。</p></div></details>'
+'<details class="card" style="padding:0;overflow:hidden" ontoggle="this.querySelector(\'.intake-arrow\').textContent=this.open?\'▲\':\'▼\'"><summary style="list-style:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:16px;font-size:19px;font-weight:900;color:#991b1b;background:#fef2f2;border:2px solid #fecaca;border-radius:14px;cursor:pointer;user-select:none"><span>🚫 排除清單（'+st.excluded.length+' 件）</span><span class="intake-arrow" style="flex:0 0 auto;background:#dc2626;color:#fff;border-radius:999px;width:34px;height:34px;display:flex;align-items:center;justify-content:center;font-size:16px">▼</span></summary><div class="intake-search-box" style="padding:6px 16px 14px">'+searchBox(st.excluded.length)+(st.excluded.map(d=>'<div class="intake-row" data-search="'+esc((d.code+' '+d.address+' '+(d.developers||[]).join(' ')+' '+(d.agent||'')+' '+(d.reason||'')).toLowerCase())+'"><p style="margin:8px 0"><b>'+esc(d.start)+'</b> '+esc(d.code)+' '+esc(d.address)+'<br>原因：'+esc(d.reason)+'<br>開發：'+esc((d.developers||[]).join('、')||d.agent||'未填')+'</p>'+editBox(d)+'</div>').join('')||'<p>無排除案件。</p>')+'<p class="intake-empty" style="display:none;font-weight:800;color:#64748b">查無符合案件，清空搜尋可恢復全部。</p></div></details>'}
async function saveIntakeEdit(code){try{await post('/api/intake-edit',{code,developers:document.getElementById('intake-dev-'+code).value,exclude:document.getElementById('intake-ex-'+code).checked});alert('已儲存，統計已更新');loadIntake(document.getElementById('intakeMonth')?.value)}catch(e){alert(e.message)}}

// ---------- 團隊連結點餐 ----------
async function loadFood(){const el=document.getElementById('tab-food');if(!el)return;el.innerHTML='<div class="card"><p>載入點餐中…</p></div>';
try{const d=await api('/api/food-orders');window._foodOrders=d.orders||[];renderFood()}
catch(e){el.innerHTML='<div class="card"><p style="font-weight:900;color:#c00">'+esc(e.message)+'</p></div>'}}
function foodModeLabel(m){return{self:'自己點',modify:'修改自己品項',proxy:'替同事代點','proxy-modify':'代點修改'}[m]||'自己點'}
function foodOrderCard(o){const isDrink=o.kind==='drink';const isSet=o.kind==='set';const statRows=o.groupTotals||[];const rows=statRows.map(x=>'<div style="display:flex;justify-content:space-between;gap:8px;font-size:20px;font-weight:900;padding:8px 2px;border-bottom:2px dashed #e2e8f0"><span style="flex:1">'+esc(x.label||x.name)+'</span><span style="color:#2563eb">x'+x.qty+'</span><span style="color:#be185d">$'+x.amount+'</span></div>').join('');
const people=(o.entries||[]).map(e=>'<div style="border:1px solid #dbe4f0;border-radius:12px;padding:10px 12px;margin:8px 0;background:#f8fbff;font-size:18px"><b>'+esc(e.name)+'</b>'+(e.store?'（'+esc(e.store)+'）':'')+(e.by&&e.by!==e.name?' <span class="badge">👥 '+esc(e.by)+' 代點</span>':'')+' <span class="badge ok">'+foodModeLabel(e.mode)+'</span>：'+e.lines.map(l=>esc(l.label||l.name)+(l.qty>1?' x'+l.qty:'')).join('、')+'　<b style="color:#be185d">$'+e.total+'</b>'+(e.note?'<br>📝 '+esc(e.note):'')+'<br><small style="color:#64748b">送單 '+new Date(e.at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+(e.updatedAt&&e.updatedAt!==e.at?'・最後修改 '+new Date(e.updatedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):'')+'</small></div>').join('');
const logRows=(o.log||[]).slice().reverse().slice(0,80).map(l=>'<div style="padding:8px 2px;border-bottom:1px dashed #e2e8f0;font-size:17px;line-height:1.5"><b>'+new Date(l.at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+'</b>　<b>'+esc(l.operator||'')+'</b>　<span class="badge ok">'+esc(l.action)+'</span>'+(l.target?' 對象：<b>'+esc(l.target)+'</b>':'')+'<br><span style="color:#475569">'+esc(l.detail||'')+'</span></div>').join('');
const cardHtml='<div class="card"><h3 style="font-size:26px;margin:0 0 6px">'+(isDrink?'🧋':isSet?'🥩':'🍱')+' '+esc(o.shop)+' <span class="badge ok">'+(isDrink?'飲料':isSet?'牛排套餐':'便當')+'・'+o.items.length+'項'+(o.sections&&o.sections.length?'・'+esc(o.sections.join('/')):'')+'</span> '+'<span class="badge '+(o.status==='closed'?'over':'ok')+'">'+(o.status==='closed'?'已結單':'點餐中')+'</span></h3>'
+'<p style="font-weight:800;margin:4px 0">'+(o.deadline?'⏰ 截止：'+esc(o.deadline)+'　':'')+'已點 '+o.peopleCount+' 人・'+o.totalQty+' '+(isDrink?'杯':'份')+'・總計 <b style="color:#be185d;font-size:22px">$'+o.grandTotal+'</b></p>'
+(o.status==='open'?'<label>點餐連結（複製貼到 LINE 群組）</label><input readonly value="'+esc(o.url)+'" onclick="this.select()" style="font-size:17px"><div style="display:flex;gap:8px;margin-top:8px"><button style="flex:1;font-size:20px" onclick="copyFoodLink(\''+o.id+'\')">📋 複製連結</button><button class="ghost" style="flex:1;font-size:20px" onclick="loadFood()">🔄 重新整理統計</button><button class="danger" style="flex:1;font-size:20px" onclick="closeFood(\''+o.id+'\')">🔒 結單</button></div>':'')
+'<h4 style="font-size:20px;margin:14px 0 4px">'+(isDrink?'品項＋甜度冰塊加料統計（同口味合併）':isSet?'套餐分段統計（沙拉/前菜/主菜/飲料甜冰/甜點）':'品項統計')+'</h4>'+(rows||'<p>還沒有人點餐。</p>')
+'<details style="margin-top:14px"><summary style="font-size:20px;font-weight:900;cursor:pointer">👥 誰點什麼（'+((o.entries||[]).length)+' 人，點開看）</summary>'+(people||'<p>尚無。</p>')+'</details>'
+'<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button class="ghost" style="flex:1;min-width:200px;font-size:19px" data-path="/api/food-order/'+esc(o.id)+'/log.csv" data-file="點餐操作紀錄_'+esc(o.shop)+'.csv" onclick="downloadFoodCsv(this.dataset.path,this.dataset.file)">⬇️ 匯出操作紀錄 CSV</button><button class="ghost" style="flex:1;min-width:200px;font-size:19px" data-path="/api/food-order/'+esc(o.id)+'/detail.csv" data-file="點餐明細_'+esc(o.shop)+'.csv" onclick="downloadFoodCsv(this.dataset.path,this.dataset.file)">⬇️ 匯出明細 CSV（含合併統計）</button></div>'
+'<details style="margin-top:14px"><summary style="font-size:20px;font-weight:900;cursor:pointer">📜 操作紀錄（'+((o.log||[]).length)+' 筆，點開看）</summary><p style="font-weight:800;color:#64748b">開單、自己點、修改品項、替同事代點、代點修改、結單，每一項都有紀錄；修改會記原品項 → 新品項。</p>'+(logRows||'<p>尚無操作紀錄（舊單在新版上線前的操作沒有紀錄）。</p>')+'</details></div>';
if(o.status==='closed'){const d=new Date(o.closedAt||o.createdAt);const dateStr=isNaN(d)?'':d.toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'numeric',day:'numeric'});return '<details class="card" style="padding:14px 18px"><summary style="font-size:22px;font-weight:900;cursor:pointer;list-style:none">'+(isDrink?'🧋':isSet?'🥩':'🍱')+' '+esc(o.shop)+' <span class="badge over">已結單</span> <span style="color:#64748b;font-size:18px">'+dateStr+'</span></summary><div style="margin-top:12px">'+cardHtml+'</div></details>'}
return cardHtml}
function foodModeSwitch(mode){window._foodMode=mode;
const isImg=mode==='image';
document.getElementById('foodPanelText').style.display=isImg?'none':'block';
document.getElementById('foodPanelImage').style.display=isImg?'block':'none';
const bt=document.getElementById('foodTabText'),bi=document.getElementById('foodTabImage');
bt.classList.toggle('active',!isImg);bi.classList.toggle('active',isImg);
bt.setAttribute('aria-selected',String(!isImg));bi.setAttribute('aria-selected',String(isImg))}
function foodCommonFields(prefix){return '<div class="food-grid"><div><label class="food-label">店名</label><input id="'+prefix+'Shop" placeholder="例：阿婆便當"></div>'
+'<div><label class="food-label">截止時間 <small>可不填</small></label><input id="'+prefix+'Deadline" placeholder="例：今天 11:30"></div></div>'
+'<label class="food-label">類型</label><select id="'+prefix+'Kind" onchange="foodKindChange(\''+prefix+'\')"><option value="auto">自動分析</option><option value="set">牛排套餐（沙拉／前菜／主菜／飲料／甜點）</option><option value="drink">飲料店（甜度／冰塊／加料）</option><option value="food">便當／一般餐點</option></select>'}
function foodToppingsBox(prefix){return '<div id="'+prefix+'TopBox"><label class="food-label">加料 <small>一行一項，可改</small></label><textarea id="'+prefix+'Toppings" rows="4">珍珠 10&#10;椰果 10&#10;布丁 15&#10;仙草 10&#10;蘆薈 15&#10;粉粿 10&#10;奶蓋 20&#10;燕麥 15</textarea></div>'}
function renderFood(){const el=document.getElementById('tab-food');if(!el)return;const orders=window._foodOrders||[];
el.innerHTML='<div class="card food-open"><div class="food-head"><div class="food-title">團隊點餐</div></div><div class="food-body">'
+'<div class="food-tabs" role="tablist"><button id="foodTabText" class="food-tab active" role="tab" aria-selected="true" onclick="foodModeSwitch(\'text\')">文字菜單</button><button id="foodTabImage" class="food-tab" role="tab" aria-selected="false" onclick="foodModeSwitch(\'image\')">圖片菜單</button></div>'
// 文字菜單介面
+'<div id="foodPanelText" class="food-panel">'
+foodCommonFields('foodText')
+'<label class="food-label">菜單 <small>一行一項：品名 價格</small></label><textarea id="foodTextMenu" rows="9" placeholder="雞腿飯 120&#10;排骨飯 110&#10;珍珠奶茶 60"></textarea>'
+'<button class="food-analyze" onclick="analyzeFoodMenu(\'foodText\')">自動分析分段</button><div id="foodTextAnalyze"></div>'
+foodToppingsBox('foodText')
+'<button class="food-create" onclick="createFood(\'foodText\')">開單產生連結</button></div>'
// 圖片菜單介面
+'<div id="foodPanelImage" class="food-panel" style="display:none">'
+foodCommonFields('foodImg')
+'<input id="foodMenuImg" type="file" accept="image/*" multiple onchange="ocrFoodMenu()" style="display:none">'
+'<button class="food-drop" onclick="document.getElementById(\'foodMenuImg\').click()"><span class="food-drop-icon">📷</span><b>上傳菜單照片</b><small>最多 3 張・自動辨識品項與價格</small></button>'
+'<div id="foodImgPreview" class="food-preview"></div>'
+'<div id="foodOcrMsg" class="food-ocr-msg"></div>'
+'<div id="foodImgResult" style="display:none"><label class="food-label">辨識結果 <small>檢查品名價格，可直接改</small></label><textarea id="foodImgMenu" rows="9"></textarea>'
+'<button class="food-analyze" onclick="analyzeFoodMenu(\'foodImg\')">重新分析分段</button><div id="foodImgAnalyze"></div>'
+foodToppingsBox('foodImg')
+'<button class="food-create" onclick="createFood(\'foodImg\')">開單產生連結</button></div>'
+'<button class="food-export" onclick="downloadFoodCsv(\'/api/food-orders/log.csv\',\'點餐操作紀錄_全部.csv\')">⬇️ 匯出全部點餐操作紀錄 CSV</button>'
+'<div id="foodMsg"></div></div></div>'
+(orders.length?orders.map(foodOrderCard).join(''):'<div class="card"><p>尚無點餐單，先在上面開一張。</p></div>');
foodModeSwitch(window._foodMode||'text')}
function foodKindChange(prefix){const k=document.getElementById(prefix+'Kind').value;document.getElementById(prefix+'TopBox').style.display=(k==='drink'||k==='auto')?'block':'none';const m=document.getElementById(prefix+'Menu');if(m&&prefix==='foodText')m.placeholder=k==='drink'?'珍珠奶茶 60\n四季春青茶 35\n冬瓜檸檬 50':k==='set'?'【沙拉】\n凱薩沙拉 0\n【前菜】\n蒜香麵包 0\n【主菜】\n菲力牛排 680\n【飲料】\n紅茶 0\n【甜點】\n起司蛋糕 0':'雞腿飯 120\n排骨飯 110'}
function foodImgDataUrl(file){return new Promise((res,rej)=>{const img=new Image();const url=URL.createObjectURL(file);img.onload=()=>{try{const max=1800;const sc=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*sc);c.height=Math.round(img.height*sc);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);res(c.toDataURL('image/jpeg',0.85))}catch(e){rej(e)}};img.onerror=rej;img.src=url})}
async function ocrFoodMenu(){const inp=document.getElementById('foodMenuImg');const msg=document.getElementById('foodOcrMsg');const files=[...(inp.files||[])].slice(0,3);if(!files.length)return;
document.getElementById('foodImgPreview').innerHTML=files.map(f=>'<img src="'+URL.createObjectURL(f)+'" alt="菜單照片">').join('');
msg.textContent='辨識中，請稍等…（'+files.length+' 張）';
try{const images=[];for(const f of files)images.push(await foodImgDataUrl(f));
const d=await post('/api/food-order/ocr',{images});
if(d.shop&&!document.getElementById('foodImgShop').value.trim())document.getElementById('foodImgShop').value=d.shop;
document.getElementById('foodImgMenu').value=d.menuText;
if(d.toppings&&d.toppings.length)document.getElementById('foodImgToppings').value=d.toppings.map(t=>t.name+' '+t.price).join('\n');
document.getElementById('foodImgResult').style.display='block';
msg.innerHTML='辨識完成：共 '+d.items.length+' 項，'+esc(d.summary||'')+'。檢查下面品名價格，沒問題按「開單產生連結」。';
await analyzeFoodMenu('foodImg')}
catch(e){msg.innerHTML='<span style="color:#c00">⚠️ '+esc(e.message)+'（可改用上面「✏️ 文字菜單」貼文字）</span>'}}
async function analyzeFoodMenu(prefix){const menuText=document.getElementById(prefix+'Menu').value;const box=document.getElementById(prefix+'Analyze');
if(!menuText.trim()){alert(prefix==='foodImg'?'先上傳菜單圖片分析':'先把菜單貼上來');return}
try{const d=await post('/api/food-order/analyze',{menuText});const kindName=d.kind==='set'?'牛排套餐':d.kind==='drink'?'飲料店':'便當';
box.innerHTML='<div class="food-result"><span class="food-pill">● '+kindName+'・共 '+d.items.length+' 項</span><br>'+esc(d.summary||'無分段')+(d.sawSweetIce?'<br>飲料甜度／冰塊：有':'')+(d.warnings&&d.warnings.length?'<br><span style="color:#b45309">⚠️ '+d.warnings.map(esc).join('；')+'</span>':'')+'<br><span style="color:#64748b">分段不對就改菜單標題（例【主菜】）再分析一次；沒問題直接按開單產生連結。</span></div>'}
catch(e){alert(e.message)}}
async function createFood(prefix){const shop=document.getElementById(prefix+'Shop').value.trim();const menuText=document.getElementById(prefix+'Menu').value;
if(!shop){alert('請填店名');return}if(!menuText.trim()){alert(prefix==='foodImg'?'先上傳菜單圖片分析':'請填菜單，一行一項：雞腿飯 120');return}
try{const kind=document.getElementById(prefix+'Kind').value;const d=await post('/api/food-order/create',{shop,kind,toppingsText:document.getElementById(prefix+'Toppings').value,deadline:document.getElementById(prefix+'Deadline').value.trim(),menuText});
await loadFood();const ok=await copyTextFallback('🍱 '+d.order.shop+' 點餐連結'+(d.order.deadline?'（截止 '+d.order.deadline+'）':'')+'\n'+d.order.url+'\n點進去選名字送出就好（套餐每段選一項、飲料選甜冰），不用在群組打字。');
alert(ok?'開單好了！連結已複製，貼到 LINE 群組就可以。':'開單好了！連結在下面卡片裡，複製貼到 LINE 群組。')}
catch(e){alert(e.message)}}
async function copyFoodLink(id){const o=(window._foodOrders||[]).find(x=>x.id===id);if(!o)return;
const ok=await copyTextFallback('🍱 '+o.shop+' 點餐連結'+(o.deadline?'（截止 '+o.deadline+'）':'')+'\n'+o.url+'\n點進去選名字送出就好（套餐每段選一項、飲料選甜冰），不用在群組打字。');
if(ok)alert('已複製，貼到 LINE 群組就可以。')}
async function downloadFoodCsv(path,filename){try{const r=await fetch(path,{headers:{Authorization:'Bearer '+token}});
if(!r.ok){alert('匯出失敗，請重新登入後再試');return}
const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}catch(e){alert('匯出失敗：'+e.message)}}
async function closeFood(id){if(!confirm('確定結單？結單後大家就不能再點了。'))return;
try{await post('/api/food-order/close',{id});await loadFood();alert('已結單，群組打「點餐統計」可以看統計圖。')}catch(e){alert(e.message)}}


// ---------- 賀成交圖一鍵生成 ----------
function dealStoreOptions(sel){const opts=[['吉安和平','永慶吉安和平店'],['重劃和平','永慶重劃和平店'],['custom','其他店（自訂）']];
return opts.map(o=>'<option value="'+o[0]+'"'+(sel===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')}
function dealStoreField(prefix,label,sel,custom){return '<label class="food-label">'+label+'</label>'
+'<select id="'+prefix+'Store" onchange="dealStoreChange(\''+prefix+'\')">'+dealStoreOptions(sel)+'</select>'
+'<input id="'+prefix+'StoreCustom" placeholder="自訂店名，例：永慶鳳林店" value="'+esc(custom||'')+'" style="display:'+(sel==='custom'?'block':'none')+'">'}
function dealStoreChange(prefix){const v=document.getElementById(prefix+'Store').value;
document.getElementById(prefix+'StoreCustom').style.display=v==='custom'?'block':'none'}
function dealStoreValue(prefix){const v=document.getElementById(prefix+'Store').value;
return v==='custom'?document.getElementById(prefix+'StoreCustom').value.trim():v}
function renderDeal(){const el=document.getElementById('tab-deal');if(!el||!isSuper())return;
let saved={};try{saved=JSON.parse(localStorage.getItem('dealFields')||'{}')}catch(e){}
el.innerHTML='<div class="card food-open"><div class="food-head"><div class="food-title">賀成交圖</div></div><div class="food-body">'
+'<p style="margin:0 0 6px;font-weight:700;color:#55555e;line-height:1.7">上傳成交照片，填好欄位按一鍵生成：AI 整張生成紅金賀成交圖，生成後系統會把原圖中央（站著的人＋正中間代書）合成回去，臉是原圖、不靠 AI 重畫；職稱直接寫在姓名後面（例：葉蕙菱經理），會小字同行顯示；現場有客人就把左右客人漫畫化，現場沒客人可隨機補卡通客人，每次生成都不一樣。左上角永慶 logo，開發店／行銷店欄位可變動，底部彩帶寫標的物。</p>'
+'<input id="dealPhoto" type="file" accept="image/*" onchange="dealPhotoPick()" style="display:none">'
+'<button class="food-drop" onclick="document.getElementById(\'dealPhoto\').click()"><span class="food-drop-icon">📷</span><b>上傳成交照片</b><small>站著＋中間代書保持原樣・客人可漫畫化或隨機補上</small></button>'
+'<div id="dealPreview" class="food-preview"></div>'
+'<label class="food-label">標的物 <small>底部彩帶大字</small></label><input id="dealTarget" placeholder="例：鳳林店住" value="'+esc(saved.target||'')+'">'
+dealStoreField('dealDev','開發店',saved.devStore||'吉安和平',saved.devStoreCustom)
+'<label class="food-label">開發業務 <small>一位一行，可多人</small></label><textarea id="dealDevNames" rows="2" placeholder="例：葉蕙菱經理&#10;邱慧玲">'+esc(saved.devNames||'')+'</textarea>'
+dealStoreField('dealSale','行銷店',saved.saleStore||'吉安和平',saved.saleStoreCustom)
+'<label class="food-label">行銷業務 <small>一位一行，可多人</small></label><textarea id="dealSaleNames" rows="2" placeholder="例：羅傑&#10;彭穎蓁">'+esc(saved.saleNames||'')+'</textarea>'
+'<label class="food-label">顯示欄位</label><select id="dealMode">'
+'<option value="both"'+(saved.mode==='both'||!saved.mode?' selected':'')+'>開發＋行銷都顯示</option>'
+'<option value="dev"'+(saved.mode==='dev'?' selected':'')+'>只顯示開發</option>'
+'<option value="sale"'+(saved.mode==='sale'?' selected':'')+'>只顯示行銷</option></select>'
+'<label class="food-label">客人模式</label><select id="dealGuestMode">'
+'<option value="present"'+(saved.guestMode==='present'||!saved.guestMode?' selected':'')+'>現場有客人（左右客人漫畫化）</option>'
+'<option value="absent"'+(saved.guestMode==='absent'?' selected':'')+'>現場沒客人（隨機補卡通客人，每次不同）</option></select>'
+'<button class="food-create" id="dealGenBtn" onclick="generateDeal(true)">🎉 一鍵生成成交圖</button>'
+'<button class="food-export" onclick="generateDeal(false)">先預覽版面（不漫畫化、不補客人）</button>'
+'<div id="dealMsg" class="food-ocr-msg"></div>'
+'<div id="dealResult"></div>'
+'</div></div>'}
function dealPhotoPick(){const inp=document.getElementById('dealPhoto');const f=(inp.files||[])[0];if(!f)return;
window._dealFile=f;
document.getElementById('dealPreview').innerHTML='<img src="'+URL.createObjectURL(f)+'" alt="成交照片" style="width:100%;max-height:320px">';
document.getElementById('dealMsg').textContent='照片已選好，填完欄位按「一鍵生成成交圖」。'}
async function generateDeal(cartoonize){const msg=document.getElementById('dealMsg');const btn=document.getElementById('dealGenBtn');
if(!window._dealFile){alert('先上傳成交照片');return}
const target=document.getElementById('dealTarget').value.trim();
if(!target){alert('請填標的物（底部彩帶大字）');return}
const fields={target,devStore:dealStoreValue('dealDev'),saleStore:dealStoreValue('dealSale'),
devNames:document.getElementById('dealDevNames').value,saleNames:document.getElementById('dealSaleNames').value,
mode:document.getElementById('dealMode').value,guestMode:document.getElementById('dealGuestMode').value,cartoonize};
try{localStorage.setItem('dealFields',JSON.stringify({target,devStore:document.getElementById('dealDevStore').value,devStoreCustom:document.getElementById('dealDevStoreCustom').value,saleStore:document.getElementById('dealSaleStore').value,saleStoreCustom:document.getElementById('dealSaleStoreCustom').value,devNames:fields.devNames,saleNames:fields.saleNames,mode:fields.mode,guestMode:fields.guestMode}))}catch(e){}
btn.disabled=true;btn.textContent=cartoonize?'AI 整張生成中，約需 1 分鐘…':'預覽產生中…';
msg.textContent=cartoonize?(fields.guestMode==='absent'?'AI 整張生成紅金成交圖中，正在隨機補左右卡通客人，站著的人和代書保持原樣，請稍等，不要關閉畫面…':'AI 整張生成紅金成交圖中，站著的人和代書保持原樣，請稍等，不要關閉畫面…'):'套版預覽中…';
try{const image=await foodImgDataUrl(window._dealFile);
const d=await post('/api/deal-image/generate',{...fields,image});
window._dealImage=d.image;window._dealTarget=target;
document.getElementById('dealResult').innerHTML='<img id="dealResultImg" src="'+d.image+'" alt="賀成交圖" style="width:100%;border-radius:16px;border:1px solid #ececf0;margin-top:14px;-webkit-touch-callout:default;touch-action:auto">'
+'<p style="font-weight:900;color:#b91c1c;background:#fef2f2;border:2px solid #fecaca;border-radius:14px;padding:12px 14px;line-height:1.7;margin:12px 0 0">📱 iPhone 存圖：直接「長按上面這張圖」→ 選「加入照片／儲存影像」，就會存進相簿。</p>'
+'<button class="food-create" onclick="saveDealToPhotos()">📱 存到相簿／分享成交圖</button>'
+'<button class="food-export" onclick="downloadDeal()">⬇️ 下載成交圖（電腦用）</button>'
+'<p style="font-weight:700;color:#55555e;line-height:1.7;margin:12px 0 0">'+(d.cartoonized?'AI 生成好了，站著的人和代書已用原圖合成回來；確認名字、職稱小字同行和標的物逐字正確，就可以下載發出。字有錯改欄位再生成一次就好。':'這是預覽版面，只查欄位；確認沒問題後，按「一鍵生成成交圖」AI 整張生成。')+'</p>';
msg.textContent=d.cartoonized?'生成好了！':'預覽好了。';
document.getElementById('dealResult').scrollIntoView({behavior:'smooth'})}
catch(e){msg.innerHTML='<span style="color:#c00">⚠️ '+esc(e.message)+'</span>'}
btn.disabled=false;btn.textContent='🎉 一鍵生成成交圖'}
function dealImageBlob(){const s=window._dealImage||'';const m=s.match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
if(!m)return null;const type=m[1]||'image/png';
if(m[2]){const bin=atob(m[3]);const bytes=new Uint8Array(bin.length);
for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);return new Blob([bytes],{type})}
return new Blob([decodeURIComponent(m[3])],{type})}
function dealFileName(){return '賀成交_'+String(window._dealTarget||'成交圖').replace(/[\\/:*?"<>|]/g,'')+'.png'}
async function saveDealToPhotos(){if(!window._dealImage)return;
const blob=dealImageBlob();if(!blob){alert('圖片還沒生成好，請重新生成一次。');return}
const file=new File([blob],dealFileName(),{type:blob.type||'image/png'});
// iOS Safari 不支援 data: 下載，優先用系統分享面板存到相簿
if(navigator.canShare&&navigator.canShare({files:[file]})){
try{await navigator.share({files:[file],title:dealFileName()});return}
catch(e){if(e&&e.name==='AbortError')return}}
// 分享不可用：開 blob 圖頁，讓使用者長按存圖
const url=URL.createObjectURL(blob);const w=window.open(url,'_blank');
if(!w){const img=document.getElementById('dealResultImg');
if(img)img.scrollIntoView({behavior:'smooth',block:'center'});
alert('請直接長按上面的成交圖，選「加入照片／儲存影像」存進相簿。')}
setTimeout(()=>URL.revokeObjectURL(url),60000)}
function downloadDeal(){if(!window._dealImage)return;
const isIOS=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
if(isIOS){saveDealToPhotos();return}
const blob=dealImageBlob();const a=document.createElement('a');
a.href=blob?URL.createObjectURL(blob):window._dealImage;
a.download=dealFileName();document.body.appendChild(a);a.click();a.remove();
if(blob)setTimeout(()=>URL.revokeObjectURL(a.href),4000)}

// ---------- 議價分析 ----------
function analyzeNegotiation(input){
  const roundTo=(v,step)=>Math.round(v/step)*step, pct=v=>Math.round(v*10)/10;
  const ask=Number(input.ask),offer=Number(input.offer),ping=Number(input.ping),marketPerPing=Number(input.marketPerPing);
  const days=Number(input.days||0),priceCuts=Number(input.priceCuts||0);
  if(!(ask>0&&offer>0&&ping>0&&marketPerPing>0))throw new Error('開價、出價、坪數、實價均坪都要大於 0');
  const marketTotal=marketPerPing*ping,askPerPing=ask/ping,offerPerPing=offer/ping;
  const gap=ask-offer,gapPct=gap/ask*100,offerVsMarketPct=(offer/marketTotal-1)*100,askVsMarketPct=(ask/marketTotal-1)*100,midpoint=(ask+offer)/2;
  let targetLow,targetHigh;
  if(ask>marketTotal*1.03){targetLow=marketTotal*0.98;targetHigh=Math.min(ask*0.94,marketTotal*1.03)}
  else{targetLow=ask*0.95;targetHigh=ask*0.99}
  targetLow=roundTo(targetLow,10);targetHigh=Math.max(targetLow,roundTo(targetHigh,10));
  const targetMid=(targetLow+targetHigh)/2;
  let steps=[];
  if(offer<targetLow){steps=[0.35,0.7,1].map(f=>roundTo(offer+(targetMid-offer)*f,5));steps=[...new Set(steps)].filter(v=>v>offer)}
  const sellerCounter=offer<ask?roundTo(ask-gap*0.3,5):ask;
  let flexScore=0;if(days>=90)flexScore+=2;else if(days>=60)flexScore+=1;if(priceCuts>=1)flexScore+=1;if(askVsMarketPct>=10)flexScore+=1;
  const flexibility=flexScore>=3?'高':flexScore>=2?'中高':flexScore>=1?'中':'低';
  let lamp,verdict;
  if(offerVsMarketPct<=-12||gapPct>=25){lamp='red';verdict='出價太低・容易被直接拒絕'}
  else if(offerVsMarketPct<=-5){lamp='orange';verdict='偏低・有機會談'}
  else if(offerVsMarketPct<=3){lamp='green';verdict='接近行情・成交機會高'}
  else{lamp='blue';verdict='高於行情・小心買貴'}
  const r=0.022/12,n=360,monthlyPerWan=10000*r/(1-Math.pow(1+r,-n));
  const monthlyDiffToTarget=Math.round((targetMid-offer)*0.8*monthlyPerWan);
  const reasons=[
    '出價每坪 '+offerPerPing.toFixed(1)+' 萬，'+(offerVsMarketPct<0?'低於':'高於')+'實價均坪 '+marketPerPing+' 萬約 '+Math.abs(pct(offerVsMarketPct))+'%',
    '開價每坪 '+askPerPing.toFixed(1)+' 萬，'+(askVsMarketPct<0?'低於':'高於')+'行情約 '+Math.abs(pct(askVsMarketPct))+'%',
    days?'委託 '+days+' 天'+(priceCuts?'、已降價 '+priceCuts+' 次':'')+'，屋主讓步空間'+flexibility:'屋主讓步空間'+flexibility];
  if(midpoint>targetHigh)reasons.push('直接對半是 '+roundTo(midpoint,5)+' 萬，高於建議上限，不要被對半帶著走');
  const scripts={
    toSeller:'客人出 '+offer+' 萬，離行情估 '+roundTo(marketTotal,1)+' 萬還有距離；我先幫您守住 '+sellerCounter+' 萬這一口，看客人能不能往 '+targetLow+' 萬以上靠。',
    toBuyer:steps.length?'屋主開 '+ask+' 萬，我們先守 '+offer+' 萬；要加就分段加 '+steps.join(' → ')+' 萬，不要一次跳到最高，最高先抓 '+targetHigh+' 萬。':'這個出價已接近行情，先守住 '+offer+' 萬，不要主動再加。'};
  return{ask,offer,ping,marketPerPing,days,priceCuts,marketTotal:roundTo(marketTotal,1),askPerPing:pct(askPerPing),offerPerPing:pct(offerPerPing),gap,gapPct:pct(gapPct),offerVsMarketPct:pct(offerVsMarketPct),askVsMarketPct:pct(askVsMarketPct),midpoint:roundTo(midpoint,5),targetLow,targetMid,targetHigh,steps,sellerCounter,flexibility,lamp,verdict,monthlyDiffToTarget,reasons,scripts};
}
function negoNum(v){const n=parseFloat(String(v??'').replace(/[^0-9.]/g,''));return isNaN(n)?'':n}
function renderNegotiation(){const el=document.getElementById('tab-nego');if(!el)return;if(!sharedPin){el.innerHTML='';return}
let saved={};try{saved=JSON.parse(localStorage.getItem('negoFields')||'{}')}catch(e){}
const f=(id,label,ph,val)=>'<label class="food-label">'+label+'</label><input id="'+id+'" type="number" inputmode="decimal" placeholder="'+ph+'" value="'+esc(val??'')+'">';
el.innerHTML='<div class="card food-open"><div class="food-head"><div class="food-title">🤝 議價分析</div></div><div class="food-body">'
+'<p style="margin:0 0 6px;font-weight:700;color:#55555e;line-height:1.7">選物件自動帶開價、建坪、委託天數，再填客人出價和同區實價均坪，算建議成交區間和加價步伐。示意估算，成交前請再核同區實價與屋況。</p>'
+'<label class="food-label">找物件 <small>打編號／地址／承辦人，點了自動帶入</small></label>'
+'<input id="negoSearch" placeholder="例：AA1234567 或 路名" value="'+esc(saved.title||'')+'" oninput="negoSearchList()">'
+'<div id="negoList"></div>'
+f('negoAsk','開價（萬）','例：1280',saved.ask)
+f('negoOffer','客人出價（萬）','例：1050',saved.offer)
+f('negoPing','建坪（坪）','例：38',saved.ping)
+f('negoMarket','同區實價均坪（萬／坪）','例：29.5',saved.marketPerPing)
+f('negoDays','委託天數 <small>業務版判斷讓步空間</small>','例：96',saved.days)
+f('negoCuts','已降價次數','例：1',saved.priceCuts)
+'<label class="food-label">顯示版本</label><select id="negoMode">'
+'<option value="agent"'+(saved.mode!=='customer'?' selected':'')+'>業務版（看得到讓步空間與屋主話術）</option>'
+'<option value="customer"'+(saved.mode==='customer'?' selected':'')+'>客人版（隱藏委託天數、讓步空間、屋主話術）</option></select>'
+'<button class="food-create" onclick="runNegotiation()">🤝 開始分析</button>'
+'<div id="negoResult"></div>'
+'</div></div>';
if(saved.ask&&saved.offer&&saved.ping&&saved.marketPerPing)runNegotiation();}
function negoSearchList(){const q=document.getElementById('negoSearch').value.trim().toLowerCase();const box=document.getElementById('negoList');if(!box)return;
if(!q){box.innerHTML='';return}
const list=((window._state||{}).properties||[]).filter(p=>['委託中','已延期'].includes(p.status)&&((p.code||'')+' '+(p.address||'')+' '+(p.agent||'')).toLowerCase().includes(q)).slice(0,20);
box.innerHTML=list.length?list.map(p=>'<button class="ghost" style="display:block;width:100%;text-align:left;margin:6px 0" onclick="negoPick(\''+esc(p.code)+'\')"><b>'+esc(p.code)+'</b> '+esc(p.address||'')+'<br><small>承辦 '+esc(p.agent||'')+(p.price?'・開價 '+esc(p.price)+' 萬':'')+(p.buildPing?'・建坪 '+esc(p.buildPing):'')+'</small></button>').join(''):'<p style="font-weight:700;color:#55555e">找不到有效物件，可以直接手填下面欄位。</p>'}
function negoPick(code){const p=((window._state||{}).properties||[]).find(x=>x.code===code);if(!p)return;
document.getElementById('negoSearch').value=p.code+' '+p.address;
const ask=negoNum(p.price);if(ask!=='')document.getElementById('negoAsk').value=ask;
const ping=negoNum(p.buildPing);if(ping!=='')document.getElementById('negoPing').value=ping;
if(p.commissionStart){const d=Math.max(0,Math.floor((Date.now()-new Date(p.commissionStart).getTime())/86400e3));if(!isNaN(d))document.getElementById('negoDays').value=d}
document.getElementById('negoList').innerHTML='<p style="font-weight:800;color:#0a7d33">已帶入 '+esc(p.code)+' '+esc(p.address)+'，再填客人出價和實價均坪就可以分析。</p>'}
function runNegotiation(){const g=id=>document.getElementById(id).value;
const input={ask:g('negoAsk'),offer:g('negoOffer'),ping:g('negoPing'),marketPerPing:g('negoMarket'),days:g('negoDays'),priceCuts:g('negoCuts')};
const mode=g('negoMode'),title=g('negoSearch');
try{localStorage.setItem('negoFields',JSON.stringify({...input,mode,title}))}catch(e){}
const box=document.getElementById('negoResult');let a;
try{a=analyzeNegotiation(input)}catch(e){box.innerHTML='<p style="color:#c00;font-weight:900">⚠️ '+esc(e.message)+'</p>';return}
window._nego=a;window._negoMode=mode;
const lampIcon={red:'🔴',orange:'🟠',green:'🟢',blue:'🔵'}[a.lamp];
const lampColor={red:'#c00',orange:'#e8590c',green:'#0a7d33',blue:'#1d4ed8'}[a.lamp];
const reasons=mode==='customer'?a.reasons.filter((_,i)=>i<2):a.reasons;
const lo=Math.min(a.offer,a.targetLow)*0.97,hi=Math.max(a.ask,a.targetHigh)*1.02,pos=v=>Math.max(0,Math.min(100,(v-lo)/(hi-lo)*100));
const bar='<div style="position:relative;height:18px;background:#e9edf3;border-radius:999px;margin:34px 6px 30px">'
+'<div style="position:absolute;left:'+pos(a.targetLow)+'%;width:'+Math.max(2,pos(a.targetHigh)-pos(a.targetLow))+'%;top:0;height:18px;background:#51cf66;border-radius:999px"></div>'
+[['出價',a.offer,'#1d4ed8'],['行情',a.marketTotal,'#e8590c'],['開價',a.ask,'#c00']].map(m=>'<div style="position:absolute;left:'+pos(m[1])+'%;top:-6px;width:4px;height:30px;background:'+m[2]+';border-radius:2px;transform:translateX(-2px)"></div><div style="position:absolute;left:'+pos(m[1])+'%;top:-30px;transform:translateX(-50%);font-size:13px;font-weight:900;color:'+m[2]+';white-space:nowrap">'+m[0]+' '+m[1]+'</div>').join('')
+'<div style="position:absolute;left:50%;top:22px;transform:translateX(-50%);font-size:13px;font-weight:800;color:#0a7d33;white-space:nowrap">建議區間 '+a.targetLow+'–'+a.targetHigh+' 萬</div></div>';
box.innerHTML='<div style="border:3px solid '+lampColor+';border-radius:18px;padding:16px;margin-top:16px;background:#fff">'
+'<div style="font-size:26px;font-weight:900;color:'+lampColor+'">'+lampIcon+' '+esc(a.verdict)+'</div>'
+bar
+'<p style="font-size:20px;font-weight:900;line-height:1.8;margin:8px 0">差距 '+a.gap+' 萬（'+a.gapPct+'%）・行情估 '+a.marketTotal+' 萬<br>建議成交區間 <span style="color:#0a7d33">'+a.targetLow+'–'+a.targetHigh+' 萬</span></p>'
+(a.steps.length?'<p style="font-size:19px;font-weight:800;line-height:1.8">買方三步加價：'+a.steps.join(' → ')+' 萬<br>最高先抓 '+a.targetHigh+' 萬，不要一次到位</p>':'<p style="font-size:19px;font-weight:800">出價已進建議區間，先守住，不要主動再加。</p>')
+(mode==='agent'?'<p style="font-size:19px;font-weight:800;line-height:1.8">屋主第一口回價建議：'+a.sellerCounter+' 萬<br>屋主讓步空間：'+a.flexibility+'</p>':'')
+'<p style="font-size:18px;font-weight:700;line-height:1.8">'+reasons.map(esc).join('<br>')+'</p>'
+(a.monthlyDiffToTarget>0?'<p style="font-weight:700;color:#55555e;line-height:1.7">加到目標中間，房貸月付約多 NT$'+a.monthlyDiffToTarget.toLocaleString()+'／月（貸款8成、30年、利率2.2%試算，僅供溝通）</p>':'')
+'<button class="food-create" onclick="copyNegoScript(\'toBuyer\')">📋 複製對買方話術</button>'
+(mode==='agent'?'<button class="food-export" onclick="copyNegoScript(\'toSeller\')">📋 複製對屋主話術</button>':'')
+'<p style="font-weight:700;color:#888;line-height:1.7;margin:12px 0 0">示意估算，成交前請再核同區實價與屋況，不保證成交價。</p></div>';
box.scrollIntoView({behavior:'smooth'})}
async function copyNegoScript(kind){if(!window._nego)return;const ok=await copyTextFallback(window._nego.scripts[kind]);if(ok)alert('已複製話術。')}


/* ===== 同業物件自動比對 =====
   系統內競品：同鄉鎮＋同類型自動抓，依坪價/坪數/屋齡/格局相似度排序。
   同業物件：系統沒有同業資料庫，可貼上同業物件（一行一間）一起比，不假裝自動抓同業網站。 */
function peerNum(v){const n=parseFloat(String(v??'').replace(/,/g,''));return isFinite(n)?n:0}
function peerIsLand(p){return /農地|建地|土地/.test(String(p.type||'')+String(p.category||''))}
function peerPing(p){const b=peerNum(p.buildPing),l=peerNum(p.landPing);return peerIsLand(p)?(l||b):(b||l)}
function peerPrice(p){return peerNum(p.price)}
function peerPerPing(p){const pg=peerPing(p);return pg>0&&peerPrice(p)>0?peerPrice(p)/pg:0}
function peerTypeGroup(t){t=String(t||'');if(/透天|別墅/.test(t))return '透天別墅';if(/華廈|大樓|公寓/.test(t))return '華廈大樓';if(/店面|店住/.test(t))return '店面店住';if(/農地/.test(t))return '農地';if(/建地|土地/.test(t))return '土地';return t||'其他'}
function peerTown(p){if(p.landTown)return String(p.landTown).trim();const a=String(p.address||'').replace(/^[^縣市]{2,3}[縣市]/,'');const m=a.match(/^(.{2,3}?(?:鄉|鎮|市|區))/);return m?m[1]:''}
function peerDays(p){if(!p.commissionStart)return null;const d=new Date(String(p.commissionStart).slice(0,10)+'T00:00:00+08:00');if(isNaN(d))return null;return Math.max(0,Math.floor((Date.now()-d.getTime())/86400e3))}
function peerRooms(p){const m=String(p.layout||'').match(/(\d+)\s*房/);return m?+m[1]:null}
function peerMedian(arr){const a=arr.filter(x=>x>0).sort((x,y)=>x-y);if(!a.length)return 0;const m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2}
function peerScore(me,p){
  let sc=0;const why=[];
  if(peerTown(me)&&peerTown(me)===peerTown(p)){sc+=40;why.push('同'+peerTown(me))}
  if(peerTypeGroup(me.type)===peerTypeGroup(p.type)){sc+=30;why.push('同類型')}
  if(me.type&&me.type===p.type)sc+=10;
  const ratio=(a,b)=>a>0&&b>0?Math.abs(a-b)/Math.max(a,b):1;
  sc+=Math.max(0,15*(1-ratio(peerPing(me),peerPing(p))*2));
  sc+=Math.max(0,15*(1-ratio(peerPerPing(me),peerPerPing(p))*2));
  const aa=peerNum(me.age),ab=peerNum(p.age);
  if(aa&&ab)sc+=Math.max(0,5-Math.abs(aa-ab)/4);
  const ra=peerRooms(me),rb=peerRooms(p);
  if(ra!=null&&rb!=null)sc+=Math.max(0,5-Math.abs(ra-rb)*2);
  return {sc:Math.round(sc),why:why.join('・')};
}
function peerParseCompetitors(text){
  const out=[];
  for(const raw of String(text||'').split(/\n+/)){
    const line=raw.trim();if(!line)continue;
    const priceM=line.match(/(\d+(?:\.\d+)?)\s*萬/);
    const pingM=line.match(/(\d+(?:\.\d+)?)\s*坪/);
    if(!priceM||!pingM)continue;
    const ageM=line.match(/(?:屋齡\s*)?(\d+(?:\.\d+)?)\s*年/);
    const dayM=line.match(/(?:上架\s*)?(\d+)\s*天/);
    const roomM=line.match(/(\d+)\s*房(?:\d+\s*廳)?(?:\d+\s*衛)?/);
    let name=line.replace(/(\d+(?:\.\d+)?)\s*(萬|坪|年|天)/g,'').replace(/\d+\s*房(\d+\s*廳)?(\d+\s*衛)?/g,'').replace(/[，,、|/]+/g,' ').replace(/\s+/g,' ').trim();
    if(!name)name='同業物件';
    out.push({code:'同業',address:name.slice(0,30),agent:'同業',store:'同業',type:'',price:+priceM[1],buildPing:+pingM[1],landPing:0,age:ageM?+ageM[1]:'',layout:roomM?roomM[0]:'',commissionStart:'',_days:dayM?+dayM[1]:null,_competitor:true});
  }
  return out;
}
function peerCompare(me,all,competitorText){
  const valid=(all||[]).filter(p=>p.code!==me.code&&['委託中','已延期'].includes(p.status)&&peerPrice(p)>0&&peerPing(p)>0);
  let pool=valid.filter(p=>peerTown(p)===peerTown(me)&&peerTown(me)&&peerTypeGroup(p.type)===peerTypeGroup(me.type));
  let scope='同鄉鎮＋同類型';
  if(pool.length<3){pool=valid.filter(p=>peerTypeGroup(p.type)===peerTypeGroup(me.type));scope='同類型（同鄉鎮競品不足，放寬）'}
  if(pool.length<3){pool=valid;scope='全部有效物件（同類型不足，放寬）'}
  const comps=pool.map(p=>({p,...peerScore(me,p)})).sort((a,b)=>b.sc-a.sc).slice(0,8).map(x=>({...x.p,_score:x.sc,_why:x.why}));
  const rivals=peerParseCompetitors(competitorText);
  const others=[...comps,...rivals];
  const med=peerMedian(others.map(peerPerPing));
  const myPP=peerPerPing(me);
  const cheaper=others.filter(p=>peerPerPing(p)<myPP).length;
  const diffPct=med>0?Math.round((myPP/med-1)*1000)/10:0;
  const suggest=med>0?Math.round(med*peerPing(me)):0;
  let verdict='資料不足';
  if(med>0){
    if(diffPct<=-5)verdict='🟢 坪價低於競品中位數，有競爭力';
    else if(diffPct<=5)verdict='🟡 坪價與競品接近，靠屋況與行銷分勝負';
    else if(diffPct<=15)verdict='🟠 坪價高於競品，建議降價或加強賣點';
    else verdict='🔴 坪價明顯高於競品，價格是最大阻力';
  }
  return {scope,comps,rivals,others,median:Math.round(med*10)/10,myPerPing:Math.round(myPP*10)/10,cheaper,total:others.length,diffPct,suggest,suggestLow:Math.round(suggest*0.97),suggestHigh:Math.round(suggest*1.03),verdict};
}
function renderPeer(){
  const el=document.getElementById('tab-peer');if(!el)return;
  if(!sharedPin){el.innerHTML='';return}
  const s=window._state||{properties:[]};
  const valid=s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&peerPrice(p)>0&&peerPing(p)>0);
  const me=valid.find(p=>p.code===window._peerCode)||null;
  el.innerHTML=revCardHtml()+'<div class="card" style="background:#fff;border-radius:20px;padding:20px">'
  +'<h3 style="font-size:26px;margin:0 0 6px">🏘️ 同業物件自動比對</h3>'
  +'<p style="font-weight:700;color:#5b6b82;line-height:1.7;margin:0 0 14px">選一間我們的物件，系統自動抓同鄉鎮、同類型競品比價格／每坪／坪數／屋齡／格局／上架天數。同業物件貼在下面一起比（一行一間）。</p>'
  +'<label style="font-weight:900">搜尋我們的物件（編號／地址／承辦人）</label>'
  +'<input id="peerQ" placeholder="例：吉安、AA1234567、陳姸邑" value="'+esc(window._peerQ||'')+'" oninput="peerSearch(this.value)" style="width:100%;box-sizing:border-box;padding:14px;border:0;border-radius:14px;background:#f2f2f7;font-size:19px;margin:6px 0">'
  +'<div id="peerResults"></div>'
  +(me?'<div style="background:#eef4ff;border:2px solid #2563eb;border-radius:14px;padding:12px 14px;margin:10px 0"><b style="font-size:20px">已選：'+esc(me.code)+' '+esc(me.address||'')+'</b><br><span style="font-weight:800">'+esc(me.type||'')+'・'+peerPrice(me)+'萬・'+peerPing(me)+'坪・每坪 '+(Math.round(peerPerPing(me)*10)/10)+'萬・承辦 '+esc(me.agent||'')+'</span></div>':'<p style="font-weight:800;color:#888">先搜尋並點選一間物件。</p>')
  +'<label style="font-weight:900">同業物件（選填，一行一間）</label>'
  +'<textarea id="peerPaste" rows="4" placeholder="例：信義吉安透天 1250萬 38坪 屋齡12年 4房2廳 上架45天" style="width:100%;box-sizing:border-box;padding:14px;border:0;border-radius:14px;background:#f2f2f7;font-size:18px;margin:6px 0">'+esc(window._peerPaste||'')+'</textarea>'
  +'<button onclick="peerRun()" style="width:100%;background:#2563eb;color:#fff;border:0;border-radius:999px;padding:16px;font-size:21px;font-weight:900">🏘️ 自動比對</button>'
  +'<div id="peerResult"></div></div>';
  if(window._peerQ)peerSearch(window._peerQ);
}
function peerSearch(q){
  window._peerQ=q;
  const box=document.getElementById('peerResults');if(!box)return;
  const s=window._state||{properties:[]};
  const key=String(q||'').trim();
  if(!key){box.innerHTML='';return}
  const list=s.properties.filter(p=>['委託中','已延期'].includes(p.status)&&peerPrice(p)>0&&peerPing(p)>0&&(String(p.code||'').includes(key)||String(p.address||'').includes(key)||String(p.agent||'').includes(key))).slice(0,20);
  box.innerHTML=list.length?list.map(p=>'<button class="ghost" style="display:block;width:100%;text-align:left;margin:6px 0;font-size:18px;font-weight:800" onclick="peerPick(\''+esc(p.code)+'\')">'+esc(p.code)+' '+esc(p.address||'')+'｜'+esc(p.type||'')+' '+peerPrice(p)+'萬/'+peerPing(p)+'坪｜'+esc(p.agent||'')+'</button>').join('')
    :'<p style="font-weight:800;color:#c00">找不到有效物件，換編號或地址關鍵字。</p>';
}
function peerPick(code){window._peerCode=code;const t=document.getElementById('peerPaste');if(t)window._peerPaste=t.value;renderPeer();peerRun()}
function peerRun(){
  const box=document.getElementById('peerResult');if(!box)return;
  const s=window._state||{properties:[]};
  const me=s.properties.find(p=>p.code===window._peerCode);
  if(!me){box.innerHTML='<p style="font-weight:900;color:#c00">先選一間我們的物件。</p>';return}
  const paste=document.getElementById('peerPaste')?document.getElementById('peerPaste').value:'';
  window._peerPaste=paste;
  const r=peerCompare(me,s.properties,paste);
  window._peerResult={me,r};
  const rows=[{...me,_mine:true},...r.others].sort((a,b)=>peerPerPing(a)-peerPerPing(b));
  const rowHtml=rows.map(p=>{
    const days=p._competitor?p._days:peerDays(p);
    const badge=p._mine?'<span style="background:#2563eb;color:#fff;border-radius:999px;padding:2px 10px">我們</span>':p._competitor?'<span style="background:#be185d;color:#fff;border-radius:999px;padding:2px 10px">同業</span>':'<span style="background:#e2e8f0;border-radius:999px;padding:2px 10px">競品</span>';
    return '<div style="border:2px solid '+(p._mine?'#2563eb':'#e2e8f0')+';border-radius:14px;padding:12px 14px;margin:8px 0;background:'+(p._mine?'#eef4ff':'#fff')+'">'
    +badge+' <b style="font-size:19px">'+esc(p._competitor?p.address:(p.code+' '+(p.address||'')))+'</b>'
    +(p._score?' <span style="color:#888;font-weight:800">相似度 '+p._score+(p._why?'・'+esc(p._why):'')+'</span>':'')
    +'<br><span style="font-weight:800;line-height:1.8">'+peerPrice(p)+'萬・每坪 '+(Math.round(peerPerPing(p)*10)/10)+'萬・'+peerPing(p)+'坪'
    +(p.age?'・屋齡 '+esc(p.age)+'年':'')+(p.layout?'・'+esc(p.layout):'')+(days!=null?'・上架 '+days+' 天':'')
    +(p._mine||p._competitor?'':'・承辦 '+esc(p.agent||''))+'</span></div>';
  }).join('');
  box.innerHTML='<div style="border:3px solid #2563eb;border-radius:18px;padding:16px;margin-top:16px;background:#fff">'
  +'<div style="font-size:25px;font-weight:900">'+esc(r.verdict)+'</div>'
  +'<p style="font-size:20px;font-weight:900;line-height:1.8">比對範圍：'+esc(r.scope)+'，共 '+r.total+' 間（系統競品 '+r.comps.length+' 間'+(r.rivals.length?'＋同業 '+r.rivals.length+' 間':'')+'）<br>'
  +'我們每坪 '+r.myPerPing+' 萬・競品中位數每坪 '+r.median+' 萬・差距 '+(r.diffPct>0?'+':'')+r.diffPct+'%<br>'
  +'有 '+r.cheaper+'／'+r.total+' 間坪價比我們低・有競爭力價格約 '+r.suggestLow+'–'+r.suggestHigh+' 萬</p>'
  +rowHtml
  +'<button onclick="copyPeerSummary()" style="width:100%;background:#0a7d33;color:#fff;border:0;border-radius:999px;padding:15px;font-size:20px;font-weight:900;margin-top:10px">📋 複製比對結論</button>'
  +'<p style="font-weight:700;color:#888;line-height:1.7">競品為系統內同區同類型物件；同業物件需貼上才會一起比。價格僅供議價與行銷參考，請再核屋況與實價。</p></div>';
  box.scrollIntoView({behavior:'smooth'});
}
async function copyPeerSummary(){
  const x=window._peerResult;if(!x)return;
  const {me,r}=x;
  const text='🏘️ 同業物件比對\n我們：'+me.code+' '+(me.address||'')+' '+(me.type||'')+' '+peerPrice(me)+'萬／'+peerPing(me)+'坪，每坪 '+r.myPerPing+'萬\n比對：'+r.scope+'共 '+r.total+' 間，競品中位數每坪 '+r.median+'萬，差距 '+(r.diffPct>0?'+':'')+r.diffPct+'%\n結論：'+r.verdict+'\n有競爭力價格約 '+r.suggestLow+'–'+r.suggestHigh+' 萬';
  if(await copyTextFallback(text))alert('已複製比對結論。');
}

// ---------- 反開發比對（貼同業連結）----------
function revCardHtml(){
  const inp='width:100%;box-sizing:border-box;padding:14px;border:0;border-radius:14px;background:#f2f2f7;font-size:19px;margin:6px 0';
  return '<div class="card" style="background:#fff;border-radius:20px;padding:20px;border:3px solid #c2410c">'
  +'<h3 style="font-size:26px;margin:0 0 6px">🎯 反開發比對</h3>'
  +'<p style="font-weight:700;color:#5b6b82;line-height:1.7;margin:0 0 10px">貼同業物件連結，系統自動抓地址／價格／坪數，比我們有沒有這間，直接給結論和開發建議。支援台灣房屋／信義／住商／中信／有巢氏／台慶／東森／21世紀／591／樂屋／好房／永慶。</p>'
  +'<input id="revUrl" placeholder="貼同業連結，例 https://www.twhg.com.tw/buy/TU02562782" value="'+esc(window._revUrl||'')+'" style="'+inp+'">'
  +'<button id="revBtn" onclick="revRun()" style="width:100%;background:#c2410c;color:#fff;border:0;border-radius:999px;padding:16px;font-size:21px;font-weight:900">🎯 一鍵比對我們有沒有</button>'
  +'<div id="revResult">'+(window._revHtml||'')+'</div>'
  +'<details style="margin-top:14px"><summary style="font-weight:900;font-size:18px;cursor:pointer">抓不到時手填比對（地址／價格／坪數）</summary>'
  +'<input id="revMAddr" placeholder="地址，例 花蓮縣吉安鄉慶南一街" style="'+inp+'">'
  +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">'
  +'<input id="revMPrice" type="number" placeholder="價格（萬）" style="'+inp+'">'
  +'<input id="revMPing" type="number" placeholder="建坪" style="'+inp+'">'
  +'<input id="revMType" placeholder="類型（透天）" style="'+inp+'"></div>'
  +'<button onclick="revRunManual()" style="width:100%;background:#2563eb;color:#fff;border:0;border-radius:999px;padding:14px;font-size:20px;font-weight:900">手填比對</button></details>'
  +'</div>';
}
async function revPost(payload){
  const r=await fetch('/api/reverse-dev',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(payload)});
  const d=await r.json().catch(()=>({}));return {ok:r.ok,d};
}
function revShow(d){
  const c=d.comp||{};window._revData=d;
  const color=d.level==='new'?'#0a7d33':d.level==='old'?'#b45309':'#2563eb';
  const icon=d.level==='new'?'✅':d.level==='old'?'🔥':'🏠';
  const matchHtml=(d.matches||[]).length?d.matches.map(m=>'<div style="border:2px solid '+(m.valid?'#2563eb':'#f59e0b')+';border-radius:14px;padding:12px 14px;margin:8px 0;background:#fff">'
    +'<b style="font-size:19px">'+esc(m.code)+' '+esc(m.address||'')+'</b> <span style="background:'+(m.valid?'#2563eb':'#b45309')+';color:#fff;border-radius:999px;padding:2px 10px;font-weight:900">'+esc(m.status||'')+'</span>'
    +'<br><span style="font-weight:800;line-height:1.8">'+esc(m.type||'')+'・'+m.price+'萬・'+(m.buildPing||m.landPing)+'坪'+(m.layout?'・'+esc(m.layout):'')+'・'+esc(m.store||'')+' 承辦 '+esc(m.agent||'未填')+(m.commissionEnd?'・委託到 '+esc(m.commissionEnd):'')+'<br>相似度 '+m.score+'（'+esc(m.why||'')+'）</span>'
    +(m.url?'<br><a href="'+esc(m.url)+'" target="_blank" rel="noopener" style="font-weight:900">看我們這間的永慶頁面</a>':'')+'</div>').join('')
    :'<p style="font-weight:800;color:#888">系統裡找不到同路段／相似坪數的物件。</p>';
  const html='<div style="border:3px solid '+color+';border-radius:18px;padding:16px;margin-top:16px;background:#fff">'
  +'<div style="font-size:27px;font-weight:900;color:'+color+'">'+icon+' '+esc(d.verdict||'')+'</div>'
  +'<p style="font-size:20px;font-weight:900;line-height:1.8;margin:10px 0">'
  +(c.brand?esc(c.brand)+' ':'')+(c.rivalStore?esc(c.rivalStore)+(c.rivalAgent?'（'+esc(c.rivalAgent)+'）':'')+'<br>':'')
  +(c.title?esc(c.title)+'<br>':'')
  +'📍 '+esc(c.address||'地址未抓到')+'<br>💰 '+(c.price||'?')+'萬・'+(c.buildPing||c.landPing||'?')+'坪'+(c.perPing?'・每坪 '+c.perPing+'萬':'')+(c.type?'・'+esc(c.type):'')+(c.layout?'・'+esc(c.layout):'')+(c.age?'・屋齡 '+esc(c.age)+'年':'')
  +(d.medianPerPing?'<br>📊 我們同區同類型中位數每坪 '+d.medianPerPing+'萬（'+d.peerCount+'間）':'')+'</p>'
  +'<div style="background:#fff7ed;border-radius:14px;padding:12px 16px"><b style="font-size:20px">👉 開發建議</b><ol style="font-size:19px;font-weight:800;line-height:1.9;margin:6px 0;padding-left:24px">'
  +(d.advice||[]).map(a=>'<li>'+esc(a)+'</li>').join('')+'</ol></div>'
  +'<h4 style="font-size:20px;margin:14px 0 4px">我們相似物件（'+(d.matches||[]).length+'間）</h4>'+matchHtml
  +'<button onclick="copyRevSummary()" style="width:100%;background:#0a7d33;color:#fff;border:0;border-radius:999px;padding:15px;font-size:20px;font-weight:900;margin-top:10px">📋 複製結論＋建議</button>'
  +'<p style="font-weight:700;color:#888;line-height:1.7">比對依地址路段＋坪數＋價格＋格局，相似度 70 以上才判定同一間；地址只有路段時請人工核對下方清單，不要只看結論就去找屋主。</p></div>';
  window._revHtml=html;
  const box=document.getElementById('revResult');if(box){box.innerHTML=html;box.scrollIntoView({behavior:'smooth'})}
}
async function revRun(){
  const input=document.getElementById('revUrl');const url=input?input.value.trim():'';
  window._revUrl=url;
  if(!url){alert('先貼同業物件連結');return}
  const btn=document.getElementById('revBtn');if(btn){btn.disabled=true;btn.textContent='抓取比對中…'}
  try{const {ok,d}=await revPost({url});
    if(!ok){alert(d.error||'比對失敗');if(d.comp)revShow({comp:d.comp,verdict:'抓到的資料不完整，請手填補齊再比',level:'old',advice:['在下方「抓不到時手填比對」補地址／價格／坪數，按手填比對。'],matches:[]});return}
    revShow(d);
  }catch(e){alert('比對失敗：'+e.message)}
  finally{if(btn){btn.disabled=false;btn.textContent='🎯 一鍵比對我們有沒有'}}
}
async function revRunManual(){
  const g=id=>document.getElementById(id)?document.getElementById(id).value.trim():'';
  const manual={address:g('revMAddr'),price:g('revMPrice'),buildPing:g('revMPing'),type:g('revMType')};
  if(!manual.address&&!manual.price){alert('至少填地址或價格');return}
  try{const {ok,d}=await revPost({url:window._revUrl||'',manual});
    if(!ok){alert(d.error||'比對失敗');return}revShow(d);
  }catch(e){alert('比對失敗：'+e.message)}
}
async function copyRevSummary(){
  const d=window._revData;if(!d)return;const c=d.comp||{};
  const text='🎯 反開發比對\n'+(c.brand?c.brand+' ':'')+(c.address||c.title||'')+' '+(c.price||'?')+'萬／'+(c.buildPing||c.landPing||'?')+'坪'+(c.layout?' '+c.layout:'')+'\n結論：'+d.verdict+'\n建議：\n'+(d.advice||[]).map((a,i)=>(i+1)+'. '+a).join('\n')+((d.matches||[]).length?'\n我們相似：'+d.matches.map(m=>m.code+' '+m.address+' '+m.price+'萬 承辦'+(m.agent||'')).join('；'):'')+(c.url?'\n同業連結：'+c.url:'');
  if(await copyTextFallback(text))alert('已複製結論＋建議。');
}

// ---------- 成交明細＋月底銷售分析 ----------
function salesToday(){return new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'})}
async function loadSales(month){const el=document.getElementById('tab-sales');if(!el)return;
el.innerHTML='<div class="card"><p>載入成交明細中…</p></div>';
try{const d=await api('/api/sales-records'+(month?'?month='+encodeURIComponent(month):''));
window._sales=d;renderSales()}catch(e){el.innerHTML='<div class="card"><p style="color:#c00;font-weight:900">'+esc(e.message)+'</p></div>'}}
function salesAgentOptions(){const s=window._state||{properties:[]};
const names=[...new Set((s.properties||[]).map(p=>p.agent).filter(Boolean))].sort();
return names.map(n=>'<option value="'+esc(n)+'">').join('')}
function renderSales(){const el=document.getElementById('tab-sales');if(!el)return;
const d=window._sales||{month:salesToday().slice(0,7),records:[],stats:null};
const st=d.stats||{count:0,totalWan:0,avgWan:0,stores:[],conclusion:''};
const edit=window._salesEdit||null;
const f=edit||{};
const inp='width:100%;box-sizing:border-box;padding:14px;border:0;border-radius:14px;background:#f2f2f7;font-size:19px;margin:6px 0 12px';
const lab='font-weight:900;font-size:18px';
const storeSel=['吉安和平','重劃和平'].includes(f.store)?f.store:'custom';
const rows=(d.records||[]).map(r=>'<div style="border:2px solid #e2e8f0;border-radius:14px;padding:12px 14px;margin:8px 0;background:#fff">'
+'<b style="font-size:20px">'+esc(r.date)+'｜'+esc(r.store)+'店</b> '
+'<span style="color:#dc2626;font-size:22px;font-weight:900">'+Number(r.amountWan).toLocaleString('en-US')+'萬</span><br>'
+'<span style="font-weight:800;line-height:1.8">'+esc(r.product)+'・'+esc(r.region)
+(r.target?'・'+esc(r.target):'')+(r.code?'（'+esc(r.code)+'）':'')+'<br>'
+'開發：'+esc(r.devAgent||'—')+'　行銷：'+esc(r.saleAgent||'—')+(r.note?'　備註：'+esc(r.note):'')+'</span><br>'
+'<button class="ghost" onclick="salesEdit(\''+esc(r.id)+'\')">✏️ 修改</button> '
+'<button class="ghost" style="color:#c00" onclick="salesDelete(\''+esc(r.id)+'\')">🗑️ 刪除</button></div>').join('');
el.innerHTML='<div class="card" style="background:#fff;border-radius:20px;padding:20px">'
+'<h3 style="font-size:28px;margin:0 0 6px">📊 成交明細</h3>'
+'<p style="font-weight:700;color:#5b6b82;line-height:1.7;margin:0 0 14px">成交明細用下方批次貼上帶入（年月日／店別／業務／產品／金額）。系統每月最後一天晚上 <b>22:30</b> 自動產生「本月銷售產品分析」圖，發到弘天👄聊天室👄。</p>'
+'<label style="'+lab+'">查看月份</label><div class="date-input-wrap"><input class="date-input-fix" type="month" id="salesMonth" value="'+esc(d.month)+'" onchange="loadSales(this.value)" style="'+inp+'"></div>'
+'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">'
+'<div style="flex:1;min-width:140px;background:#eef4ff;border-radius:16px;padding:14px"><div style="font-weight:800;color:#475569">成交件數</div><div style="font-size:34px;font-weight:900;color:#1d4ed8">'+st.count+' 件</div></div>'
+'<div style="flex:1;min-width:140px;background:#fff3e8;border-radius:16px;padding:14px"><div style="font-weight:800;color:#475569">成交總額</div><div style="font-size:34px;font-weight:900;color:#ea580c">'+(st.totalWan>=10000?(Math.round(st.totalWan/100)/100)+' 億':Math.round(st.totalWan).toLocaleString('en-US')+'萬')+'</div></div>'
+'<div style="flex:1;min-width:140px;background:#e8f7f4;border-radius:16px;padding:14px"><div style="font-weight:800;color:#475569">平均成交價</div><div style="font-size:34px;font-weight:900;color:#0d9488">'+(st.count?Math.round(st.avgWan).toLocaleString('en-US')+' 萬':'—')+'</div></div></div>'
+(d.imageUrl?'<img src="'+esc(d.imageUrl)+'" alt="本月銷售產品分析" style="width:100%;border-radius:18px;border:1px solid #ececf0;margin-bottom:16px">':'')
+(edit?'<h3 style="font-size:24px;margin:10px 0">✏️ 修改成交明細</h3>'
+'<datalist id="salesAgents">'+salesAgentOptions()+'</datalist>'
+'<label style="'+lab+'">成交日期（年月日）</label><div class="date-input-wrap"><input class="date-input-fix" type="date" id="salesDate" value="'+esc(f.date)+'" style="'+inp+'"></div>'
+'<label style="'+lab+'">店別</label><select id="salesStore" onchange="document.getElementById(\'salesStoreCustom\').style.display=this.value===\'custom\'?\'block\':\'none\'" style="'+inp+'">'
+'<option value="吉安和平"'+(storeSel==='吉安和平'?' selected':'')+'>吉安和平店</option>'
+'<option value="重劃和平"'+(storeSel==='重劃和平'?' selected':'')+'>重劃和平店</option>'
+'<option value="custom"'+(storeSel==='custom'?' selected':'')+'>其他店（自訂）</option></select>'
+'<input id="salesStoreCustom" placeholder="自訂店名，例：永慶鳳林店" value="'+esc(storeSel==='custom'?f.store:'')+'" style="'+inp+';display:'+(storeSel==='custom'?'block':'none')+'">'
+'<label style="'+lab+'">開發業務</label><input id="salesDevAgent" list="salesAgents" placeholder="例：陳姸邑" value="'+esc(f.devAgent||'')+'" style="'+inp+'">'
+'<label style="'+lab+'">行銷業務</label><input id="salesSaleAgent" list="salesAgents" placeholder="例：林瑋倢" value="'+esc(f.saleAgent||'')+'" style="'+inp+'">'
+'<label style="'+lab+'">產品</label><select id="salesProduct" style="'+inp+'">'
+['透天','華廈','大樓','公寓','套房','別墅','平房','店面','店住','土地','農地','建地','車位','其他'].map(x=>'<option'+(f.product===x?' selected':'')+'>'+x+'</option>').join('')+'</select>'
+'<label style="'+lab+'">區域</label><input id="salesRegion" list="salesRegions" placeholder="例：吉安鄉" value="'+esc(f.region||'')+'" style="'+inp+'">'
+'<datalist id="salesRegions">'+['花蓮市','吉安鄉','新城鄉','壽豐鄉','鳳林鎮','玉里鎮','秀林鄉','光復鄉','瑞穗鄉','富里鄉','其他'].map(x=>'<option value="'+x+'">').join('')+'</datalist>'
+'<label style="'+lab+'">標的物／地址</label><input id="salesTarget" placeholder="例：鳳林店住、吉安透天" value="'+esc(f.target||'')+'" style="'+inp+'">'
+'<label style="'+lab+'">物件編號（選填，填了成交自動下架）</label><input id="salesCode" placeholder="例：AA1234567" value="'+esc(f.code||'')+'" style="'+inp+'">'
+'<label style="'+lab+'">成交金額（萬元）</label><input id="salesAmount" type="number" inputmode="decimal" min="0" step="any" placeholder="例：1280" value="'+esc(f.amountWan)+'" style="'+inp+'">'
+'<label style="'+lab+'">備註（選填）</label><input id="salesNote" placeholder="選填" value="'+esc(f.note||'')+'" style="'+inp+'">'
+'<button onclick="salesSave()" style="width:100%;background:#2563eb;color:#fff;border:0;border-radius:999px;padding:16px;font-size:21px;font-weight:900">💾 儲存修改</button>'
+'<button class="ghost" onclick="window._salesEdit=null;renderSales()" style="width:100%;margin-top:8px">取消修改</button>':'')
+'<h3 style="font-size:24px;margin:22px 0 6px">📥 批次帶入</h3>'
+'<p style="font-weight:700;color:#5b6b82;line-height:1.7;margin:0 0 8px">從 Excel 複製貼上，一行一筆，欄位順序：<br>日期　店別　開發業務　行銷業務　產品　區域　金額(萬)　標的物<br>例：2027-01-05　吉安和平　陳姸邑　林瑋倢　透天　吉安鄉　1280　吉安透天<br>重複的會自動略過。</p>'
+'<textarea id="salesImport" rows="5" placeholder="貼上成交明細，一行一筆" oninput="salesImportChanged()" style="'+inp+'"></textarea>'
+'<button onclick="salesImportPreview()" style="width:100%;background:#0b2a5b;color:#fff;border:0;border-radius:999px;padding:15px;font-size:20px;font-weight:900">👀 先預覽，不會直接帶入</button>'
+'<div id="salesPreview" style="margin:12px 0"></div>'
+'<button id="salesImportBtn" onclick="salesImport()" disabled style="width:100%;background:#94a3b8;color:#fff;border:0;border-radius:999px;padding:15px;font-size:20px;font-weight:900">確認帶入（先預覽）</button>'
+'<div id="salesMsg" style="font-weight:900;margin:12px 0;line-height:1.7"></div>'
+'<h3 style="font-size:24px;margin:18px 0 6px">本月明細（'+(d.records||[]).length+' 筆）</h3>'
+(rows||'<p style="font-weight:800;color:#888">本月還沒有成交明細，請用上方批次帶入。</p>')
+'<button class="ghost" onclick="salesExport()" style="width:100%;margin-top:10px">⬇️ 匯出本月成交明細 CSV</button>'
+'</div>'}
async function salesSave(){if(!window._salesEdit||!window._salesEdit.id){alert('單筆新增已移除，請用批次帶入。');return}const storeV=document.getElementById('salesStore').value;
const rec={id:window._salesEdit?window._salesEdit.id:'',
date:document.getElementById('salesDate').value,
store:storeV==='custom'?document.getElementById('salesStoreCustom').value.trim():storeV,
devAgent:document.getElementById('salesDevAgent').value.trim(),
saleAgent:document.getElementById('salesSaleAgent').value.trim(),
product:document.getElementById('salesProduct').value,
region:document.getElementById('salesRegion').value.trim(),
target:document.getElementById('salesTarget').value.trim(),
code:document.getElementById('salesCode').value.trim(),
amountWan:document.getElementById('salesAmount').value,
note:document.getElementById('salesNote').value.trim()};
try{const d=await post('/api/sales-records/save',rec);window._salesEdit=null;
await loadSales(rec.date.slice(0,7));alert('已儲存成交明細：'+d.record.date+' '+d.record.store+' '+d.record.amountWan+'萬'+(d.match?'\n'+d.match.message:''))}
catch(e){alert(e.message)}}
function salesEdit(id){const r=(window._sales.records||[]).find(x=>x.id===id);if(!r)return;
window._salesEdit={...r};renderSales();window.scrollTo(0,0)}
async function salesDelete(id){const r=(window._sales.records||[]).find(x=>x.id===id);
if(!confirm('確定刪除這筆成交明細？\n'+(r?r.date+' '+r.store+' '+r.product+' '+r.amountWan+'萬':'')))return;
try{await post('/api/sales-records/delete',{id});window._salesEdit=null;await loadSales(window._sales.month)}catch(e){alert(e.message)}}
function salesImportChanged(){window._salesPreviewText='';window._salesPreview=null;const b=document.getElementById('salesImportBtn');if(b){b.disabled=true;b.style.background='#94a3b8';b.textContent='確認帶入（先預覽）'}const p=document.getElementById('salesPreview');if(p)p.innerHTML='<p style="font-weight:900;color:#b45309">內容已修改，請重新預覽。</p>'}
async function salesImportPreview(){const text=document.getElementById('salesImport').value;if(!text.trim()){alert('先貼上成交明細，一行一筆');return}
try{const d=await post('/api/sales-records/import-preview',{text});window._salesPreview=d;window._salesPreviewText=text;
const rows=(d.rows||[]).map(r=>'<div style="border:1px solid #dbeafe;border-radius:12px;padding:10px;margin:8px 0;background:#fff"><b>'+esc(r.date)+' '+esc(r.store)+' '+esc(r.product)+' '+Number(r.amountWan).toLocaleString()+'萬</b><br>'+esc(r.target||'（無標的物）')+(r.code?'｜編號 '+esc(r.code):'')+'<br><small>開發 '+esc(r.devAgent||'-')+'／行銷 '+esc(r.saleAgent||'-')+'／區域 '+esc(r.region||'-')+'</small><br><span style="font-weight:900;color:'+(r.matchStatus==='would-delist'?'#0a7d33':r.matchStatus==='ambiguous'||r.matchStatus==='notfound'?'#c00':'#b45309')+'">'+esc(r.matchMessage||'')+'</span></div>').join('');
document.getElementById('salesPreview').innerHTML='<div style="background:#eff6ff;border:2px solid #93c5fd;border-radius:14px;padding:12px"><h4 style="margin:0 0 8px">👀 匯入預覽（尚未帶入）</h4><p style="font-weight:900;line-height:1.7">可新增 '+d.added+' 筆・總額 '+Number(d.totalWan||0).toLocaleString()+' 萬・預計自動下架 '+(d.delisted||0)+' 筆<br>重複略過 '+d.skipped+' 筆・錯誤 '+d.errors.length+' 行</p>'+rows+(d.errors.length?'<p style="color:#c00;font-weight:900">'+d.errors.map(esc).join('<br>')+'</p>':'')+'</div>';
const b=document.getElementById('salesImportBtn');if(b){b.disabled=!d.added;b.style.background=d.added?'#0a7d33':'#94a3b8';b.textContent=d.added?('✅ 確認帶入 '+d.added+' 筆'):'沒有可新增的明細'}}
catch(e){alert(e.message)}}
async function salesImport(){const text=document.getElementById('salesImport').value;
if(!text.trim()){alert('先貼上成交明細，一行一筆');return}
if(window._salesPreviewText!==text){alert('請先按「先預覽」，確認內容後再帶入。');return}
if(!confirm('確定帶入預覽的 '+(window._salesPreview?window._salesPreview.added:0)+' 筆成交明細？自動下架也會一起執行。'))return;
try{const d=await post('/api/sales-records/import',{text});
await loadSales(window._sales.month);
const msg=document.getElementById('salesMsg');
if(msg)msg.innerHTML='帶入完成：新增 '+d.added+' 筆，自動下架 '+(d.delisted||0)+' 筆，重複略過 '+d.skipped+' 筆'+((d.matches&&d.matches.length)?'<br>'+d.matches.map(esc).join('<br>'):'')
+(d.errors.length?'<br><span style="color:#c00">錯誤：<br>'+d.errors.map(esc).join('<br>')+'</span>':'');
alert('帶入完成：新增 '+d.added+' 筆，自動下架 '+(d.delisted||0)+' 筆，重複略過 '+d.skipped+' 筆'+(d.errors.length?'，錯誤 '+d.errors.length+' 行（看畫面下方）':''))}
catch(e){alert(e.message)}}
async function salesExport(){try{const r=await fetch('/api/sales-records/export?month='+encodeURIComponent(window._sales.month),
{headers:{Authorization:'Bearer '+token}});if(!r.ok)throw new Error('匯出失敗，請重新登入');
const blob=await r.blob();const a=document.createElement('a');a.href=URL.createObjectURL(blob);
a.download='成交明細_'+window._sales.month+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
catch(e){alert(e.message)}}


/* ===== PWA：加入 iPhone / Android 主畫面 ===== */
let _deferredInstallPrompt=null;
function isStandaloneApp(){return window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();_deferredInstallPrompt=e});
window.addEventListener('appinstalled',()=>{_deferredInstallPrompt=null;if(window._page==='more')home(true)});
async function installApp(){
  if(isStandaloneApp()){alert('已經是 App 模式開啟，不用再加入主畫面。');return}
  if(_deferredInstallPrompt){
    _deferredInstallPrompt.prompt();
    try{await _deferredInstallPrompt.userChoice}catch(e){}
    _deferredInstallPrompt=null;return;
  }
  const ua=navigator.userAgent||'';
  if(/iPhone|iPad|iPod/i.test(ua)){
    alert('加入 iPhone 主畫面：\n1. 用 Safari 開啟這個網站\n2. 點下方「分享」按鈕\n3. 往下滑點「加入主畫面」\n4. 點右上角「加入」\n\n之後桌面會出現「弘天團隊」圖示，點它就會像 App 一樣全螢幕開啟，不用再開網頁找網址。');
  }else{
    alert('加入主畫面：\n點瀏覽器右上角選單，選擇「安裝應用程式」或「加入主畫面」。\n之後桌面會出現「弘天團隊」圖示，點它就會像 App 一樣開啟。');
  }
}
if('serviceWorker' in navigator&&(window.isSecureContext||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
  window.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>{})});
}
