const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),url=require('url');
const PORT=process.env.PORT||3000;
const DB=process.env.DATA_FILE||path.join(__dirname,'data.json');
let db;
function load(){try{db=JSON.parse(fs.readFileSync(DB,'utf8'))}catch{db={properties:[],records:[],settings:{lineToken:'',lineSecret:'',secretaryId:'',adminPinHash:'',staffPinHash:'',overdueHours:10},lineContacts:[]}}}
function save(){fs.writeFileSync(DB,JSON.stringify(db,null,2))}
load();db.lineContacts=db.lineContacts||[];db.settings.lineSecret=db.settings.lineSecret||'';db.reviews=db.reviews||[];save();
db.sessions=db.sessions||{};const sessions={get:t=>db.sessions[t]||null,set:(t,v)=>{db.sessions[t]=v;save()}};
const hash=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
if(!db.settings.docSecret){db.settings.docSecret=crypto.randomBytes(32).toString('hex');save()}
function docToken(code,kind){const exp=Date.now()+7*86400e3;const data=Buffer.from(code+'|'+kind+'|'+exp).toString('base64url');const sig=crypto.createHmac('sha256',db.settings.docSecret).update(data).digest('base64url');return data+'.'+sig}
function docVerify(tok){try{const[data,sig]=String(tok).split('.');const ok=crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(crypto.createHmac('sha256',db.settings.docSecret).update(data).digest('base64url')));if(!ok)return null;const[code,kind,exp]=Buffer.from(data,'base64url').toString().split('|');if(Date.now()>+exp)return null;return{code,kind}}catch{return null}}
function send(res,code,body,type='application/json; charset=utf-8'){res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-cache, no-store, must-revalidate','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'});res.end(typeof body==='string'?body:JSON.stringify(body))}
function body(req){return new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch{r({raw:d})}})})}
function rawBody(req){return new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>r(d))})}
function autoMatchContact(c){
if(!c||!c.name)return false;
const props=db.properties.filter(p=>p.agent&&normName(p.agent)===normName(c.name));
if(!props.length)return false;
if(!c.role||c.role==='非公司人員')c.role='業務';
if(!c.store)c.store=props[0].store||'吉安和平';
let changed=false;
props.forEach(p=>{if(p.agentLineId!==c.id){p.agentLineId=c.id;changed=true}});
return true}
function matchScore(p,text){let sc=0;const t=String(text||'');
const budget=(t.match(/(\d+(?:\.\d+)?)\s*萬/)||[])[1];const price=parseFloat(p.price);
if(budget&&price){if(price<=+budget)sc+=3;else if(price<=+budget*1.2)sc+=1;else sc-=3}
for(const k of ['透天','別墅','華廈','大樓','公寓','套房','店面','土地','農地','建地','車位','廠房'])if(t.includes(k)&&((p.type||'').includes(k)||(k==='農地'||k==='土地'||k==='建地')&&p.landPing&&!p.buildPing))sc+=3;
const words=t.replace(/追蹤|訂閱|我想|我要|我的客人|客人|想找|找|買|賣|預算|以內|以下|一帶|附近|萬|透天|別墅|華廈|大樓|公寓|套房|店面|土地|農地|建地|車位|廠房/g,' ').split(/[\s,，、]+/).filter(w=>w.length>=2);
for(const w of words)if((p.address||'').includes(w)||(p.feature||'').includes(w))sc+=2;
return sc}
function trackPush(prop,kind){if(!['委託中','已延期'].includes(prop.status))return;
const area=String(prop.address||'').replace(/\d+巷.*$/,'').replace(/\d+弄.*$/,'').replace(/\d+號.*$/,'');
for(const tr of (db.tracks||[])){if(matchScore(prop,tr.text)>=3)pushOne(tr.id,(kind==='drop'?'💰 降價符合您的追蹤！':'🆕 新物件符合您的追蹤！')+'\n🏠 '+area+'一帶 '+(prop.type||'')+'\n💰 價格：'+(prop.price||'')+'\n有興趣回覆我們預約賞屋 🙋')}}

function fallbackReply(text,guest){
const list=db.properties.filter(p=>['委託中','已延期'].includes(p.status)).map(p=>({p,sc:matchScore(p,text)})).sort((a,b)=>b.sc-a.sc).slice(0,guest?5:8);
if(!list.length||list[0].sc<=0)return null;
const lines=list.map(({p})=>{const meta=SEED_META[p.code]||{};const store=meta.store||p.store||'吉安和平';const url=SEED_URLS[p.code]||(store==='重劃和平'?'https://shop.yungching.com.tw/038576777/list':'https://shop.yungching.com.tw/038460888/list');
if(guest){const area=String(p.address||'').replace(/\d+巷.*$/,'').replace(/\d+弄.*$/,'').replace(/\d+號.*$/,'');return '🏠 區域：'+area+'一帶\n🏡 類型：'+(meta.type||p.type||'住宅')+'\n💰 價格：'+(p.price||'')+'萬'+(p.buildPing?'\n📐 建坪：'+p.buildPing+' 坪':'')+(p.landPing?'\n📐 地坪：'+p.landPing+' 坪':'')+(p.layout?'\n🛋️ 格局：'+p.layout:'')+(p.feature?'\n✨ 特色：'+p.feature:'')+'\n🔗 '+url}
return '🏠 物件編號：'+p.code+'\n📍 地址：'+p.address+'\n💰 價格：'+(p.price||'')+'萬'+(p.buildPing?'\n📐 建坪：'+p.buildPing+' 坪':'')+(p.landPing?'\n📐 地坪：'+p.landPing+' 坪':'')+(p.layout?'\n🛋️ 格局：'+p.layout:'')+'\n👤 承辦人：'+(p.agent||'')+'\n🔗 '+url});
return '幫您配對到以下物件：\n\n'+lines.join('\n\n')+(guest?'\n\n方便留下姓名和電話嗎？我們請專員跟您約賞屋時間。':'')}
async function aiReply(text,sender,guest){
const key=db.settings.geminiKey;if(!key)return null;
const props=db.properties.filter(p=>['委託中','已延期'].includes(p.status)).map(p=>({p,sc:matchScore(p,text)})).sort((a,b)=>b.sc-a.sc).filter((x,i,arr)=>x.sc>0||arr[0].sc<=0).slice(0,60).map(x=>x.p).map(p=>{
const kr=keyState(p.code,'key'),dr=keyState(p.code,'doc');
if(guest){const area=String(p.address||'').replace(/\d+巷.*$/,'').replace(/\d+弄.*$/,'').replace(/\d+號.*$/,'');return area+'一帶 店別'+((SEED_META[p.code]||{}).store||p.store||'吉安和平')+' '+((SEED_META[p.code]||{}).type||p.type||'')+' 價格'+(p.price||'')+(p.buildPing?' 建坪'+p.buildPing:'')+(p.landPing?' 地坪'+p.landPing:'')+(p.layout?' 格局'+p.layout:'')+(p.feature?' 特色'+p.feature:'')+(SEED_URLS[p.code]?' 網址'+SEED_URLS[p.code]:'');}
return p.code+' '+p.address+' '+((SEED_META[p.code]||{}).type||p.type||'')+' 承辦'+(p.agent||'')+' '+((SEED_META[p.code]||{}).store||p.store||'吉安和平')+' 價格'+(p.price||'')+(p.buildPing?' 建坪'+p.buildPing:'')+(p.landPing?' 地坪'+p.landPing:'')+(p.layout?' 格局'+p.layout:'')+(p.feature?' 特色'+p.feature:'')+(SEED_URLS[p.code]?' 網址'+SEED_URLS[p.code]:'')+' 鑰匙:'+(kr?(kr.status+' '+kr.name+' '+kr.store+' '+kr.phone):'在店內')+' 產調:'+(dr?(dr.status+' '+dr.name):'在店內')}).join('\n');
const prompt=(guest?'你是弘天團隊的 LINE 客服助理，親切回答客人找房問題，排版鐵則：每個欄位各自一行、用換行分隔，筆與筆之間空一行，絕對不准用「|」串成一整段，絕對不准整段擠在一起，emoji 每筆最多2個，只能推薦以下店內物件，絕對不准提到鑰匙、產調、借出狀態、委託期限、借用人等內部資訊。絕對不准揭露完整地址（只能說路段/區域，例如吉安鄉中華路二段一帶）、物件編號、承辦人員姓名。每筆用表單格式：\n🏠 區域：\n🏡 類型：\n💰 價格：\n📐 建坪／地坪：\n🛋️ 格局：\n✨ 特色：\n最多5筆，每筆最後附該物件網址（資料裡的網址欄位），沒有網址就依店別附：吉安和平 https://shop.yungching.com.tw/038460888/list ；重劃和平 https://shop.yungching.com.tw/038576777/list ，最後邀請客人留下電話或預約賞屋。就算沒有完全符合，也要推薦最接近的3到5筆（同區域、同路段附近、同預算），絕對不准直接說沒有；真的完全沒有才邀請留下需求。\n\n店內物件:\n'+props+'\n\n客人問:'+text:'你是弘天團隊鑰匙管理系統的 LINE 助理，用繁體中文簡短回答，排版鐵則：每個欄位各自一行、用換行分隔，筆與筆之間空一行，絕對不准用「|」串成一整段。只能根據以下系統資料回答，資料沒有的就說「系統裡沒有這筆資料」，絕對不准編造地址、價格、人名、電話。不能執行借出歸還等動作，只能提供資訊和指令教學。如果使用者在找房子（例如想買某區透天、某預算、某路段），就從系統資料幫他配對店內物件：列出符合的物件編號、地址、價格、承辦人、鑰匙狀態，最多列 8 筆，每筆用表單格式回應：\n🏠 物件編號：\n📍 地址：\n💰 價格：\n📐 建坪／地坪：\n🛋️ 格局：\n👤 承辦人：\n🔑 鑰匙狀態：\n每筆附該物件網址（資料裡的網址欄位），沒有網址就依店別附：吉安和平 https://shop.yungching.com.tw/038460888/list ；重劃和平 https://shop.yungching.com.tw/038576777/list ，筆與筆之間空一行，最後加一句總結建議；就算沒有完全符合，也要列出最接近的3到5筆並說明差在哪（區域接近/預算接近），絕對不准直接說沒有這筆資料。\n\n系統資料:\n'+props+'\n\n使用者('+(sender?sender.name||'':'')+')問:'+text);
try{let out=null,lastErr='';
for(const model of ['gemini-3.5-flash-lite']){
const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',
{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},signal:AbortSignal.timeout(10000),body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{maxOutputTokens:900}})});
const d=await r.json();
out=d.candidates&&d.candidates[0]&&d.candidates[0].content.parts.map(x=>x.text||'').join('');
if(out)break;lastErr=model+' '+JSON.stringify(d).slice(0,200)}
if(out){db.audit=db.audit||[];db.audit.unshift({at:new Date().toISOString(),by:'AI',action:'AI回覆',detail:text+' → '+out.slice(0,200)});db.audit=db.audit.slice(0,500);save()}
else{db.audit=db.audit||[];db.audit.unshift({at:new Date().toISOString(),by:'AI',action:'AI錯誤',detail:lastErr});save()}
return out||null}catch(e){return null}}
async function lineReplyImage(replyToken,url,text){const token=db.settings.lineToken;if(!token||!replyToken)return;
const msgs=[{type:'image',originalContentUrl:url,previewImageUrl:url}];if(text)msgs.push({type:'text',text});
try{await fetch('https://api.line.me/v2/bot/message/reply',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({replyToken,messages:msgs})})}catch(e){console.error('LINE reply image failed',e.message)}}
async function pushOneImage(to,url){const token=db.settings.lineToken;if(!token||!to)return;try{await fetch('https://api.line.me/v2/bot/message/push',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({to,messages:[{type:'image',originalContentUrl:url,previewImageUrl:url}]})});db.settings.lineCount=(db.settings.lineCount||0)+1;save()}catch(e){}}
async function lineReply(replyToken,text){const token=db.settings.lineToken;if(!token||!replyToken)return;
try{await fetch('https://api.line.me/v2/bot/message/reply',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({replyToken,messages:[{type:'text',text}]})})}catch(e){console.error('LINE reply failed',e.message)}}
function auth(req){const t=(req.headers.authorization||'').replace('Bearer ','');const v=sessions.get(t);if(v&&v.exp&&Date.now()>v.exp)return null;return v||null}
function clientIp(req){return String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim()}
function requireRole(req,res,roles){const s=auth(req);if(!s||!roles.includes(s.role)){send(res,401,{error:'權限不足，請先登入'});return null}return s}
function audit(req,action,detail){const s=auth(req);db.audit=db.audit||[];db.audit.unshift({at:new Date().toISOString(),by:s?s.name:'',action,detail});db.audit=db.audit.slice(0,500)}
function propStatus(p){ // derive overdue commission
return p.status||'委託中';
}
function keyState(code,type='key'){
const recs=db.records.filter(r=>r.code===code&&r.itemType===type&&r.status!=='已歸還');
return recs[recs.length-1]||null;
}
async function pushOne(text,to){
const token=db.settings.lineToken;if(!token||!to)return false;
try{const r=await fetch('https://api.line.me/v2/bot/message/push',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({to,messages:[{type:'text',text}]})});
if(r.ok){const m=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'}).slice(0,7);
if(db.settings.lineMonth!==m){db.settings.lineMonth=m;db.settings.lineCount=0}
db.settings.lineCount=(db.settings.lineCount||0)+1;db.settings.lineLastPushAt=new Date().toISOString();db.settings.lineLastError='';save();return true}
const t=await r.text().catch(()=>'');db.settings.lineLastError='LINE 推播失敗（'+r.status+'）'+(t?'：'+t.slice(0,120):'');save();console.error(db.settings.lineLastError);return false;
}catch(e){db.settings.lineLastError='LINE 推播失敗：'+e.message;save();console.error('LINE push failed',e.message);return false}
}
async function linePush(text,agentId){
// 不通知秘書，只通知指定承辦人；agentId 為空代表不推播（秘書類提醒只留在後台）
if(agentId)await pushOne(text,agentId);
}
async function linePushAgentOnly(text,to){await pushOne(text,to)}
function markSold(prop){if(prop&&prop.status==='已成交'&&!prop.soldAt){prop.soldAt=new Date().toISOString();prop.soldViewings=db.records.filter(r=>r.code===prop.code&&r.itemType==='key').length}}
const normName=n=>String(n||'').trim().replace(/温/g,'溫');
function storeOf(p){const c=(db.lineContacts||[]).find(x=>x.name&&p.agent&&normName(x.name)===normName(p.agent));return (c&&c.store)||p.store||'吉安和平'}
function ownerReport(p){
const recs=db.records.filter(r=>r.code===p.code&&r.itemType==='key');
const week=recs.filter(r=>Date.now()-new Date(r.borrowedAt)<7*86400e3);
const month=recs.filter(r=>Date.now()-new Date(r.borrowedAt)<30*86400e3);
const last=recs[recs.length-1];
const fb=recs.filter(r=>r.feedback).slice(-3).reverse();
const heat=week.length>=3?'🔥 本週熱門':week.length>=1?'本週有人帶看':'本週尚無帶看';
return '您好，跟您回報「'+p.address+'」帶看狀況：\n'
+'・本週帶看：'+week.length+' 組（'+heat+'）\n'
+'・近 30 天帶看：'+month.length+' 組\n'
+'・累計帶看：'+recs.length+' 組\n'
+(last?'・最近一次帶看：'+new Date(last.borrowedAt).toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei'})+'\n':'・目前尚無帶看紀錄\n')
+(fb.length?'・同業回饋：'+fb.map(r=>r.feedback).join('、')+'\n':'')
+(()=>{const c={};recs.filter(r=>r.feedback).forEach(r=>c[r.feedback]=(c[r.feedback]||0)+1);const t=Object.entries(c).sort((x,y)=>y[1]-x[1])[0];return t?'・⚠️ 最多人反應：'+t[0]+'（'+t[1]+' 組）\n':''})()
+(week.length===0?'・建議：近期帶看較少，可考慮調整價格或加強曝光，我再跟您討論。\n':'・目前持續有買方來看，我會繼續追蹤回饋。\n')
+'有進一步消息我會第一時間通知您，謝謝！\n— 永慶不動產花蓮'+storeOf(p)+'加盟店 弘天團隊 '+(p.agent||'');}
function mapLink(p){const q=(p.address||'').includes('花蓮')?p.address:'花蓮縣 '+(p.address||'');return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q)}
function agentContact(p){return (db.lineContacts||[]).find(c=>c.id===p.agentLineId)||(db.lineContacts||[]).find(c=>c.name&&p.agent&&c.name===p.agent)||null}
async function notifyAgent(p,text,opts={}){
const c=agentContact(p);
const to=p.agentLineId||(c&&c.id)||'';
if(to){if(opts.borrow&&c&&c.role==='主管')return;await pushOne(text,to);return}
// 承辦沒綁 LINE：改通知主管，避免沒人收到
const mgrs=(db.lineContacts||[]).filter(x=>x.role==='主管');
for(const m of mgrs)await pushOne('⚠️ 承辦「'+(p.agent||'未設定')+'」未綁 LINE，改通知主管\n'+text,m.id);
}
const PAUSE_BORROW_PUSH=true; // 暫時不推播借出/歸還（Chen 測試借出介面中）
function notify(event,p,rec){
if(PAUSE_BORROW_PUSH&&(event==='borrow'||event==='return_ok'))return;
const item=rec?(rec.itemType==='doc'?'產調':'鑰匙'):'';
const map={borrow:'🔑 '+item+'借出',return_req:'↩️ '+item+'申請歸還',return_ok:'✅ '+item+'確認歸還',overdue:'⚠️ '+item+'逾時未還',expiring:'📅 委託即將到期'};
const text=`${map[event]||event}\n物件：${p.code} ${p.address}\n承辦人：${p.agent||''}`+(rec?`\n${item}借用人：${rec.name}（${rec.store}）${rec.phone}\n時間：${new Date().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})}`:'')+(event==='expiring'?`\n委託期限：${p.commissionEnd}`:'');
if(event==='borrow')notifyAgent(p,text,{borrow:true});
else if(event!=='return_req')notifyAgent(p,text);
}
function notifyBorrow(p,recs){
if(PAUSE_BORROW_PUSH)return;
const items=recs.map(r=>r.itemType==='doc'?'產調':'鑰匙').join('＋');
const r0=recs[0];
const text=`🔑 ${items}借出\n物件：${p.code} ${p.address}\n承辦人：${p.agent||''}\n借用人：${r0.name}（${r0.store}）${r0.phone}\n時間：${new Date().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})}\n地圖：${mapLink(p)}`;
notifyAgent(p,text,{borrow:true});
}
// overdue + expiring check: run at startup, then hourly
function periodicCheck(){
const now=Date.now(),hrs=db.settings.overdueHours||10;
for(const r of db.records){
if(r.status==='借出中'&&!r.warn8Notified&&now-new Date(r.borrowedAt)>8*3600e3){
r.warn8Notified=true;const p=db.properties.find(x=>x.code===r.code);if(p)notifyAgent(p,`⏰ 借出已超過 8 小時\n物件：${p.code} ${p.address}\n借用人：${r.name}（${r.store}）${r.phone}\n請打電話提醒歸還。`);
}
if(r.status==='借出中'&&!r.overdueNotified&&now-new Date(r.borrowedAt)>hrs*3600e3){
r.overdueNotified=true;const p=db.properties.find(x=>x.code===r.code);if(p)notify('overdue',p,r);
}
}
for(const p of db.properties){
if(p.commissionEnd&&['委託中','已延期'].includes(p.status)){
const t=new Date(p.commissionEnd+'T23:59:59+08:00').getTime();
const todayTW=new Date(now).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});
const daysLeft=Math.round((Date.parse(p.commissionEnd+'T00:00:00Z')-Date.parse(todayTW+'T00:00:00Z'))/86400e3);
p.expiryNotifiedDays=p.expiryNotifiedDays||[];
if(daysLeft===7){
if(!p.expiryNotifiedDays.includes('7:'+p.commissionEnd)){
p.expiryNotifiedDays.push('7:'+p.commissionEnd);
const when=daysLeft===0?'今天到期':daysLeft+'天後到期';
const text=`委託即將到期（${when}）\n物件：${p.code} ${p.address}\n承辦人：${p.agent||''}\n委託期限：${p.commissionEnd}\n\n請確認委託狀態，回覆例如：\n「${p.address} 委託延期到2027-12-31」\n「${p.address} 屋主收回」\n回覆會先送秘書審核。`;
notifyAgent(p,text);
}}
if(t<=now&&p.status!=='已過期'){p.status='已過期'}
}
}
const twNow=new Date(now).toLocaleString('en-CA',{timeZone:'Asia/Taipei',hour12:false});
const twDate=twNow.slice(0,10);
// 每日彙總改指令回覆查詢（「今日彙總」），不自動推播、不佔額度（Chen 2026-12-18 定案）
// 每日自動備份（保留最近 14 份）
if(db.settings.lastBackup!==twDate){try{
const dir=path.dirname(DB);
fs.copyFileSync(DB,path.join(dir,'backup-'+twDate+'.json'));
const files=fs.readdirSync(dir).filter(f=>/^backup-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
while(files.length>14)fs.unlinkSync(path.join(dir,files.shift()));
db.settings.lastBackup=twDate;
}catch(e){console.error('backup failed',e.message)}}
save();
}
periodicCheck();setInterval(periodicCheck,3600e3);

const server=http.createServer(async(req,res)=>{
const u=url.parse(req.url,true),p=u.pathname;
// static
if(req.method==='GET'&&(p==='/'||p.startsWith('/borrow/')||p==='/labels'||p==='/counter')){
return send(res,200,fs.readFileSync(path.join(__dirname,'public','index.html'),'utf8'),'text/html; charset=utf-8');
}
if(req.method==='GET'&&p==='/deal'){res.writeHead(302,{Location:'/'});return res.end()}
if(req.method==='GET'&&/^\/tpl[1-8]o?\.webp$|^\/tpl[1-8]o\.png$|^\/frame(?:10|[1-9])\.png$/.test(p)){res.writeHead(200,{'Content-Type':p.endsWith('.png')?'image/png':'image/webp','Cache-Control':'public, max-age=86400'});return res.end(fs.readFileSync(path.join(__dirname,'public',p.slice(1))))}
if(req.method==='GET'&&p==='/app.js')return send(res,200,fs.readFileSync(path.join(__dirname,'public','app.js'),'utf8'),'text/javascript; charset=utf-8');
if(req.method==='GET'&&p==='/thanks.gif'){res.writeHead(200,{'Content-Type':'image/gif'});return res.end(fs.readFileSync(path.join(__dirname,'public','thanks.gif')))}
if(req.method==='GET'&&p==='/month-tpl.webp'){res.writeHead(200,{'Content-Type':'image/webp'});return res.end(fs.readFileSync(path.join(__dirname,'public','month-tpl.webp')))}
if(req.method==='GET'&&p==='/cheer.gif'){res.writeHead(200,{'Content-Type':'image/gif'});return res.end(fs.readFileSync(path.join(__dirname,'public','cheer.gif')))}
if(req.method==='GET'&&p==='/cheer.mp4'){res.writeHead(200,{'Content-Type':'video/mp4'});return res.end(fs.readFileSync(path.join(__dirname,'public','cheer.mp4')))}
if(req.method==='GET'&&p==='/cheer.png'){res.writeHead(200,{'Content-Type':'image/png'});return res.end(fs.readFileSync(path.join(__dirname,'public','cheer.png')))}
if(req.method==='GET'&&p==='/icon.png'){res.writeHead(200,{'Content-Type':'image/png'});return res.end(fs.readFileSync(path.join(__dirname,'public','icon.png')))}
if(req.method==='GET'&&p==='/style.css')return send(res,200,fs.readFileSync(path.join(__dirname,'public','style.css'),'utf8'),'text/css; charset=utf-8');

if(p==='/line/webhook'&&req.method==='POST'){const raw=await rawBody(req);
if(db.settings.lineSecret){const sig=crypto.createHmac('sha256',db.settings.lineSecret).update(raw).digest('base64');
if(sig!==req.headers['x-line-signature'])return send(res,401,{error:'invalid signature'});}
let payload={};try{payload=JSON.parse(raw||'{}')}catch{}
for(const ev of payload.events||[]){const src=ev.source||{};const id=src.groupId||src.roomId||src.userId;if(!id)continue;
const type=src.groupId?'group':src.roomId?'room':'user';
const old=db.lineContacts.find(c=>c.id===id);
if(old){old.type=type;old.lastSeenAt=new Date().toISOString()}else db.lineContacts.unshift({id,type,firstSeenAt:new Date().toISOString(),lastSeenAt:new Date().toISOString()});
if(src.userId&&src.userId!==id&&!db.lineContacts.find(c=>c.id===src.userId))db.lineContacts.unshift({id:src.userId,type:'user',firstSeenAt:new Date().toISOString(),lastSeenAt:new Date().toISOString()});
const _c=db.lineContacts.find(c=>c.id===(src.userId||id));
if(_c&&!_c.name&&src.userId&&db.settings.lineToken){try{const _r=await fetch('https://api.line.me/v2/bot/profile/'+src.userId,{headers:{Authorization:'Bearer '+db.settings.lineToken}});if(_r.ok){const _d=await _r.json();if(_d.displayName){_c.name=_d.displayName;autoMatchContact(_c)}}}catch(e){}}
save();
const rawText=(ev.message&&ev.message.text||'').trim();
if(type!=='user'&&rawText){db.groupMsgs=db.groupMsgs||[];db.groupMsgs.push({g:id,u:src.userId||'',name:(_c&&_c.name)||'成員',text:rawText.replace(/^@\S+\s*/,'').trim(),at:Date.now()});db.groupMsgs=db.groupMsgs.slice(-1000);save();}
if(type!=='user'){const _mn=(ev.message&&ev.message.mention&&ev.message.mention.mentionees)||[];if(!_mn.some(m=>m.isSelf))continue;}
const text=rawText.replace(/^@\S+\s*/,'').trim();
if(type!=='user'&&/^(點餐統計|訂餐統計|報名統計|參加統計)$/.test(text)){
const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});
const msgs=(db.groupMsgs||[]).filter(m=>(m.g===id||m.g==='dm')&&new Date(m.at).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'})===today&&!/^(點餐統計|訂餐統計|報名統計|參加統計)$/.test(m.text));
if(/點餐|訂餐/.test(text)){const list=msgs.filter(m=>/(點餐|訂餐|便當|飲料|咖啡|奶茶|紅茶|綠茶|午餐|晚餐|餐)/.test(m.text));
await lineReply(ev.replyToken,list.length?'🍱 今日點餐統計（'+list.length+' 筆）\n'+list.map((m,i)=>(i+1)+'. '+m.name+'：'+m.text).join('\n'):'🍱 今天還沒有點餐紀錄。大家在群組打點餐內容，我就會統計。');}
else{const seen={};msgs.filter(m=>/(報名|參加|\+1|＋1)/.test(m.text)).forEach(m=>{seen[m.u||m.name]=m});const list=Object.values(seen);
await lineReply(ev.replyToken,list.length?'📋 今日報名統計（'+list.length+' 人）\n'+list.map((m,i)=>(i+1)+'. '+m.name+'：'+m.text).join('\n'):'📋 今天還沒有報名紀錄。大家在群組打「報名+1」，我就會統計。');}
continue;}
if(type!=='user'&&!/^(值班|今天值班|今天誰值班|誰值班|值班人員|值班業務)$/.test(text))continue;
// 承辦 LINE 回報 -> 建立審核單給秘書，核准後才更新
const _addrCore=a=>String(a||'').replace(/\s/g,'').replace(/^.*?(市|鄉|鎮|區)/,'').replace(/\d+樓.*$/,'');
const prop=db.properties.find(x=>text.includes(x.code)||(x.address&&text.includes(x.address.replace(/\s/g,'')))||(x.address&&_addrCore(x.address)&&text.replace(/\s/g,'').includes(_addrCore(x.address))));
const isAgent=prop&&(id===prop.agentLineId||(db.lineContacts.find(c=>c.id===id&&c.name&&normName(c.name)===normName(prop.agent))));
const sender=db.lineContacts.find(c=>c.id===(src.userId||id))||db.lineContacts.find(c=>c.id===id);
const isInternal=sender&&['秘書','主管','業務'].includes(sender.role);
const codeMatches=db.properties.filter(x=>x.code&&text.includes(x.code));
const addrMatches=db.properties.filter(x=>x.address&&(text.includes(x.address.replace(/\s/g,''))||(_addrCore(x.address)&&text.replace(/\s/g,'').includes(_addrCore(x.address)))));
const propMatches=codeMatches.length?codeMatches:addrMatches;
const ambiguous=propMatches.length>1;

if(type==='user'&&isInternal&&/^(點餐|訂餐|報名)[\s:：]/.test(text)){
db.groupMsgs=db.groupMsgs||[];db.groupMsgs.push({g:'dm',u:src.userId||id,name:(sender&&sender.name)||'成員',text,at:Date.now()});db.groupMsgs=db.groupMsgs.slice(-1000);save();
await lineReply(ev.replyToken,'✅ 已記錄：'+text+'\n群組 @我打「點餐統計」或「報名統計」就會列名單。');}
else if(/^(綁定|綁定ID|綁定 ID)$/.test(text)){
await lineReply(ev.replyToken,'✅ 綁定收到\n'+(sender&&sender.name?sender.name+'，':'')+'你的 LINE 已記錄到弘天團隊系統。\n請等管理員在後台設定身分，設定完成就能使用內部功能。');}
else if(/^(指令|說明|幫助|help)$/i.test(text)){
if(!isInternal)await lineReply(ev.replyToken,'指令說明只有內部人員可以使用，請先綁定並設定身分。');
else await lineReply(ev.replyToken,'🔎 弘天鑰匙管理指令\n・大馬路100號 狀態查詢\n・大馬路100號 誰借的\n・借出清單：全部借出中\n・我的借出：自己承辦被借走的\n・待確認：待確認歸還清單\n・待審核：待審核清單\n・排行：本週借閱排行\n・統計：物件／借出／待確認／逾時數量\n・逾時清單、到期清單、我的到期\n・我的物件、今日借出\n・大馬路100號 價格／誰承辦\n・屋主回報 大馬路100號：產生回報屋主文字\n・本週回報：自己物件本週帶看彙總\n・久未帶看：14天沒人帶看的物件\n・查借用人 王小明、查地址 大馬\n・我的待審核、本月統計、上月統計、今日彙總\n・大馬路100號 承辦改王小明（主管／秘書直接改，業務送審核）\n・借 大馬路100號 鑰匙＋產調\n・還 大馬路100號 鑰匙＋產調\n・登記：物件拍攝登記連結');
}
else if(/^(待確認|待確認歸還|待審核|排行|借閱排行)$/.test(text)){
if(!isInternal)await lineReply(ev.replyToken,'只有內部人員可以使用，請先綁定並設定身分。');
else if(text.startsWith('待確認')){
const recs=db.records.filter(r=>r.status==='待確認歸還'&&db.properties.some(p=>p.code===r.code));
await lineReply(ev.replyToken,recs.length?'↩️ 待確認歸還（'+recs.length+' 件）\n'+recs.slice(0,20).map(r=>{const p=db.properties.find(x=>x.code===r.code)||{};return '・'+p.address+' '+(r.itemType==='doc'?'產調':'鑰匙')+'：'+r.name+'（'+r.store+'）'}).join('\n'):'↩️ 目前沒有待確認歸還。');
}else if(text==='待審核'){
const revs=(db.reviews||[]).filter(r=>r.status==='待審核');
await lineReply(ev.replyToken,revs.length?'📋 待審核（'+revs.length+' 件）\n'+revs.slice(0,20).map(r=>'・'+r.address+'：'+r.type+'（承辦 '+r.agent+'）').join('\n')+'\n請到後台「待審核」核准或退回。':'📋 目前沒有待審核。');
}else{
const weekAgo=Date.now()-7*86400e3,wr=db.records.filter(r=>new Date(r.borrowedAt)>weekAgo);
const rank=(key)=>{const m={};wr.forEach(r=>{const k=key(r);if(k)m[k]=(m[k]||0)+1});return Object.entries(m).sort((x,y)=>y[1]-x[1]).slice(0,5).map(([k,v])=>k+' '+v+'次').join('、')||'尚無'};
await lineReply(ev.replyToken,'🏆 本週借閱排行\n最常借同業：'+rank(r=>r.store)+'\n最常借的人：'+rank(r=>r.name)+'\n最熱門物件：'+rank(r=>{const p=db.properties.find(x=>x.code===r.code);return p?p.address:r.code}));
}
}
else if(ambiguous&&isInternal&&/(承辦改|承辦轉移|轉移承辦|改承辦|承辦換|價格|多少錢|誰承辦|承辦是誰)/.test(text)){
await lineReply(ev.replyToken,'這個地址有 '+propMatches.length+' 件物件，請改打物件編號，避免改錯：\n'+propMatches.map(x=>'・'+x.code+' '+x.address+'（承辦 '+(x.agent||'')+'）').join('\n')+'\n例如：「'+propMatches[0].code+' 承辦改王小明」');
}
else if(prop&&isInternal&&/(承辦改|承辦轉移|轉移承辦|改承辦|承辦換)/.test(text)){
const m=text.match(/(?:承辦改|承辦轉移給|承辦轉移|轉移承辦給|轉移承辦|改承辦為|改承辦|承辦換成|承辦換)\s*([^\s，。]+)/);
const newName=m?m[1].trim():'';
const contact=(db.lineContacts||[]).find(c=>c.name===newName&&['業務','主管'].includes(c.role));
if(!newName)await lineReply(ev.replyToken,'請打例如：\n大馬路100號 承辦改王小明');
else if(!contact)await lineReply(ev.replyToken,'找不到業務／主管「'+newName+'」，請確認姓名是否正確，或先請他綁定 LINE 並設定身分。');
else if(sender.role==='主管'||sender.role==='秘書'){
const old=prop.agent||'未設定';prop.agent=newName;prop.agentLineId=contact.id;
db.audit=db.audit||[];db.audit.unshift({at:new Date().toISOString(),by:sender.name||sender.role,action:'承辦轉移',detail:prop.code+' '+old+' → '+newName});db.audit=db.audit.slice(0,500);save();
await lineReply(ev.replyToken,'✅ 承辦已轉移\n物件：'+prop.address+'\n原承辦：'+old+'\n新承辦：'+newName);
linePushAgentOnly('🏠 承辦轉移通知\n物件：'+prop.code+' '+prop.address+'\n你已成為新承辦人。',contact.id);
}else{
const review={id:crypto.randomUUID(),code:prop.code,address:prop.address,agent:prop.agent,type:'承辦轉移',text,proposed:{agent:newName,agentLineId:contact.id},status:'待審核',createdAt:new Date().toISOString()};
db.reviews=db.reviews||[];db.reviews.unshift(review);save();
await lineReply(ev.replyToken,'已送秘書審核\n物件：'+prop.address+'\n承辦轉移給：'+newName+'\n核准後系統自動更新。');
}
}

else if(/訂閱新物件|訂閱/.test(text)&&!isInternal){
db.subscribers=db.subscribers||[];if(!db.subscribers.includes(id))db.subscribers.push(id);save();
await lineReply(ev.replyToken,'✅ 已訂閱新物件通知'+'\n有新上架物件我們會第一時間通知你。想取消打「取消訂閱」。');}
else if(/取消訂閱/.test(text)&&!isInternal){
db.subscribers=(db.subscribers||[]).filter(x=>x!==id);save();
await lineReply(ev.replyToken,'已取消訂閱，謝謝你。');}
else if(isInternal&&(db.lineContacts||[]).some(c=>c.name&&c.name.length>=2&&text===c.name)){
const c=(db.lineContacts||[]).find(x=>x.name===text);
const mine=db.properties.filter(p=>p.agent===c.name&&['委託中','已延期'].includes(p.status));
const borrowed=mine.filter(p=>keyState(p.code,'key')||keyState(p.code,'doc'));
const expiring=mine.filter(p=>p.commissionEnd&&new Date(p.commissionEnd)-Date.now()<14*86400e3&&new Date(p.commissionEnd)>Date.now());
let msg='👤 '+c.name+'（'+(c.role||'')+(c.store?'・'+c.store:'')+'）'+'\n承辦物件：'+mine.length+' 件｜被借走：'+borrowed.length+' 件'+(['秘書','主管'].includes(sender&&sender.role)?'｜14天內到期：'+expiring.length+' 件':'');
if(mine.length&&(['秘書','主管'].includes(sender&&sender.role)||(sender&&sender.name===c.name)))msg+='\n\n'+mine.slice(0,15).map(p=>{const k=keyState(p.code,'key');return '・'+p.address+' '+(p.type||'')+' '+(p.price||'')+' 鑰匙'+(k?k.status+'（'+k.name+'）':'在店內')}).join('\n');
if(c.card)await lineReplyImage(ev.replyToken,c.card,msg);else await lineReply(ev.replyToken,msg);}
else if(!isInternal&&(db.lineContacts||[]).some(c=>c.name&&c.name.length>=2&&text.includes(c.name)&&['業務','主管'].includes(c.role))){
const c=(db.lineContacts||[]).find(x=>x.name&&text.includes(x.name)&&['業務','主管'].includes(x.role));
db.guestSeek=db.guestSeek||{};db.guestSeek[id]=c.name;save();
if(c.card)await lineReplyImage(ev.replyToken,c.card,'這是 '+c.name+' 的名片。'+'\n請留下你的姓名和聯絡電話，我們馬上通知 '+c.name+' 與你聯絡。');
else await lineReply(ev.replyToken,'好的，我們馬上通知 '+c.name+'。'+'\n請留下你的姓名和聯絡電話，'+c.name+' 會盡快與你聯絡。');}
else if(/^(查凶宅|查物件|上網查|查法拍|法拍|實價登錄|查實價|實價|實登)\s*/.test(text)){
if(!isInternal)await lineReply(ev.replyToken,'這是內部功能，只有秘書、主管、業務可以使用。');
else{
const addr=text.replace(/^(查凶宅|查物件|上網查|查法拍|法拍|實價登錄|查實價|實價|實登)\s*/,'').trim();const mode=/法拍/.test(text)?'法拍':/實價|實登/.test(text)?'實價登錄':'凶宅';
if(!addr)await lineReply(ev.replyToken,'請打：查凶宅 花蓮縣吉安鄉範例路1號');
else if(!db.settings.geminiKey)await lineReply(ev.replyToken,'AI還沒啟用，請先填 Gemini 金鑰。');
else{
db.searchCache=db.searchCache||{};
if(mode==='實價登錄'){
try{
const _csv=await (await fetch('https://plvr.land.moi.gov.tw/DownloadSeason?season=114S4&fileName=u_lvr_land_a.csv')).text();
const _rows=_csv.split('\n').filter(r=>r.includes(addr.replace(/號.*/,'').slice(-6))).slice(0,8);
if(_rows.length){await lineReply(ev.replyToken,'🏠 '+addr+' 實價登錄（內政部）\n'+_rows.map(r=>r.split(',').slice(0,8).join(' ')).join('\n').slice(0,900));return}
}catch(e){}}const _ck=mode+addr;const _c=db.searchCache[_ck];
if(_c&&Date.now()-_c.at<7*86400e3)await lineReply(ev.replyToken,'🔎 '+addr+'\n'+_c.out);
else{await lineReply(ev.replyToken,'🔎 正在查「'+addr+'」，查好直接給你答案。');
(async()=>{try{
const prompt='請用 Google 搜尋查「'+addr+'」的'+mode+'公開資訊。只能根據搜尋結果回答，不要編造，簡短列重點（日期、價格、坪數），查不到寫查無公開紀錄。';
for(const model of ['gemini-3.5-flash-lite']){
const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':db.settings.geminiKey},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],tools:[{google_search:{}}],generationConfig:{maxOutputTokens:400}})});
const d=await r.json();const out=d.candidates&&d.candidates[0]&&d.candidates[0].content.parts.map(x=>x.text||'').join('').trim();
if(out){db.searchCache[_ck]={at:Date.now(),out:out.slice(0,800)};save();await pushOne('🔎 上網比對結果\n'+addr+'\n'+out.slice(0,800),id);break}}
}catch(e){await pushOne('上網比對失敗，請稍後再試。',id)}})();}}}}
else if(/(謄本|地籍圖|建物成果圖|成果圖|國有承租租約|租約)/.test(text)){
if(!isInternal)await lineReply(ev.replyToken,'這是內部資料，只有秘書、主管、業務可以查詢。');
else{
const kind=/謄本/.test(text)?'謄本':/地籍圖/.test(text)?'地籍圖':/成果圖/.test(text)?'建物成果圖':'國有承租租約';
const q=text.replace(/謄本|地籍圖|建物成果圖|成果圖|國有承租租約|租約|查詢|查|\s/g,'');
const matches=db.properties.filter(x=>x.code===q||(x.address&&x.address.replace(/\s/g,'').includes(q))||((x.landSection||'')+(x.landNo||'')===q)||((x.landCounty||'')+(x.landTown||'')+(x.landSection||'')+(x.landNo||'')===q));
if(!q||matches.length!==1)await lineReply(ev.replyToken,matches.length>1?'符合多筆，請打完整一點（含樓層/戶別）：\n'+matches.slice(0,5).map(p=>p.code+' '+p.address).join('\n'):'查'+kind+'打路段門牌就好，例如：\n東里一街192 謄本\n東里一街192號3樓之1 謄本\n吉安段123-4 地籍圖');
else{const p=matches[0];let url=(p.docs||{})[kind];if(Array.isArray(url)){await lineReply(ev.replyToken,'📄 '+p.code+' '+p.address+' '+kind+' 共 '+url.length+' 張\nPDF下載：https://hongtian-key-system.fly.dev/docpdf/'+encodeURIComponent(p.code)+'/'+encodeURIComponent(kind));url=null}
if(url&&!url.endsWith('.pdf'))await lineReplyImage(ev.replyToken,url,'📄 '+p.code+' '+p.address+' '+kind);
else if(url)await lineReply(ev.replyToken,p.code+' '+p.address+' 的'+kind+'是 PDF，LINE 沒辦法直接傳 PDF 檔案，請到後台改上傳 JPG 圖檔。');
else await lineReply(ev.replyToken,p.code+' '+p.address+' 尚未上傳'+kind+'，請到後台物件卡片上傳 JPG 圖檔。');}}}
else if(/^(比價|查比價|比對價格)\s*/.test(text)){
if(!isInternal)await lineReply(ev.replyToken,'這是內部功能，只有秘書、主管、業務可以使用。');
else{
const q=text.replace(/^(比價|查比價|比對價格)\s*/,'').trim();
const matches=q?db.properties.filter(x=>x.code===q||(x.address&&x.address.includes(q))):db.properties.filter(x=>x.status==='委託中'||x.status==='已延期');
if(!matches.length)await lineReply(ev.replyToken,'查無物件。打「比價」比全部，或「比價 東里一街192」。');
else{await lineReply(ev.replyToken,'🔎 正在比對 '+matches.length+' 件，查好推播給你。');
(async()=>{for(const p of matches.slice(0,10)){try{
const prompt='請用 Google 搜尋花蓮房仲網站（591、永慶、住商、台灣房屋、信義）找同一物件或同路段同類型物件的開價。地址：'+p.address+'，類型：'+(p.type||'')+'，建坪：'+(p.buildPing||'')+'，地坪：'+(p.landPing||'')+'，格局：'+(p.layout||'')+'，土地：'+(p.landCounty||'')+(p.landTown||'')+(p.landSection||'')+(p.landNo||'')+'，我們開價：'+p.price+'。土地/建地/農地只比同地段、同地坪（坪數相同或接近）的地，坪數差很多不要比；列出對方地段、地坪、總價、每坪單價，我們每坪單價=總價÷地坪。找不到同地段同坪數就寫查無相同條件，不要拿別地段湊。只能根據搜尋結果，不要編造。格式：\n🏠 '+p.address+' 我們 '+p.price+'\n其他開價：（品牌+價格，查不到寫查無）\n結論：（比我們低/差不多/比我們高/查無）';
const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':db.settings.geminiKey},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],tools:[{google_search:{}}],generationConfig:{maxOutputTokens:400}})});
const d=await r.json();const out=d.candidates&&d.candidates[0]&&d.candidates[0].content.parts.map(x=>x.text||'').join('').trim();
await pushOne('💰 比價結果\n'+(out||p.address+' 查無其他開價').slice(0,900),id);
}catch(e){await pushOne('比價失敗：'+p.address,id)}}})();}}}
else if(/^(業績|營運報表|今日報表|額度|推播額度|客資|客人清單)$/.test(text)){
if(!isInternal)await lineReply(ev.replyToken,'這是內部功能，只有秘書、主管、業務可以使用。');
else if(/額度/.test(text))await lineReply(ev.replyToken,['秘書','主管'].includes(sender.role)?'本月 LINE 推播：'+(db.settings.lineCount||0)+' / 200 則':'額度查詢限秘書、主管。');
else if(/客資|客人/.test(text)){const list=(db.guestNeeds||[]).slice(0,15);await lineReply(ev.replyToken,list.length?'🆕 客人需求（最新15筆）\n'+list.map(x=>'・'+x.name+' '+(x.phone||'')+' '+x.text.slice(0,40)+(x.done?'（已處理）':'')).join('\n'):'目前沒有客人需求。')}
else if(/報表/.test(text)){const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});const tb=db.records.filter(r=>new Date(r.borrowedAt).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'})===today).length;const out=db.records.filter(r=>r.status==='借出中').length;const pend=db.records.filter(r=>r.status==='待確認歸還').length;const gn=(db.guestNeeds||[]).filter(x=>new Date(x.at).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'})===today).length;await lineReply(ev.replyToken,'📊 今日營運\n今天借出 '+tb+' 件・借出中 '+out+'・待確認 '+pend+'\n今天新客人 '+gn+' 位\n委託中物件 '+db.properties.filter(x=>x.status==='委託中').length+' 件')}
else{const mine=db.properties.filter(x=>x.agent===(sender&&sender.name));const sold=db.properties.filter(x=>x.agent===(sender&&sender.name)&&x.status==='已成交').length;await lineReply(ev.replyToken,'👤 '+(sender&&sender.name)+' 業績\n承辦物件 '+mine.length+' 件・已成交 '+sold+' 件\n被借走 '+db.records.filter(r=>mine.some(p=>p.code===r.code)&&r.status==='借出中').length+' 件')}}
else if(/^(.{2,4})\s*鑰匙$/.test(text)&&isInternal){
const nm=text.match(/^(.{2,4})\s*鑰匙$/)[1].trim();
const mine=db.properties.filter(x=>x.agent===nm);
const out=db.records.filter(r=>mine.some(p=>p.code===r.code)&&(r.status==='借出中'||r.status==='待確認歸還'));
await lineReply(ev.replyToken,out.length?'🔑 '+nm+' 被借出的鑰匙\n'+out.map(r=>{const p=db.properties.find(x=>x.code===r.code);return '・'+(p?p.address:r.code)+' '+(r.item==='key'?'鑰匙':'產調')+' '+r.name+'（'+r.store+'）'+r.phone}).join('\n'):nm+' 目前沒有鑰匙被借出。');}
else if(/追蹤/.test(text)){
db.tracks=db.tracks||[];db.tracks.push({id,text,at:Date.now()});save();
await lineReply(ev.replyToken,'✅ 已幫您追蹤「'+text.replace('我想自動追蹤','').trim()+'」\n有符合預算或降價的物件，我會推播通知您 🔔');}
else if(/^(值班|今天值班|今天誰值班|誰值班|值班人員|值班業務)$/.test(text)){
const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});
const lines=['吉安和平','重劃和平'].map(store=>{const v=((db.duty||{})[store]||{})[today];const ids=Array.isArray(v)?v:(v?[v]:[]);const names=ids.map(id=>{if(String(id).startsWith('name:'))return String(id).slice(5);const c=(db.lineContacts||[]).find(x=>x.id===id);return c?c.name:id}).filter(Boolean);return '【'+store+'店】'+(names.length?names.join('、'):'弘天團隊為你服務')});
await lineReply(ev.replyToken,'🗓️ 今天值班業務\n'+lines.join('\n')+'\n請留下姓名和電話，專人馬上與你聯絡。');}
else if(/名片/.test(text)){
const who=(db.lineContacts||[]).filter(c=>c.name&&c.card&&text.includes(c.name));
if(who.length)await lineReplyImage(ev.replyToken,who[0].card,who[0].name+' 的名片，請查收。有任何買賣房屋問題歡迎聯絡！');
else{const names=(db.lineContacts||[]).filter(c=>c.card&&c.name).map(c=>c.name);
await lineReply(ev.replyToken,names.length?'請打業務姓名＋名片，例如「'+names[0]+'名片」。\n目前有名片的業務：'+names.join('、'):'目前尚未上傳業務名片，請來電 03-8460888，我們馬上為您服務。');}}
else if(/(公司在哪|你們在哪|地址在哪|店在哪|怎麼去|電話|傳真|店長|營業時間|幾點開|幾點關)/.test(text)){
let ans='';
if(/傳真/.test(text))ans='📠 傳真\n吉安和平店：03-8465333\n重劃和平店：03-8572777\n也可以直接把文件拍照傳到這裡，我們馬上處理。';
else if(/店長/.test(text))ans='👤 店東\n弘天團隊店東：唐嘉萍\n吉安和平店、重劃和平店皆由唐嘉萍店東帶領，買賣房屋歡迎來電 03-8460888。';
else if(/電話/.test(text))ans='永慶不動產｜弘天團隊\n\n【吉安和平店】\n電話：03-8460888\n傳真：03-8465333\n地址：花蓮縣吉安鄉和平路一段6號\n導航：https://www.google.com/maps/search/'+encodeURIComponent('弘天不動產 永慶吉安和平店')+'\n\n【重劃和平店】\n電話：03-8576777\n傳真：03-8572777\n地址：花蓮縣吉安鄉和平路一段12號\n導航：https://www.google.com/maps/search/'+encodeURIComponent('弘威不動產 永慶重劃和平店');
else if(/營業時間|幾點/.test(text))ans='🕘 營業時間\n每天 09:00–21:00，全年無休。\n地址：花蓮縣吉安鄉和平路一段6號\n電話：03-8460888';
else ans='永慶不動產｜弘天團隊\n\n【吉安和平店】\n地址：花蓮縣吉安鄉和平路一段6號\n電話：03-8460888\n導航：https://www.google.com/maps/search/'+encodeURIComponent('弘天不動產 永慶吉安和平店')+'\n\n【重劃和平店】\n地址：花蓮縣吉安鄉和平路一段12號\n電話：03-8576777\n導航：https://www.google.com/maps/search/'+encodeURIComponent('弘威不動產 永慶重劃和平店');
await lineReply(ev.replyToken,ans);}
else if(/(房貸|貸款|頭期款|自備款|仲介費|服務費|費用多少|稅|實價|估價|斡旋|簽約|交屋|委託|賣房流程|買房流程|看屋|帶看|租屋|出租|抽獎|十週年|學區|停車)/.test(text)&&!isInternal){
let ans='';
if(/抽獎|十週年/.test(text))ans='🎉 弘天十週年慶\n即日起至 116/3/31，買房成交簽約就可抽新台幣10萬元現金，人人有獎，多項好禮等你帶回家！\n想看物件直接打字告訴我們需求。';
else if(/房貸|貸款|頭期款|自備款/.test(text))ans='🏦 房貸與頭期款\n一般自備款約總價2-3成，貸款成數依個人信用與物件條件而定。\n請一次留下：姓名、電話、總預算、自備款、想找區域，專人幫你配物件並試算。';
else if(/仲介費|服務費|費用/.test(text))ans='💰 費用說明\n仲介服務費依成交價與委託約定收取，簽約前都會白紙黑字說明清楚，沒有隱藏費用。\n歡迎來電 03-8460888 詳細諮詢。';
else if(/稅/.test(text))ans='🧾 稅費諮詢\n買房主要稅費有契稅、印花稅、登記規費；賣房涉及土地增值稅與房地合一稅，依持有年限不同。\n留下物件資訊，我們幫你概算。';
else if(/實價/.test(text))ans='📊 實價登錄\n我們可以幫你查周邊實價登錄行情，買賣都不吃虧。\n打字告訴我們想查的路段或社區名稱。';
else if(/估價/.test(text))ans='🏷️ 免費評估\n請一次留下：1️⃣姓名 2️⃣電話 3️⃣物件地址 4️⃣類型（透天／華廈／土地）5️⃣方便聯絡時間\n專人免費到府評估。';
else if(/斡旋|簽約|交屋/.test(text))ans='✍️ 交易流程\n看屋喜歡→下斡旋議價→簽約付定金→貸款對保→完稅過戶→交屋。\n每一步我們都會陪同辦理，留下電話專人說明。';
else if(/委託|賣房流程/.test(text))ans='🏠 委託賣房流程\n免費評估→簽委託書→拍照上架推廣→帶看回報→議價成交。\n留下地址和電話，專人到府說明。';
else if(/買房流程/.test(text))ans='🔑 買房流程\n確認需求預算→配對帶看→下斡旋→簽約→貸款→過戶交屋。\n直接打字告訴我們預算和區域，馬上幫你配物件。';
else if(/租屋|出租/.test(text))ans='🏘️ 租屋服務\n為了減少來回詢問，請一次留下：\n1️⃣ 姓名\n2️⃣ 電話\n3️⃣ 想租區域\n4️⃣ 預算（月租）\n5️⃣ 房型（套房／2房／3房／透天）\n6️⃣ 入住時間\n專人收到馬上幫你配對回覆。';
else if(/學區|停車/.test(text))ans='🎒 學區／停車諮詢\n告訴我們你在意的學校或停車需求，我們配對符合的物件給你。';
else ans='📅 預約看屋\n請一次留下：1️⃣姓名 2️⃣電話 3️⃣想看的物件 4️⃣方便日期時間\n我們盡快確認帶看。';
await lineReply(ev.replyToken,ans);}
else if(/^(最新物件|買房諮詢|賣房評估|預約賞屋|影音賞屋|影片|看影片|聯絡我們|找房子|賣房子|我想買房諮詢.*|我想賣房評估.*|我想賣房估價.*|我想預約賞屋.*|.*聯絡我們.*|.*吉安和平店.*)$/.test(text)){
const menuReply={'影片':'🎬 弘天團隊物件影片\n最新 Reels 都在這裡：\nhttps://www.facebook.com/share/r/1CapNbxCn2/','看影片':'🎬 弘天團隊物件影片\n最新 Reels 都在這裡：\nhttps://www.facebook.com/share/r/1CapNbxCn2/',
'最新物件':'🏠 弘天團隊最新物件\nhttps://shop.yungching.com.tw/038460888/list\n點連結看全部物件，喜歡的直接截圖傳給我們幫你約看。',
'找房子':'🏠 弘天團隊最新物件\nhttps://shop.yungching.com.tw/038460888/list\n點連結看全部物件，喜歡的直接截圖傳給我們幫你約看。',
'買房諮詢':'💬✨ 買房諮詢 ✨💬\n\n請問想找什麼區域呢？🏠\n預算大約多少？💰\n請留下姓名電話 📱\n今日值班人員馬上為您服務 🙋',
'賣房評估':'🏷️✨ 賣房免費評估 ✨🏷️\n\n請問物件在哪個區域呢？📍\n類型是透天／華廈／土地？🏠\n請留下姓名電話 📱\n今日值班人員馬上為您服務 🙋',
'賣房子':'🏷️ 賣房免費評估\n請打字留下：\n1️⃣ 物件地址\n2️⃣ 類型（透天／華廈／土地）\n3️⃣ 聯絡電話\n專人會盡快與你聯絡評估。',
'預約賞屋':'📅✨ 預約賞屋 ✨📅\n\n想看哪個物件呢？🏠\n方便的時間是？🕘\n請留下姓名電話 📱\n今日值班人員馬上為您服務 🙋',
'影音賞屋':'🎬 影音賞屋\n弘天團隊最新物件影片都在 Facebook Reels：\nhttps://www.facebook.com/share/r/1CapNbxCn2/\n想看哪一間直接打字告訴我們。',
'聯絡我們':'📞✨ 聯絡我們 ✨📞\n\n🏠 永慶不動產吉安和平店\n📍 花蓮縣吉安鄉和平路一段6號\n☎️ 03-8460888\n\n🏠 永慶不動產重劃和平店\n📍 花蓮縣吉安鄉和平路一段12號\n☎️ 03-8576777\n\n🕘 每天 09:00-21:00\n💬 直接打字留言，我們馬上回覆！'};
await lineReply(ev.replyToken,menuReply[text]||menuReply[/買房/.test(text)?'買房諮詢':/賣房|估價|評估/.test(text)?'賣房評估':/預約/.test(text)?'預約賞屋':'聯絡我們']);}
else if(/^(物件拍攝登記|拍攝登記|物件登記|登記|影音登記)$/.test(text)){
if(!isInternal)await lineReply(ev.replyToken,'這是內部功能，請先綁定並設定身分。');
else await lineReply(ev.replyToken,'📸 弘天影音組｜物件拍攝登記\nhttps://property-photo-desk-xm.mufan42.chatgpt.site\n點連結填寫登記即可。');}
else if(/^(統計|逾時清單|到期清單|我的到期|我的物件|今日借出|今天借出|我的待審核|本月統計|上月統計|今日彙總|每日彙總|本週回報|久未帶看)$/.test(text)||/^屋主回報\s*/.test(text)||/^(查借用人|查地址)\s*/.test(text)){
if(!isInternal)await lineReply(ev.replyToken,'只有內部人員可以使用，請先綁定並設定身分。');
else if(/^屋主回報\s*/.test(text)){
const q=text.replace(/^屋主回報\s*/,'').trim();
const matches=db.properties.filter(p=>p.code===q||p.address.includes(q));
if(!q||!matches.length)await lineReply(ev.replyToken,'找不到物件，請打「屋主回報 地址或編號」，例如：屋主回報 大馬路100號');
else if(matches.length>1&&!matches.some(p=>p.code===q))await lineReply(ev.replyToken,'找到多個物件，請用編號：\n'+matches.slice(0,5).map(p=>'・屋主回報 '+p.code+'（'+p.address+'）').join('\n'));
else{const _p=matches.find(p=>p.code===q)||matches[0];if(sender.role==='業務'&&!(_p.agentLineId===id||(sender.name&&_p.agent===sender.name)))await lineReply(ev.replyToken,'屋主回報只能查自己承辦的物件，請洽承辦、秘書或主管。');else await lineReply(ev.replyToken,ownerReport(_p)+'\n\n🖼️ 屋主週報圖（點開長按存圖傳屋主）：\nhttps://hongtian-key-system.fly.dev/weekly-img/'+docToken(_p.code,'weekly'))}
}else if(text==='本週回報'){
const mine=db.properties.filter(p=>['委託中','已延期'].includes(p.status)&&(p.agentLineId===id||(sender.name&&p.agent===sender.name)));
const list=(mine.length?mine:(sender.role==='業務'?[]:db.properties.filter(p=>['委託中','已延期'].includes(p.status))));
await lineReply(ev.replyToken,'📋 本週回報'+(mine.length?'（你承辦 '+list.length+' 件）':'（全部委託中 '+list.length+' 件）')+'\n'+list.slice(0,20).map(p=>{
const wk=db.records.filter(r=>r.code===p.code&&r.itemType==='key'&&Date.now()-new Date(r.borrowedAt)<7*86400e3).length;
return '・'+p.address+'：本週 '+wk+' 組'+(wk>=3?' 🔥':wk===0?'（久未帶看）':'')}).join('\n')+'\n\n打「屋主回報 地址」產生回報文字。');
}else if(text==='久未帶看'){
const list=db.properties.filter(p=>['委託中','已延期'].includes(p.status)&&(sender.role!=='業務'||p.agentLineId===id||(sender.name&&p.agent===sender.name))).map(p=>{
const recs=db.records.filter(r=>r.code===p.code&&r.itemType==='key');
const last=recs[recs.length-1];
const days=last?Math.floor((Date.now()-new Date(last.borrowedAt))/86400e3):999;
return{p,days,last}}).filter(x=>x.days>=14).sort((a,b)=>b.days-a.days);
await lineReply(ev.replyToken,list.length?'⚠️ 久未帶看（14天以上，'+list.length+' 件）\n'+list.slice(0,20).map(x=>'・'+x.p.address+'（承辦 '+x.p.agent+'）：'+(x.last?x.days+' 天沒帶看':'從未帶看')).join('\n')+'\n\n建議跟屋主回報、考慮調整價格。':'✅ 目前沒有 14 天以上沒帶看的委託物件。');
}else if(text==='今日彙總'||text==='每日彙總'){
const now=Date.now();
const out=db.records.filter(r=>r.status==='借出中'&&db.properties.some(p=>p.code===r.code));
const pend=db.records.filter(r=>r.status==='待確認歸還'&&db.properties.some(p=>p.code===r.code));
const over=out.filter(r=>now-new Date(r.borrowedAt)>(db.settings.overdueHours||10)*3600e3);
const expList=db.properties.filter(p=>p.commissionEnd&&['委託中','已延期'].includes(p.status)&&(new Date(p.commissionEnd+'T23:59:59+08:00')-now)<7*86400e3&&(new Date(p.commissionEnd+'T23:59:59+08:00')-now)>0);
const twDate=new Date(now).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});
await lineReply(ev.replyToken,'☀️ 今日彙總 '+twDate+'\n借出未還：'+out.length+' 件\n待確認歸還：'+pend.length+' 件\n逾時未還：'+over.length+' 件\n待審核：'+(db.reviews||[]).filter(r=>r.status==='待審核').length+' 件\n委託 7 天內到期：'+expList.length+' 件'+(expList.length?'\n'+expList.map(p=>'・'+p.address+'（'+p.commissionEnd+'，承辦 '+p.agent+'）').join('\n'):''));
}else if(text==='統計'){
const out=db.records.filter(r=>r.status==='借出中'&&db.properties.some(p=>p.code===r.code));
const pend=db.records.filter(r=>r.status==='待確認歸還'&&db.properties.some(p=>p.code===r.code));
const over=out.filter(r=>Date.now()-new Date(r.borrowedAt)>10*3600e3);
await lineReply(ev.replyToken,'📊 目前統計\n物件：'+db.properties.length+' 件\n借出中：'+out.length+' 件\n待確認歸還：'+pend.length+' 件\n逾時未還：'+over.length+' 件\n待審核：'+(db.reviews||[]).filter(r=>r.status==='待審核').length+' 件');
}else if(text==='逾時清單'){
const recs=db.records.filter(r=>r.status==='借出中'&&Date.now()-new Date(r.borrowedAt)>10*3600e3&&db.properties.some(p=>p.code===r.code));
await lineReply(ev.replyToken,recs.length?'⚠️ 逾時未還（'+recs.length+' 件）\n'+recs.slice(0,20).map(r=>{const p=db.properties.find(x=>x.code===r.code)||{};return '・'+p.address+' '+(r.itemType==='doc'?'產調':'鑰匙')+'：'+r.name+'（'+r.store+'）'+r.phone}).join('\n'):'⚠️ 目前沒有逾時未還。');
}else if(text==='到期清單'||text==='我的到期'){
const mine=text==='我的到期'||sender.role==='業務';
const list=db.properties.filter(p=>p.commissionEnd&&['委託中','已延期','已過期'].includes(p.status)&&(!mine||p.agentLineId===id||(sender.name&&p.agent===sender.name))&&(new Date(p.commissionEnd+'T23:59:59+08:00')-Date.now())<14*86400e3).sort((x,y)=>x.commissionEnd.localeCompare(y.commissionEnd));
await lineReply(ev.replyToken,list.length?'📅 '+(mine?'你承辦':'')+'委託到期清單（14天內／已過期 '+list.length+' 件）\n'+list.slice(0,20).map(p=>'・'+p.address+'：'+p.commissionEnd+'，承辦 '+p.agent+'，'+p.status).join('\n'):'📅 14天內沒有委託到期物件。');
}else if(text==='我的物件'){
const list=db.properties.filter(p=>(p.agentLineId===id||(sender.name&&p.agent===sender.name))&&!(sender.role==='業務'&&['已成交','委託結束','屋主不賣'].includes(p.status)));
await lineReply(ev.replyToken,list.length?'🏠 你承辦物件（'+list.length+' 件）\n'+list.slice(0,20).map(p=>{const k=keyState(p.code,'key');return '・'+p.address+'：'+p.status+'，鑰匙'+(k?k.status+'（'+k.name+'）':'在店內')+(p.price?'，'+p.price:'')}).join('\n')+(list.length>20?'\n還有 '+(list.length-20)+' 件，請到後台查看。':''):'🏠 查不到你承辦的物件，請確認姓名與 LINE 綁定是否一致。');
}else if(text==='今日借出'||text==='今天借出'){
const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});
const recs=db.records.filter(r=>new Date(r.borrowedAt).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'})===today&&db.properties.some(p=>p.code===r.code));
await lineReply(ev.replyToken,recs.length?'🔑 今日借出（'+recs.length+' 件）\n'+recs.slice(0,20).map(r=>{const p=db.properties.find(x=>x.code===r.code)||{};return '・'+p.address+' '+(r.itemType==='doc'?'產調':'鑰匙')+'：'+r.name+'（'+r.store+'），'+r.status}).join('\n'):'🔑 今天還沒有借出紀錄。');
}else if(text==='我的待審核'){
const list=(db.reviews||[]).filter(r=>(sender.name&&r.agent===sender.name)||db.properties.some(p=>p.code===r.code&&p.agentLineId===id));
const pend=list.filter(r=>r.status==='待審核');
await lineReply(ev.replyToken,list.length?'📋 你的審核進度（待審核 '+pend.length+' 件）\n'+list.slice(0,15).map(r=>'・'+r.address+'：'+r.type+'，'+r.status).join('\n'):'📋 你目前沒有送審紀錄。');
}else if(text==='本月統計'||text==='上月統計'){
const _now=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Taipei'}));
if(text==='上月統計')_now.setMonth(_now.getMonth()-1);
const m=_now.getFullYear()+'-'+String(_now.getMonth()+1).padStart(2,'0');
const recs=db.records.filter(r=>new Date(r.borrowedAt).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'}).slice(0,7)===m);
const over=recs.filter(r=>r.overdueNotified).length;
const cnt={};recs.forEach(r=>{const pr=db.properties.find(x=>x.code===r.code);const k=pr?pr.address:r.code;cnt[k]=(cnt[k]||0)+1});
const hot=Object.entries(cnt).sort((x,y)=>y[1]-x[1]).slice(0,5).map(([k,v])=>k+' '+v+'次').join('、')||'尚無';
await lineReply(ev.replyToken,'📊 '+(text==='上月統計'?'上月統計':'本月統計')+'（'+m+'）\n借出：'+recs.length+' 次\n逾時：'+over+' 次\n最熱門物件：'+hot);
}else if(/^查地址/.test(text)){
const q=text.replace(/^查地址\s*/,'').trim().replace(/\s/g,'');
const list=q?db.properties.filter(x=>((x.address&&x.address.replace(/\s/g,'').includes(q))||x.code.includes(q))&&!(sender.role==='業務'&&['已成交','委託結束','屋主不賣'].includes(x.status))):[];
await lineReply(ev.replyToken,q?(list.length?'🔎 符合「'+q+'」的物件（'+list.length+' 件）\n'+list.slice(0,15).map(x=>{const k=keyState(x.code,'key');return '・'+x.code+' '+x.address+'，承辦 '+(x.agent||'')+'，鑰匙'+(k?k.status+'（'+k.name+'）':'在店內')}).join('\n')+(list.length>15?'\n還有 '+(list.length-15)+' 件，請打更完整。':''):'查不到含「'+q+'」的物件。'):'請打「查地址 大馬」這樣查。');
}else{
const q=text.replace(/^查借用人\s*/,'').trim();
const recs=db.records.filter(r=>q&&(r.name.includes(q)||r.phone.includes(q)||r.store.includes(q)));
const over=recs.filter(r=>r.status==='借出中'&&Date.now()-new Date(r.borrowedAt)>10*3600e3).length;
await lineReply(ev.replyToken,q?(recs.length?'🔎 借用人「'+q+'」共借 '+recs.length+' 次，目前逾時 '+over+' 件\n'+recs.slice(-10).reverse().map(r=>{const p=db.properties.find(x=>x.code===r.code)||{};return '・'+new Date(r.borrowedAt).toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei'})+' '+p.address+' '+(r.itemType==='doc'?'產調':'鑰匙')+'，'+r.status}).join('\n'):'查不到「'+q+'」的借閱紀錄。'):'請打「查借用人 姓名」或電話。');
}
}
else if(isInternal&&/(委託到什麼時候|委託到何時|委託期限|委託到期|到期日)/.test(text)){
const core=text.replace(/委託到什麼時候|委託到何時|委託期限|委託到期|到期日|什麼時候|何時|\s/g,'');
const list=db.properties.filter(p=>p.address&&core&&p.address.replace(/\s/g,'').includes(core));
if(list.length===1){const p=list[0];const can=sender.role==='秘書'||sender.role==='主管'||p.agentLineId===(src.userId||id)||(sender.name&&p.agent===sender.name);
await lineReply(ev.replyToken,can?'📅 '+p.address+'\n承辦人：'+(p.agent||'')+'\n委託期間：'+(p.commissionStart||'未填')+' ～ '+(p.commissionEnd||'未填')+'\n物件狀態：'+p.status:'📅 '+p.address+'\n承辦人：'+(p.agent||'')+'\n委託期限只有承辦本人、秘書、主管可以查，請洽承辦。');}
else if(list.length>1)await lineReply(ev.replyToken,'找到 '+list.length+' 件，請打物件編號再問一次：\n'+list.slice(0,5).map(p=>'・'+p.code+' '+p.address).join('\n'));
else await lineReply(ev.replyToken,'查不到「'+core+'」這件物件，請確認地址。');}
else if(isInternal&&/(屋主電話|屋主姓名|屋主聯絡|屋主手機)/.test(text)){
const core=text.replace(/屋主電話|屋主姓名|屋主聯絡|屋主手機|\s/g,'');
const list=db.properties.filter(p=>p.address&&core&&p.address.replace(/\s/g,'').includes(core));
if(list.length===1){const p=list[0];const can=sender.role==='秘書'||sender.role==='主管'||p.agentLineId===(src.userId||id)||(sender.name&&p.agent===sender.name);
await lineReply(ev.replyToken,can?'📞 '+p.address+'\n屋主：'+(p.ownerName||'未填')+'\n屋主電話：'+(p.ownerPhone||'未填，請先在後台物件資料補上'):'📞 '+p.address+'\n承辦人：'+(p.agent||'')+'\n屋主電話只有承辦本人、秘書、主管可以查，請洽承辦。');}
else if(list.length>1)await lineReply(ev.replyToken,'找到 '+list.length+' 件，請打物件編號再問一次：\n'+list.slice(0,5).map(p=>'・'+p.code+' '+p.address).join('\n'));
else await lineReply(ev.replyToken,'查不到「'+core+'」這件物件，請確認地址。');}
else if(prop&&isInternal&&sender.role==='業務'&&['已成交','委託結束','屋主不賣'].includes(prop.status)&&/(價格|多少錢|誰承辦|承辦是誰)/.test(text)){await lineReply(ev.replyToken,'查不到這件物件，請洽秘書或主管。');}
else if(prop&&isInternal&&/(價格|多少錢|誰承辦|承辦是誰)/.test(text)){
await lineReply(ev.replyToken,'🏠 '+prop.address+'\n承辦人：'+(prop.agent||'')+'\n委託價格：'+(prop.price||'未填')+'\n物件狀態：'+prop.status+((sender.role==='秘書'||sender.role==='主管'||prop.agentLineId===id||(sender.name&&prop.agent===sender.name))?'\n委託期限：'+(prop.commissionEnd||'未填'):''));
}

else if(/(狀態查詢|查詢狀態|查狀態|誰借|在誰身上|在誰那邊|在誰那|誰那邊|在誰手上|鑰匙在誰|鑰匙在哪|產調在哪|鑰匙狀態|查鑰匙|在哪裡|在哪|借出清單|借出中清單|目前借出|我的借出|我的物件狀態)/.test(text)){
if(!isInternal){await lineReply(ev.replyToken,'狀態查詢只有內部人員可以使用，請先綁定並設定身分。')}
else{
const q=text.replace(/狀態查詢|查詢狀態|查狀態|誰借的|誰借走|誰借|在誰身上|在誰那邊|在誰那|誰那邊|在誰手上|鑰匙在誰那邊|鑰匙在誰|鑰匙在哪裡|鑰匙在哪|產調在哪裡|產調在哪|鑰匙狀態|查鑰匙|在哪裡|在哪|鑰匙|產調|借出清單|借出中清單|目前借出|我的借出|我的物件狀態/g,'').replace(/\s/g,'');
const listAll=/借出清單|借出中清單|目前借出/.test(text)&&!q;
const mine=/我的借出|我的物件狀態/.test(text);
if(listAll||mine){
const recs=db.records.filter(r=>['借出中','待確認歸還'].includes(r.status)&&db.properties.some(p=>p.code===r.code)&&(!mine||db.properties.some(p=>p.code===r.code&&(p.agentLineId===id||(sender.name&&p.agent===sender.name)))));
if(!recs.length){await lineReply(ev.replyToken,mine?'🔎 你承辦的物件目前沒有鑰匙或產調借出中。':'🔎 目前沒有鑰匙或產調借出中，全部在店內。')}
else{await lineReply(ev.replyToken,'🔎 '+(mine?'你承辦物件借出清單':'目前借出清單')+'（'+recs.length+' 件）\n'+recs.slice(0,20).map(r=>{const p=db.properties.find(x=>x.code===r.code)||{};const over=r.status==='借出中'&&Date.now()-new Date(r.borrowedAt)>10*3600e3;return '・'+p.address+' '+(r.itemType==='doc'?'產調':'鑰匙')+'：'+r.status+(over?'（逾時）':'')+'，'+r.name+'（'+r.store+'）'+(r.phone?' '+r.phone:'')+'，'+new Date(r.borrowedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})}).join('\n')+(recs.length>20?'\n還有 '+(recs.length-20)+' 件，請到後台查看。':''))}}
else if(!q){await lineReply(ev.replyToken,'請打地址或物件編號加「狀態查詢」，例如：\n大馬路100號 狀態查詢\n也可以打「借出清單」看全部借出中。')}
else{
const matches=db.properties.filter(x=>(x.code===q||q.includes(x.code)||(x.address&&x.address.replace(/\s/g,'').includes(q))||(x.address&&q.includes(x.address.replace(/\s/g,''))))&&!(sender.role==='業務'&&['已成交','委託結束','屋主不賣'].includes(x.status)));
if(!matches.length){await lineReply(ev.replyToken,'查不到「'+q+'」這個物件，請確認地址或物件編號。')}
else{
const fmt=(x)=>{
const kr=keyState(x.code,'key'),dr=keyState(x.code,'doc');
const ks=kr?kr.status+'，借用人：'+kr.name+'（'+kr.store+'）'+(kr.phone?' '+kr.phone:'')+'，借出：'+new Date(kr.borrowedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):((x.keyState||'在店內')==='未在店內'?'未在店內，洽承辦':'在店內，可以借出');
const ds=dr?dr.status+'，借用人：'+dr.name+'（'+dr.store+'）'+(dr.phone?' '+dr.phone:'')+'，借出：'+new Date(dr.borrowedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):((x.docState||'已列印')==='未列印'?'未列印，不能外借':'已列印，在店內');
const cnt=db.records.filter(r=>r.code===x.code&&r.itemType==='key').length;
const cnt30=db.records.filter(r=>r.code===x.code&&r.itemType==='key'&&Date.now()-new Date(r.borrowedAt)<30*86400e3).length;
return '物件：'+x.code+' '+x.address+'\n承辦人：'+(x.agent||'')+'\n物件狀態：'+x.status+'\n鑰匙：'+ks+'\n產調：'+ds+'\n鑰匙已借出：'+cnt+' 次（近30天 '+cnt30+' 次）'};
await lineReply(ev.replyToken,'🔎 狀態查詢\n'+matches.slice(0,5).map(fmt).join('\n\n')+(matches.length>5?'\n\n還有 '+(matches.length-5)+' 筆，請打更完整地址。':''));}
}}
}
else if(ambiguous&&(isInternal||isAgent)&&(/^(借|還|歸還)\s/.test(text)||/(延期|續約|不賣|收回|成交|降價)/.test(text))){
await lineReply(ev.replyToken,'這個地址有 '+propMatches.length+' 件物件，請改打物件編號，避免借還／回報錯物件：\n'+propMatches.map(x=>'・'+x.code+' '+x.address+'（承辦 '+(x.agent||'')+'）').join('\n')+'\n例如：「借 '+propMatches[0].code+' 鑰匙」');
}
else if(prop&&isInternal&&/^借\s/.test(text)&&/(鑰匙|產調)/.test(text)){
const items=[];if(/鑰匙/.test(text))items.push('key');if(/產調/.test(text))items.push('doc');
const blocked=items.find(t=>keyState(prop.code,t)||(t==='key'&&(prop.keyState||'在店內')!=='在店內')||(t==='doc'&&(prop.docState||'已列印')!=='已列印'));
if(blocked){await lineReply(ev.replyToken,'無法借出：'+(blocked==='key'?'鑰匙':'產調')+'目前不可借（已借出／未在店內／未列印）。\n物件：'+prop.code+' '+prop.address)}
else{const recs=items.map(t=>{const r={id:crypto.randomUUID(),code:prop.code,itemType:t,name:sender.name||'內部人員',phone:'',store:'弘天團隊（內部）',status:'借出中',borrowedAt:new Date().toISOString()};db.records.push(r);return r});
save();notifyBorrow(prop,recs);
await lineReply(ev.replyToken,'🔑 已借出：'+items.map(t=>t==='key'?'鑰匙':'產調').join('＋')+'\n物件：'+prop.code+' '+prop.address+'\n系統已顯示已借出，並通知承辦。\n地圖：'+mapLink(prop))}
}
else if(prop&&isInternal&&/^(還|歸還)\s/.test(text)&&/(鑰匙|產調)/.test(text)){
const items=[];if(/鑰匙/.test(text))items.push('key');if(/產調/.test(text))items.push('doc');
const recs=items.map(t=>keyState(prop.code,t)).filter(r=>r&&r.status==='借出中');
if(!recs.length){await lineReply(ev.replyToken,'無法歸還：目前沒有借出中的'+items.map(t=>t==='key'?'鑰匙':'產調').join('＋')+'。\n物件：'+prop.code+' '+prop.address)}
else{for(const r of recs){r.status='待確認歸還';r.returnRequestedAt=new Date().toISOString()}save();
await lineReply(ev.replyToken,'↩️ 已申請歸還：'+recs.map(r=>r.itemType==='doc'?'產調':'鑰匙').join('＋')+'\n物件：'+prop.code+' '+prop.address+'\n系統已顯示待確認歸還，請店內人員確認後完成歸還。')}}
else if(prop&&(isAgent||(isInternal&&/降價/.test(text)))&&/(延期|續約|不賣|收回|成交|借出|歸還|在店內|委託|降價|價格|萬)/.test(text)){
let types=[],proposed={};
let dm=text.match(/(20\d{2})[-\/](\d{1,2})[-\/](\d{1,2})/)||text.match(/(20\d{2})年(\d{1,2})月(\d{1,2})日?/);
if(!dm){const rm=text.match(/(?:民國)?(1\d{2})[-\/年](\d{1,2})[-\/月](\d{1,2})日?/);
if(rm)dm=[rm[0],String(+rm[1]+1911),rm[2],rm[3]]}
const pm=text.match(/(?:降價|價格|委託價|改價)[^\d]{0,6}([\d,]+(?:\.\d+)?)\s*(萬|元)?/)||text.match(/([\d,]+(?:\.\d+)?)\s*萬/);
if(/延期|續約|委託.*(到|至|改|變)/.test(text)&&dm){types.push('委託時效變更');proposed.status='已延期';proposed.commissionEnd=`${dm[1]}-${dm[2].padStart(2,'0')}-${dm[3].padStart(2,'0')}`}
if(pm&&/降價|價格|委託價|改價|萬/.test(text)){types.push('委託價格契變');proposed.price=pm[1].replace(/,/g,'')+(pm[2]==='元'?'元':'萬')}
if(!types.length&&/收回/.test(text)){types.push('屋主收回（委託結束）');proposed={status:'委託結束'}}
else if(!types.length&&/不賣/.test(text)){types.push('屋主不賣');proposed={status:'屋主不賣'}}
else if(!types.length&&/成交/.test(text)){types.push('已成交');proposed={status:'已成交'}}
else if(!types.length&&/借出/.test(text)){types.push('鑰匙借出回報');proposed={note:'承辦回報鑰匙已借出'}}
else if(!types.length&&/歸還|在店內/.test(text)){types.push('鑰匙在店內回報');proposed={note:'承辦回報鑰匙在店內'}}
const type=types.join('＋')||'狀態回報';
const review={id:crypto.randomUUID(),code:prop.code,address:prop.address,agent:prop.agent,type,text,proposed,status:'待審核',createdAt:new Date().toISOString()};
db.reviews.unshift(review);save();
await lineReply(ev.replyToken,`已收到回報\n物件：${prop.code} ${prop.address}\n回報內容：${text}\n已送秘書審核，核准後系統自動更新。`);
linePush(`待審核：承辦回報\n物件：${prop.code} ${prop.address}\n承辦人：${prop.agent}\n類型：${type}\n回報：${text}\n請到鑰匙管理後台「待審核」核准或退回。`,null);
}
else if(isInternal){
const ai=await aiReply(text,sender);
await lineReply(ev.replyToken,ai||fallbackReply(text,false)||(db.settings.geminiKey?'這個指令我看不懂':'AI 智能回覆還沒啟用：請管理員到後台 LINE 設定→推播與金鑰，填入 Gemini 金鑰後儲存。\n這個指令我看不懂，請確認格式，例如：\n・大馬路100號 狀態查詢\n・借出清單\n・借 大馬路100號 鑰匙＋產調\n・還 大馬路100號 鑰匙＋產調\n打「指令」看全部指令。'));
}
else if(/綁定|ID/i.test(text)&&text.length<10)await lineReply(ev.replyToken,'你的 LINE 推播 ID 是：\n'+id+'\n\n已記錄到弘天團隊鑰匙管理系統，請管理員到 LINE 設定頁選用。');
else{
const phone=(text.match(/09\d{8}/)||[])[0];
db.guestChats=db.guestChats||[];db.guestChats.unshift({at:new Date().toISOString(),name:(sender&&sender.name)||'客人',text:text.slice(0,200)});db.guestChats=db.guestChats.slice(0,300);
if(phone||/預算|想找|想買|想租|看屋|估價/.test(text)){
db.guestNeeds=db.guestNeeds||[];db.guestNeeds.unshift({id:Date.now()+'',at:new Date().toISOString(),name:(sender&&sender.name)||'客人',phone:phone||'',text:text.slice(0,200),done:false});db.guestNeeds=db.guestNeeds.slice(0,200);
const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});
const seekName=(db.guestSeek||{})[id];const seekC=seekName?(db.lineContacts||[]).find(c=>c.name===seekName):null;
let targets=[];
if(seekC)targets=[seekC.id];
else{targets=[]}
for(const t of targets)await pushOne((seekC?'🆕 有客人找你':'🆕 新客人需求')+'\n客人：'+((sender&&sender.name)||'客人')+(phone?'\n電話：'+phone:'')+'\n內容：'+text.slice(0,150),t);}
save();
const ai=await aiReply(text,sender,true);
await lineReply(ev.replyToken,ai||fallbackReply(text,true)||'您好，弘天團隊為您服務🏠\n想找房子直接打字告訴我們，例如「預算500萬想找吉安透天」，我們幫您配對店內物件。\n也可以點下方選單：最新物件／買房諮詢／賣房評估／預約賞屋。');
const _ph=[];db.properties.filter(x=>(x.status==='委託中'||x.status==='已延期')&&x.photos&&x.photos.length&&matchScore(x,text)>=3).slice(0,3);for(const p of _ph)await pushOneImage(id,p.photos[0]);}
if(false)await lineReply(ev.replyToken,'你的 LINE 推播 ID 是：\n'+id+'\n\n已記錄到弘天團隊鑰匙管理系統，請管理員到 LINE 設定頁選用。');}
db.lineContacts=db.lineContacts.slice(0,500);save();return send(res,200,{ok:true});}
if(p==='/api/setup-status')return send(res,200,{needsSetup:!db.settings.adminPinHash});
if(p==='/api/setup'&&req.method==='POST'){const b=await body(req);
if(db.settings.adminPinHash)return send(res,400,{error:'已設定過 PIN'});
if(!b.adminPin||!b.staffPin)return send(res,400,{error:'請填管理員與店內人員 PIN'});
db.settings.adminPinHash=hash(b.adminPin);db.settings.staffPinHash=hash(b.staffPin);save();return send(res,200,{ok:true});}
if(p==='/api/login'&&req.method==='POST'){const _ip=req.headers['x-forwarded-for']||req.socket.remoteAddress||'';global._loginTry=global._loginTry||{};const _t=global._loginTry[_ip]||{n:0,until:0};if(Date.now()<_t.until)return send(res,429,{error:'登入失敗太多次，請 10 分鐘後再試'});const b=await body(req);
let role=null,name=(b.name||'').trim();
const user=(db.users||[]).find(u=>u.name===name&&u.pinHash===hash(b.pin||''));
if(user)role=user.role;
else if(!name&&hash(b.pin||'')===db.settings.adminPinHash){role='admin';name='管理員'}
else if(!name&&hash(b.pin||'')===db.settings.staffPinHash){role='staff';name='店內人員'}
if(!role){_t.n++;if(_t.n>=5){_t.until=Date.now()+10*60e3;_t.n=0;(db.lineContacts||[]).filter(c=>c.role==='主管').forEach(c=>pushOne(c.id,'⚠️ 異常登入警告\n有人連續試錯 PIN 5 次，已鎖定 10 分鐘。\nIP：'+_ip))}global._loginTry[_ip]=_t;return send(res,401,{error:'姓名或 PIN 錯誤'})}delete global._loginTry[_ip];if(role==='staff'&&(db.settings.allowedIps||[]).length&&!(db.settings.allowedIps||[]).includes(clientIp(req)))return send(res,403,{error:'店內人員只能在店內網路登入'});
const token=crypto.randomBytes(24).toString('hex');sessions.set(token,{role,name,exp:Date.now()+7*86400e3});return send(res,200,{token,role,name});}
if(p==='/api/users'&&req.method==='GET'){if(!requireRole(req,res,['admin']))return;
return send(res,200,{users:(db.users||[]).map(u=>({name:u.name,role:u.role}))});}
if(p==='/api/user-save'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
if(!b.name||!b.pin)return send(res,400,{error:'請填姓名與 PIN'});
db.users=db.users||[];const i=db.users.findIndex(u=>u.name===b.name.trim());
const u={name:b.name.trim(),role:b.role==='admin'?'admin':'staff',pinHash:hash(b.pin)};
if(i>=0)db.users[i]=u;else db.users.push(u);save();return send(res,200,{ok:true});}
if(p==='/api/user-delete'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
db.users=(db.users||[]).filter(u=>u.name!==b.name);save();return send(res,200,{ok:true});}

// public borrow page data
let m=p.match(/^\/api\/property\/([^/]+)$/);
if(m&&req.method==='GET'){
const prop=db.properties.find(x=>x.code===decodeURIComponent(m[1]));
if(!prop)return send(res,404,{error:'找不到此物件'});
const k=keyState(prop.code,'key'),d=keyState(prop.code,'doc');
return send(res,200,{code:prop.code,address:prop.address,agent:prop.agent,status:propStatus(prop),expired:prop.status==='已過期'||(prop.commissionEnd&&new Date(prop.commissionEnd+'T23:59:59+08:00')<Date.now()&&['委託中','已延期'].includes(prop.status)),
keyBorrowed:!!k,borrower:k?{name:k.name,phone:String(k.phone||'').replace(/^(\d{4})\d{3}(\d{3})$/,'$1***$2'),store:k.store}:null,keyReturnPending:k&&k.status==='待確認歸還',docBorrowed:!!d,docReturnPending:d&&d.status==='待確認歸還',keyInStore:(prop.keyState||'在店內')==='在店內',docPrinted:(prop.docState||'已列印')==='已列印'});
}
if(p==='/api/public-list'&&req.method==='GET'){
return send(res,200,{properties:db.properties.filter(x=>!['已成交','委託結束','屋主不賣'].includes(x.status)).map(x=>({
code:x.code,address:x.address,agent:x.agent,
keyOut:!!keyState(x.code,'key'),keyLost:!!x.keyLost,keyInStore:(x.keyState||'在店內')==='在店內',
expired:x.status==='已過期'||(x.commissionEnd&&new Date(x.commissionEnd+'T23:59:59+08:00')<Date.now()&&['委託中','已延期'].includes(x.status)),
reservations:(x.reservations||[]).map(r=>({when:r.when,by:r.by}))}))});}
if(p==='/api/public-reserve'&&req.method==='POST'){const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);if(!prop)return send(res,404,{error:'找不到物件'});
if(!b.name||!b.phone||!b.when)return send(res,400,{error:'請填姓名、電話、預約時間'});
prop.reservations=prop.reservations||[];
prop.reservations.push({id:'rs'+Date.now(),by:b.name+'（'+(b.store||'')+'）',when:b.when,note:b.phone});
save();
const text=`📅 線上預約帶看\n物件：${prop.code} ${prop.address}\n預約人：${b.name}（${b.store||''}）${b.phone}\n時間：${b.when}`;
if(prop.agentLineId)linePushAgentOnly(text,prop.agentLineId);linePush(text,null);
return send(res,200,{ok:true});}
if(p==='/api/borrow'&&req.method==='POST'){const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);
if(!prop)return send(res,404,{error:'找不到此物件'});
if(['屋主不賣','已成交','委託結束'].includes(prop.status))return send(res,400,{error:'此物件已下架，請洽承辦人'});
if(prop.status==='已過期'||(prop.commissionEnd&&new Date(prop.commissionEnd+'T23:59:59+08:00')<Date.now()&&['委託中','已延期'].includes(prop.status)))return send(res,400,{error:'此物件委託已過期，請洽秘書或承辦'});
if(!b.name||!b.phone||!b.store)return send(res,400,{error:'請填姓名、電話、店名'});
const items=[]; if(b.borrowKey!==false)items.push('key'); if(b.borrowDoc)items.push('doc');
if(!items.length)return send(res,400,{error:'請至少勾選鑰匙或產調'});
for(const t of items)if(keyState(b.code,t))return send(res,400,{error:(t==='key'?'鑰匙':'產調')+'已借出中'});
if(items.includes('key')&&prop.keyLost)return send(res,400,{error:'鑰匙遺失補打中，請洽秘書或承辦'});
if(items.includes('key')&&(prop.keyState||'在店內')!=='在店內')return send(res,400,{error:'鑰匙未在店內，請洽承辦'});
if(items.includes('doc')&&(prop.docState||'已列印')!=='已列印')return send(res,400,{error:'產調未列印，不能外借'});
const recs=items.map(t=>{const r={id:crypto.randomUUID(),code:b.code,itemType:t,name:b.name,phone:b.phone,store:b.store,status:'借出中',borrowedAt:new Date().toISOString()};db.records.push(r);return r});
save();notifyBorrow(prop,recs);
const bad=db.records.filter(r=>r.phone===b.phone&&r.overdueNotified).length;
if(bad>=2)linePush(`⚠️ 黑名單提醒\n${b.name}（${b.store}）${b.phone} 過去逾時 ${bad} 次，剛借了 ${prop.code} ${prop.address}，請留意歸還。`,null);
return send(res,200,{ok:true,records:recs});}
if(p==='/api/transfer'&&req.method==='POST'){const b=await body(req);
db.records.filter(r=>r.code===b.code&&r.status==='借出中').forEach(r=>{r.name=b.name;r.phone=b.phone;r.store=b.store});
save();return send(res,200,{ok:true});}
if(p==='/api/return-request'&&req.method==='POST'){const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);if(!prop)return send(res,404,{error:'找不到此物件'});
let done=0;
for(const t of ['key','doc']){const r=keyState(b.code,t);if(r&&r.status==='借出中'&&(!b.itemType||b.itemType===t)){r.status='待確認歸還';r.returnRequestedAt=new Date().toISOString();if(b.feedback)r.feedback=String(b.feedback).slice(0,30);done++}}
if(!done)return send(res,400,{error:'沒有可申請歸還的借出紀錄'});
save();return send(res,200,{ok:true});}
if(p==='/api/notify-agent-expired'&&req.method==='POST'){const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);if(!prop)return send(res,404,{error:'找不到此物件'});
if(!b.name||!b.phone||!b.store)return send(res,400,{error:'請填姓名、電話、店名'});
const isExpired=prop.status==='已過期'||(prop.commissionEnd&&new Date(prop.commissionEnd+'T23:59:59+08:00')<Date.now()&&['委託中','已延期'].includes(prop.status));
if(!isExpired)return send(res,400,{error:'此物件委託未過期，請直接借出'});
if((db.reviews||[]).some(r=>r.status==='待審核'&&r.code===prop.code&&r.type.startsWith('過期外借通報')&&r.text.includes(b.phone)))return send(res,200,{ok:true,agentNotified:!!prop.agentLineId,duplicate:true});
const text=`外借通報：有人想借已過期物件\n物件：${prop.code} ${prop.address}\n委託期限：${prop.commissionEnd}（已過期）\n想借的人：${b.name}（${b.store}）${b.phone}\n時間：${new Date().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})}\n\n請確認委託狀態，回覆例如：\n「${prop.address} 委託延期到2027-12-31」\n「${prop.address} 屋主收回」\n回覆會先送秘書審核。`;
notifyAgent(prop,text);
db.reviews.unshift({id:'rv'+Date.now(),code:prop.code,address:prop.address,agent:prop.agent,
type:'過期外借通報（'+b.name+'／'+b.store+'／'+b.phone+'）',text:'有人要外借過期物件：'+b.name+'（'+b.store+'）'+b.phone,
proposed:{},status:'待審核',createdAt:new Date().toISOString()});save();
return send(res,200,{ok:true,agentNotified:!!prop.agentLineId});}
if(p==='/api/borrower-by-name'&&req.method==='GET'){const name=(u.searchParams.get('name')||'').trim();
const r=[...db.records].reverse().find(x=>x.name===name);
return send(res,200,r?{phone:r.phone,store:r.store}:{});}
const SEED_URLS={"YC1071741": "https://buy.yungching.com.tw/house/7607815", "YC0228886": "https://buy.yungching.com.tw/house/7629572", "YC1915795": "https://buy.yungching.com.tw/house/7604214", "YC0226763": "https://buy.yungching.com.tw/house/7607590", "YC1094347": "https://buy.yungching.com.tw/house/7635853", "YC0335204": "https://buy.yungching.com.tw/house/7640503", "YC1915732": "https://buy.yungching.com.tw/house/7631512", "YC0228876": "https://buy.yungching.com.tw/house/7608416", "YC0228894": "https://buy.yungching.com.tw/house/7623860", "YC0228895": "https://buy.yungching.com.tw/house/7623796", "YC0331223": "https://buy.yungching.com.tw/house/7633691", "YC0228908": "https://buy.yungching.com.tw/house/7635894", "YC1915763": "https://buy.yungching.com.tw/house/7629910", "YC0331221": "https://buy.yungching.com.tw/house/7629756", "YC1915776": "https://buy.yungching.com.tw/house/7609973", "YC0335205": "https://buy.yungching.com.tw/house/7636050", "YC1915782": "https://buy.yungching.com.tw/house/7607558", "YC0331229": "https://buy.yungching.com.tw/house/7629832", "YC0331228": "https://buy.yungching.com.tw/house/7612345", "YC1915770": "https://buy.yungching.com.tw/house/7604184", "YC1071806": "https://buy.yungching.com.tw/house/7645204", "YC0335212": "https://buy.yungching.com.tw/house/7632878", "YC1071804": "https://buy.yungching.com.tw/house/7528005", "YC1071761": "https://buy.yungching.com.tw/house/7476559", "YC1071810": "https://buy.yungching.com.tw/house/7555391", "YC1071790": "https://buy.yungching.com.tw/house/7508441", "YC1071803": "https://buy.yungching.com.tw/house/7551844", "YC1071814": "https://buy.yungching.com.tw/house/7630347", "YC1071760": "https://buy.yungching.com.tw/house/7609615", "YC0335186": "https://buy.yungching.com.tw/house/7640533", "YC1915619": "https://buy.yungching.com.tw/house/7386302", "YC1915694": "https://buy.yungching.com.tw/house/7444885", "YC0186754": "https://buy.yungching.com.tw/house/7584354", "YC0226780": "https://buy.yungching.com.tw/house/7481644", "YC1925552": "https://buy.yungching.com.tw/house/7423356", "YC1070024": "https://buy.yungching.com.tw/house/7372701", "YC1915751": "https://buy.yungching.com.tw/house/7511449", "YC0228879": "https://buy.yungching.com.tw/house/7553255", "YC0308274": "https://buy.yungching.com.tw/house/7379866", "YC0320158": "https://buy.yungching.com.tw/house/7372699", "YC0335181": "https://buy.yungching.com.tw/house/7508403", "YC0335218": "https://buy.yungching.com.tw/house/7513636", "YC0303256": "https://buy.yungching.com.tw/house/7379898", "YC0303264": "https://buy.yungching.com.tw/house/7379874", "YC0323479": "https://buy.yungching.com.tw/house/7467080", "YC1068484": "https://buy.yungching.com.tw/house/7427105", "YC0223747": "https://buy.yungching.com.tw/house/7411547", "YC0223742": "https://buy.yungching.com.tw/house/7395794", "YC0335194": "https://buy.yungching.com.tw/house/7434358", "YC0310048": "https://buy.yungching.com.tw/house/7438334", "YC0226743": "https://buy.yungching.com.tw/house/7472332", "YC0335191": "https://buy.yungching.com.tw/house/7454686", "YC0191205": "https://buy.yungching.com.tw/house/7465071", "YC1071817": "https://buy.yungching.com.tw/house/7644905", "YC1915638": "https://buy.yungching.com.tw/house/7610072", "YC1071770": "https://buy.yungching.com.tw/house/7630421", "YC1071813": "https://buy.yungching.com.tw/house/7642279", "YC1977671": "https://buy.yungching.com.tw/house/7640408", "YC1071794": "https://buy.yungching.com.tw/house/7626701", "YC0290292": "https://buy.yungching.com.tw/house/7390305", "YC1071791": "https://buy.yungching.com.tw/house/7508266", "YC0313564": "https://buy.yungching.com.tw/house/7390296", "YC1915746": "https://buy.yungching.com.tw/house/7559790", "YC1915775": "https://buy.yungching.com.tw/house/7585068", "YC0228880": "https://buy.yungching.com.tw/house/7597811", "YC0331225": "https://buy.yungching.com.tw/house/7589836", "YC0335203": "https://buy.yungching.com.tw/house/7558251", "YC1915733": "https://buy.yungching.com.tw/house/7586306", "YC1915637": "https://buy.yungching.com.tw/house/7562636", "YC1915787": "https://buy.yungching.com.tw/house/7595846", "YC1071744": "https://buy.yungching.com.tw/house/7500330", "YC1071782": "https://buy.yungching.com.tw/house/7503470", "YC1915736": "https://buy.yungching.com.tw/house/7476198", "YC1915653": "https://buy.yungching.com.tw/house/7456497", "YC1915737": "https://buy.yungching.com.tw/house/7475981", "YC1824712": "https://buy.yungching.com.tw/house/7390283", "YC1915687": "https://buy.yungching.com.tw/house/7444855", "YC1075221": "https://buy.yungching.com.tw/house/7438329", "YC1916352": "https://buy.yungching.com.tw/house/7379904", "YC1915757": "https://buy.yungching.com.tw/house/7522290", "YC1068495": "https://buy.yungching.com.tw/house/7438327", "YC1915645": "https://buy.yungching.com.tw/house/7448221", "YC1977673": "https://buy.yungching.com.tw/house/7558648", "YC1915698": "https://buy.yungching.com.tw/house/7444917", "YC1915657": "https://buy.yungching.com.tw/house/7443473", "YC1890721": "https://buy.yungching.com.tw/house/7379892", "YC1915655": "https://buy.yungching.com.tw/house/7437977", "YC1915690": "https://buy.yungching.com.tw/house/7444869", "YC1915684": "https://buy.yungching.com.tw/house/7444287", "YC0129626": "https://buy.yungching.com.tw/house/7427107", "YC0329648": "https://buy.yungching.com.tw/house/7444061", "YC0335219": "https://buy.yungching.com.tw/house/7507384", "YC0228874": "https://buy.yungching.com.tw/house/7508224", "YC0226779": "https://buy.yungching.com.tw/house/7512789", "YC0313605": "https://buy.yungching.com.tw/house/7379881", "YC0315554": "https://buy.yungching.com.tw/house/7427108", "YC0329641": "https://buy.yungching.com.tw/house/7391774", "YC0223745": "https://buy.yungching.com.tw/house/7396394", "YC0220514": "https://buy.yungching.com.tw/house/7426895", "YC0209665": "https://buy.yungching.com.tw/house/7465095", "YC1394388": "https://buy.yungching.com.tw/house/7390341", "YC1915642": "https://buy.yungching.com.tw/house/7401630", "YC1068421": "https://buy.yungching.com.tw/house/7423351", "YC1061879": "https://buy.yungching.com.tw/house/7465088", "YC1915643": "https://buy.yungching.com.tw/house/7401775", "YC0223748": "https://buy.yungching.com.tw/house/7411857", "YC1038107": "https://buy.yungching.com.tw/house/7395060", "YC1068471": "https://buy.yungching.com.tw/house/7372685", "YC1071756": "https://buy.yungching.com.tw/house/7504100", "YC1020500": "https://buy.yungching.com.tw/house/7449545", "YC1915724": "https://buy.yungching.com.tw/house/7489752", "YC1903324": "https://buy.yungching.com.tw/house/7372778", "YC1071737": "https://buy.yungching.com.tw/house/7485827", "YC1915664": "https://buy.yungching.com.tw/house/7446692", "YC0228873": "https://buy.yungching.com.tw/house/7510221", "YC0329643": "https://buy.yungching.com.tw/house/7387066", "YC0226767": "https://buy.yungching.com.tw/house/7517364", "YC0184218": "https://buy.yungching.com.tw/house/7379863", "YC0291239": "https://buy.yungching.com.tw/house/7379914", "YC1903325": "https://buy.yungching.com.tw/house/7372786", "YC1915688": "https://buy.yungching.com.tw/house/7444861", "YC1915753": "https://buy.yungching.com.tw/house/7512076", "YC0335188": "https://buy.yungching.com.tw/house/7406415", "YC0315966": "https://buy.yungching.com.tw/house/7465061", "YC1538784": "https://buy.yungching.com.tw/house/7390330", "YC1884176": "https://buy.yungching.com.tw/house/7390289", "YC0242276": "https://buy.yungching.com.tw/house/7379780", "YC1915785": "https://buy.yungching.com.tw/house/7586584", "YC0286892": "https://buy.yungching.com.tw/house/7426893", "YC1049087": "https://buy.yungching.com.tw/house/7390316", "YC0217183": "https://buy.yungching.com.tw/house/7372768", "YC1613054": "https://buy.yungching.com.tw/house/7390349", "YC1915723": "https://buy.yungching.com.tw/house/7489717", "YC0226774": "https://buy.yungching.com.tw/house/7470230", "YC1853454": "https://buy.yungching.com.tw/house/7390290", "YC1071779": "https://buy.yungching.com.tw/house/7590123", "YC1071773": "https://buy.yungching.com.tw/house/7581452", "YC1071774": "https://buy.yungching.com.tw/house/7602555", "YC1915768": "https://buy.yungching.com.tw/house/7595024", "YC1915695": "https://buy.yungching.com.tw/house/7444909", "YC1884119": "https://buy.yungching.com.tw/house/7438338", "YC1915749": "https://buy.yungching.com.tw/house/7551555", "YC1071787": "https://buy.yungching.com.tw/house/7517467", "YC1915726": "https://buy.yungching.com.tw/house/7492876", "YC1915632": "https://buy.yungching.com.tw/house/7402616", "YC1071752": "https://buy.yungching.com.tw/house/7448024", "YC1915740": "https://buy.yungching.com.tw/house/7498408", "YC1915616": "https://buy.yungching.com.tw/house/7466627", "YC1071780": "https://buy.yungching.com.tw/house/7503424", "YC1915681": "https://buy.yungching.com.tw/house/7444577", "YC1916423": "https://buy.yungching.com.tw/house/7372759", "YC1915691": "https://buy.yungching.com.tw/house/7444871", "YC1915650": "https://buy.yungching.com.tw/house/7437236", "YC1915759": "https://buy.yungching.com.tw/house/7524760", "YC1915628": "https://buy.yungching.com.tw/house/7442758", "YC1068472": "https://buy.yungching.com.tw/house/7372695", "YC1071775": "https://buy.yungching.com.tw/house/7557869", "YC1071754": "https://buy.yungching.com.tw/house/7503239", "YC1915635": "https://buy.yungching.com.tw/house/7433973", "YC1915640": "https://buy.yungching.com.tw/house/7470499", "YC1915692": "https://buy.yungching.com.tw/house/7444874", "YC1915717": "https://buy.yungching.com.tw/house/7477786", "YC1903336": "https://buy.yungching.com.tw/house/7372805", "YC1916389": "https://buy.yungching.com.tw/house/7372766", "YC1915651": "https://buy.yungching.com.tw/house/7437906", "YC0226745": "https://buy.yungching.com.tw/house/7408740", "YC0226770": "https://buy.yungching.com.tw/house/7553019", "YC0335208": "https://buy.yungching.com.tw/house/7555330", "YC1785397": "https://buy.yungching.com.tw/house/7390348", "YC0195612": "https://buy.yungching.com.tw/house/7372696", "YC0335200": "https://buy.yungching.com.tw/house/7504432", "YC0335217": "https://buy.yungching.com.tw/house/7513189", "YC0226760": "https://buy.yungching.com.tw/house/7449388", "YC0335216": "https://buy.yungching.com.tw/house/7503603", "YC0220516": "https://buy.yungching.com.tw/house/7465058", "YC0303241": "https://buy.yungching.com.tw/house/7379856", "YC0228871": "https://buy.yungching.com.tw/house/7496663", "YC1906003": "https://buy.yungching.com.tw/house/7379728", "YC0226764": "https://buy.yungching.com.tw/house/7501795", "YC0226771": "https://buy.yungching.com.tw/house/7464586", "YC1847243": "https://buy.yungching.com.tw/house/7427100", "YC1915615": "https://buy.yungching.com.tw/house/7386184", "YC1915641": "https://buy.yungching.com.tw/house/7401583", "YC1915649": "https://buy.yungching.com.tw/house/7452542", "YC1058166": "https://buy.yungching.com.tw/house/7372736", "YC1068426": "https://buy.yungching.com.tw/house/7372705", "YC1071777": "https://buy.yungching.com.tw/house/7490978", "YC1915644": "https://buy.yungching.com.tw/house/7401819", "YC1915673": "https://buy.yungching.com.tw/house/7446498", "YC1915722": "https://buy.yungching.com.tw/house/7489572", "YC1798585": "https://buy.yungching.com.tw/house/7379922", "YC1915774": "https://buy.yungching.com.tw/house/7579879", "YC0226769": "https://buy.yungching.com.tw/house/7587084", "YC1915769": "https://buy.yungching.com.tw/house/7596895", "YC1977674": "https://buy.yungching.com.tw/house/7565401", "YC1915784": "https://buy.yungching.com.tw/house/7579943", "YC1915685": "https://buy.yungching.com.tw/house/7444361", "YC1903358": "https://buy.yungching.com.tw/house/7372793", "YC1915714": "https://buy.yungching.com.tw/house/7509818", "YC1915741": "https://buy.yungching.com.tw/house/7503647", "YC1915658": "https://buy.yungching.com.tw/house/7443398", "YC1915696": "https://buy.yungching.com.tw/house/7444914", "YC1915767": "https://buy.yungching.com.tw/house/7554578", "YC1890737": "https://buy.yungching.com.tw/house/7379902", "YC1071723": "https://buy.yungching.com.tw/house/7388298", "YC1915735": "https://buy.yungching.com.tw/house/7478853", "YC1070032": "https://buy.yungching.com.tw/house/7452587", "YC1915699": "https://buy.yungching.com.tw/house/7444920", "YC1915663": "https://buy.yungching.com.tw/house/7448962", "YC1915719": "https://buy.yungching.com.tw/house/7476063", "YC1884112": "https://buy.yungching.com.tw/house/7379842", "YC1071789": "https://buy.yungching.com.tw/house/7508432", "YC1915656": "https://buy.yungching.com.tw/house/7437916", "YC1915742": "https://buy.yungching.com.tw/house/7519900", "YC1031792": "https://buy.yungching.com.tw/house/7379897", "YC0335201": "https://buy.yungching.com.tw/house/7501074", "YC0313565": "https://buy.yungching.com.tw/house/7379719", "YC1932390": "https://buy.yungching.com.tw/house/7465060", "YC0249713": "https://buy.yungching.com.tw/house/7379771", "YC0305864": "https://buy.yungching.com.tw/house/7379882", "YC0291232": "https://buy.yungching.com.tw/house/7379846", "YC0281470": "https://buy.yungching.com.tw/house/7379865", "YC0293010": "https://buy.yungching.com.tw/house/7379895", "YC0329645": "https://buy.yungching.com.tw/house/7430214", "YC1915634": "https://buy.yungching.com.tw/house/7396441", "YC0329647": "https://buy.yungching.com.tw/house/7391856", "YC0220501": "https://buy.yungching.com.tw/house/7465042", "YC0329646": "https://buy.yungching.com.tw/house/7395851", "YC0335184": "https://buy.yungching.com.tw/house/7404335", "YC0329649": "https://buy.yungching.com.tw/house/7405933", "YC0335182": "https://buy.yungching.com.tw/house/7476464", "YC0335185": "https://buy.yungching.com.tw/house/7422130", "YC0192571": "https://buy.yungching.com.tw/house/7465073", "YC1847242": "https://buy.yungching.com.tw/house/7426890", "YC1070012": "https://buy.yungching.com.tw/house/7372806", "YC1853455": "https://buy.yungching.com.tw/house/7390295", "YC1884163": "https://buy.yungching.com.tw/house/7427081", "YC1915720": "https://buy.yungching.com.tw/house/7519082", "YC0220486": "https://buy.yungching.com.tw/house/7372779", "YC1071739": "https://buy.yungching.com.tw/house/7431320", "YC1916372": "https://buy.yungching.com.tw/house/7426891", "YC1597532": "https://buy.yungching.com.tw/house/7390310", "YC1715140": "https://buy.yungching.com.tw/house/7379905", "YC1071772": "https://buy.yungching.com.tw/house/7505981", "YC1915725": "https://buy.yungching.com.tw/house/7489693", "YC1915750": "https://buy.yungching.com.tw/house/7498057", "YC1915731": "https://buy.yungching.com.tw/house/7489625", "YC0226778": "https://buy.yungching.com.tw/house/7505265", "YC0226773": "https://buy.yungching.com.tw/house/7470093", "YC0282915": "https://buy.yungching.com.tw/house/7379875", "YC0313563": "https://buy.yungching.com.tw/house/7390336", "YC1071768": "https://buy.yungching.com.tw/house/7590064", "YC1915773": "https://buy.yungching.com.tw/house/7579743", "YC1915778": "https://buy.yungching.com.tw/house/7592906", "YC0335187": "https://buy.yungching.com.tw/house/7571755", "YC0335192": "https://buy.yungching.com.tw/house/7586222", "YC1915661": "https://buy.yungching.com.tw/house/7444169", "YC1070023": "https://buy.yungching.com.tw/house/7372709", "YC1915624": "https://buy.yungching.com.tw/house/7407082", "YC1915693": "https://buy.yungching.com.tw/house/7444875", "YC1071750": "https://buy.yungching.com.tw/house/7439599", "YC1071728": "https://buy.yungching.com.tw/house/7388412", "YC1884192": "https://buy.yungching.com.tw/house/7372772", "YC1915654": "https://buy.yungching.com.tw/house/7464775", "YC1873311": "https://buy.yungching.com.tw/house/7423342", "YC1915682": "https://buy.yungching.com.tw/house/7444899", "YC1071732": "https://buy.yungching.com.tw/house/7422548", "YC1884196": "https://buy.yungching.com.tw/house/7372784", "YC1058177": "https://buy.yungching.com.tw/house/7379910", "YC1915686": "https://buy.yungching.com.tw/house/7444567", "YC1070066": "https://buy.yungching.com.tw/house/7390275", "YC1903335": "https://buy.yungching.com.tw/house/7372770", "YC1071783": "https://buy.yungching.com.tw/house/7503557", "YC1884178": "https://buy.yungching.com.tw/house/7427104", "YC1903282": "https://buy.yungching.com.tw/house/7372753", "YC1915738": "https://buy.yungching.com.tw/house/7505321", "YC0335210": "https://buy.yungching.com.tw/house/7550800", "YC0226775": "https://buy.yungching.com.tw/house/7532633", "YC0132862": "https://buy.yungching.com.tw/house/7427086", "YC0223741": "https://buy.yungching.com.tw/house/7381391", "YC0218501": "https://buy.yungching.com.tw/house/7372737", "YC0329650": "https://buy.yungching.com.tw/house/7395350", "YC0206933": "https://buy.yungching.com.tw/house/7427095", "YC0305865": "https://buy.yungching.com.tw/house/7379886", "YC0293043": "https://buy.yungching.com.tw/house/7379888", "YC0192588": "https://buy.yungching.com.tw/house/7427088", "YC0226762": "https://buy.yungching.com.tw/house/7448191", "YC0335196": "https://buy.yungching.com.tw/house/7443232", "YC0226748": "https://buy.yungching.com.tw/house/7433000", "YC0329642": "https://buy.yungching.com.tw/house/7406614", "YC0243234": "https://buy.yungching.com.tw/house/7379745", "YC1071748": "https://buy.yungching.com.tw/house/7593524", "YC1095883": "https://buy.yungching.com.tw/house/7609971", "YC1058142": "https://buy.yungching.com.tw/house/7623459", "YC1095880": "https://buy.yungching.com.tw/house/7605993", "YC1077976": "https://buy.yungching.com.tw/house/7590702", "YC1095878": "https://buy.yungching.com.tw/house/7602585", "YC1095889": "https://buy.yungching.com.tw/house/7603829", "YC1095868": "https://buy.yungching.com.tw/house/7598283", "YC1095890": "https://buy.yungching.com.tw/house/7603345", "YC1094313": "https://buy.yungching.com.tw/house/7600251", "YC1094327": "https://buy.yungching.com.tw/house/7595763", "YC1094319": "https://buy.yungching.com.tw/house/7589892", "YC1989390": "https://buy.yungching.com.tw/house/7609408", "YC1095903": "https://buy.yungching.com.tw/house/7623391", "YC1981477": "https://buy.yungching.com.tw/house/7611284", "YC0327332": "https://buy.yungching.com.tw/house/7612419", "YC1989396": "https://buy.yungching.com.tw/house/7624771", "YC1981495": "https://buy.yungching.com.tw/house/7633397", "YC1094299": "https://buy.yungching.com.tw/house/7631516", "YC1997861": "https://buy.yungching.com.tw/house/7633110", "YC1098972": "https://buy.yungching.com.tw/house/7636167", "YC1094298": "https://buy.yungching.com.tw/house/7636540", "YC1981480": "https://buy.yungching.com.tw/house/7643467", "YC1884186": "https://buy.yungching.com.tw/house/7644327", "YC0329674": "https://buy.yungching.com.tw/house/7644692", "YC1102205": "https://buy.yungching.com.tw/house/7645375", "YC0133984": "https://buy.yungching.com.tw/house/7638375", "YC1095904": "https://buy.yungching.com.tw/house/7608923", "YC1916362": "https://buy.yungching.com.tw/house/7610609", "YC1981485": "https://buy.yungching.com.tw/house/7608030", "YC1977640": "https://buy.yungching.com.tw/house/7616043", "YC1098969": "https://buy.yungching.com.tw/house/7629187", "YC1098965": "https://buy.yungching.com.tw/house/7624558", "YC1997851": "https://buy.yungching.com.tw/house/7626566", "YC0327322": "https://buy.yungching.com.tw/house/7623918", "YC1981478": "https://buy.yungching.com.tw/house/7632608", "YC1997860": "https://buy.yungching.com.tw/house/7633262", "YC1873281": "https://buy.yungching.com.tw/house/7633498", "YC1997858": "https://buy.yungching.com.tw/house/7633204", "YC0224451": "https://buy.yungching.com.tw/house/7636567", "YC0321701": "https://buy.yungching.com.tw/house/7635776", "YC1981482": "https://buy.yungching.com.tw/house/7637802", "YC1997850": "https://buy.yungching.com.tw/house/7637477", "YC0132934": "https://buy.yungching.com.tw/house/7638102", "YC0132939": "https://buy.yungching.com.tw/house/7638268", "YC0133983": "https://buy.yungching.com.tw/house/7638352", "YC1981474": "https://buy.yungching.com.tw/house/7604166", "YC1932419": "https://buy.yungching.com.tw/house/7640917", "YC1989399": "https://buy.yungching.com.tw/house/7641636", "YC1102210": "https://buy.yungching.com.tw/house/7642242", "YC1102228": "https://buy.yungching.com.tw/house/7642531", "YC1989391": "https://buy.yungching.com.tw/house/7642160", "YC0225246": "https://buy.yungching.com.tw/house/7637846", "YC1977613": "https://buy.yungching.com.tw/house/7642098", "YC1094296": "https://buy.yungching.com.tw/house/7610085", "YC1095876": "https://buy.yungching.com.tw/house/7629145", "YC1989386": "https://buy.yungching.com.tw/house/7628962", "YC1098971": "https://buy.yungching.com.tw/house/7623755", "YC1981493": "https://buy.yungching.com.tw/house/7631788", "YC1095893": "https://buy.yungching.com.tw/house/7634928", "YC0225251": "https://buy.yungching.com.tw/house/7634190", "YC1102215": "https://buy.yungching.com.tw/house/7635785", "YC0224421": "https://buy.yungching.com.tw/house/7611685", "YC0133981": "https://buy.yungching.com.tw/house/7638321", "YC0132937": "https://buy.yungching.com.tw/house/7638242", "YC0132936": "https://buy.yungching.com.tw/house/7638212", "YC1095905": "https://buy.yungching.com.tw/house/7637433", "YC1102216": "https://buy.yungching.com.tw/house/7643354", "YC1997855": "https://buy.yungching.com.tw/house/7638658", "YC1997876": "https://buy.yungching.com.tw/house/7640281", "YC1997871": "https://buy.yungching.com.tw/house/7639581", "YC1095901": "https://buy.yungching.com.tw/house/7644822", "YC0329675": "https://buy.yungching.com.tw/house/7644650", "YC1977614": "https://buy.yungching.com.tw/house/7640986", "YC1102203": "https://buy.yungching.com.tw/house/7627420", "YC1989383": "https://buy.yungching.com.tw/house/7614301", "YC1997899": "https://buy.yungching.com.tw/house/7638821", "YC1098962": "https://buy.yungching.com.tw/house/7623314", "YC0320161": "https://buy.yungching.com.tw/house/7607485", "YC1981488": "https://buy.yungching.com.tw/house/7623230", "YC1981486": "https://buy.yungching.com.tw/house/7611705", "YC1102201": "https://buy.yungching.com.tw/house/7628800", "YC1077890": "https://buy.yungching.com.tw/house/7625659", "YC1981481": "https://buy.yungching.com.tw/house/7627256", "YC0327350": "https://buy.yungching.com.tw/house/7627425", "YC0225227": "https://buy.yungching.com.tw/house/7629333", "YC1873282": "https://buy.yungching.com.tw/house/7633440", "YC1981479": "https://buy.yungching.com.tw/house/7630724", "YC1997859": "https://buy.yungching.com.tw/house/7633324", "YC1981492": "https://buy.yungching.com.tw/house/7630767", "YC1997847": "https://buy.yungching.com.tw/house/7633216", "YC0225250": "https://buy.yungching.com.tw/house/7634425", "YC0321718": "https://buy.yungching.com.tw/house/7635487", "YC1094320": "https://buy.yungching.com.tw/house/7616052", "YC0132940": "https://buy.yungching.com.tw/house/7638328", "YC1102202": "https://buy.yungching.com.tw/house/7637544", "YC0132935": "https://buy.yungching.com.tw/house/7638174", "YC1094343": "https://buy.yungching.com.tw/house/7607831", "YC0323475": "https://buy.yungching.com.tw/house/7640927", "YC1094297": "https://buy.yungching.com.tw/house/7640150", "YC0132933": "https://buy.yungching.com.tw/house/7638069", "YC1997852": "https://buy.yungching.com.tw/house/7626381", "YC1095867": "https://buy.yungching.com.tw/house/7616683", "YC1981497": "https://buy.yungching.com.tw/house/7609202", "YC1932404": "https://buy.yungching.com.tw/house/7607389", "YC1981473": "https://buy.yungching.com.tw/house/7604210", "YC1981487": "https://buy.yungching.com.tw/house/7618549", "YC0327345": "https://buy.yungching.com.tw/house/7607531", "YC1997846": "https://buy.yungching.com.tw/house/7625556", "YC1077961": "https://buy.yungching.com.tw/house/7624563", "YC1977659": "https://buy.yungching.com.tw/house/7625072", "YC1997856": "https://buy.yungching.com.tw/house/7625058", "YC1964314": "https://buy.yungching.com.tw/house/7627466", "YC1089315": "https://buy.yungching.com.tw/house/7626580", "YC1981463": "https://buy.yungching.com.tw/house/7633159", "YC1925533": "https://buy.yungching.com.tw/house/7634819", "YC1997869": "https://buy.yungching.com.tw/house/7636220", "YC1997868": "https://buy.yungching.com.tw/house/7627655", "YC1932433": "https://buy.yungching.com.tw/house/7627521", "YC0132938": "https://buy.yungching.com.tw/house/7638248", "YC1989384": "https://buy.yungching.com.tw/house/7637766", "YC0133982": "https://buy.yungching.com.tw/house/7638351", "YC0327337": "https://buy.yungching.com.tw/house/7637491", "YC1989395": "https://buy.yungching.com.tw/house/7630571", "YC0073995": "https://buy.yungching.com.tw/house/7635663", "YC0323483": "https://buy.yungching.com.tw/house/7643349", "YC1102221": "https://buy.yungching.com.tw/house/7643141", "YC1098978": "https://buy.yungching.com.tw/house/7633775", "YC1945599": "https://buy.yungching.com.tw/house/7617973", "YC1981499": "https://buy.yungching.com.tw/house/7638990", "YC1977666": "https://buy.yungching.com.tw/house/7611536", "YC1658240": "https://buy.yungching.com.tw/house/6319462", "YC1061906": "https://buy.yungching.com.tw/house/7229388", "YC1866465": "https://buy.yungching.com.tw/house/7181694", "YC1686087": "https://buy.yungching.com.tw/house/6713665", "YC1785466": "https://buy.yungching.com.tw/house/6839300", "YC1055814": "https://buy.yungching.com.tw/house/7155583", "YC0291226": "https://buy.yungching.com.tw/house/6670881", "YC0305863": "https://buy.yungching.com.tw/house/6965685", "YC1658242": "https://buy.yungching.com.tw/house/6334804", "YC0176780": "https://buy.yungching.com.tw/house/5883675", "YC1012977": "https://buy.yungching.com.tw/house/6671532", "YC1758077": "https://buy.yungching.com.tw/house/6753865", "YC1058148": "https://buy.yungching.com.tw/house/7234896", "YC1903278": "https://buy.yungching.com.tw/house/7262243", "YC1890744": "https://buy.yungching.com.tw/house/7261867", "YC1853456": "https://buy.yungching.com.tw/house/7082075", "YC1730511": "https://buy.yungching.com.tw/house/6583694", "YC1785437": "https://buy.yungching.com.tw/house/6838097", "YC1692485": "https://buy.yungching.com.tw/house/6688202", "YC0310042": "https://buy.yungching.com.tw/house/7066635", "YC0114239": "https://buy.yungching.com.tw/house/4449879", "YC1884198": "https://buy.yungching.com.tw/house/7256762", "YC0281441": "https://buy.yungching.com.tw/house/6543585", "YC1049094": "https://buy.yungching.com.tw/house/7057007", "YC1873265": "https://buy.yungching.com.tw/house/7162144", "YC0220286": "https://buy.yungching.com.tw/house/5439508", "YC1873329": "https://buy.yungching.com.tw/house/7169640", "YC0310041": "https://buy.yungching.com.tw/house/7066559", "YC1038101": "https://buy.yungching.com.tw/house/7122842", "YC0313591": "https://buy.yungching.com.tw/house/7182940", "YC1692438": "https://buy.yungching.com.tw/house/6490623", "YC1041003": "https://buy.yungching.com.tw/house/7028320", "YC0315566": "https://buy.yungching.com.tw/house/7210819", "YC1730486": "https://buy.yungching.com.tw/house/6543658", "YC1067402": "https://buy.yungching.com.tw/house/7223562", "YC1031793": "https://buy.yungching.com.tw/house/6929431", "YC1067444": "https://buy.yungching.com.tw/house/7256404", "YC1692435": "https://buy.yungching.com.tw/house/6433497", "YC1873279": "https://buy.yungching.com.tw/house/7205504", "YC1538757": "https://buy.yungching.com.tw/house/5937430", "YC1700646": "https://buy.yungching.com.tw/house/6504559", "YC1061870": "https://buy.yungching.com.tw/house/7261572", "YC1873269": "https://buy.yungching.com.tw/house/7181702", "YC1658224": "https://buy.yungching.com.tw/house/6319400", "YC1798579": "https://buy.yungching.com.tw/house/6909127", "YC1903292": "https://buy.yungching.com.tw/house/7260365", "YC1847247": "https://buy.yungching.com.tw/house/7065631", "YC0210281": "https://buy.yungching.com.tw/house/7097155", "YC1735249": "https://buy.yungching.com.tw/house/6693353", "YC0317683": "https://buy.yungching.com.tw/house/7210776", "YC1673135": "https://buy.yungching.com.tw/house/6376380", "YC0177599": "https://buy.yungching.com.tw/house/5883715", "YC1067427": "https://buy.yungching.com.tw/house/7234979", "YC1834276": "https://buy.yungching.com.tw/house/7026976", "YC1884154": "https://buy.yungching.com.tw/house/7212619", "YC1873317": "https://buy.yungching.com.tw/house/7182063", "YC1785468": "https://buy.yungching.com.tw/house/6841435", "YC1798533": "https://buy.yungching.com.tw/house/6904001", "YC1873308": "https://buy.yungching.com.tw/house/7220009", "YC1785438": "https://buy.yungching.com.tw/house/6838824", "YC0254355": "https://buy.yungching.com.tw/house/6004263", "YC1884143": "https://buy.yungching.com.tw/house/7205798", "YC1824724": "https://buy.yungching.com.tw/house/7032414", "YC1061915": "https://buy.yungching.com.tw/house/7204389", "YC0303246": "https://buy.yungching.com.tw/house/6966283", "YC1785467": "https://buy.yungching.com.tw/house/6841387", "YC0957048": "https://buy.yungching.com.tw/house/6318407", "YC0272371": "https://buy.yungching.com.tw/house/6369484", "YC1785407": "https://buy.yungching.com.tw/house/6802115", "YC1613104": "https://buy.yungching.com.tw/house/6210674", "YC1049085": "https://buy.yungching.com.tw/house/7105904", "YC1730492": "https://buy.yungching.com.tw/house/6574475", "YC0272390": "https://buy.yungching.com.tw/house/6431089", "YC1673160": "https://buy.yungching.com.tw/house/6375841", "YC1647397": "https://buy.yungching.com.tw/house/6309957", "YC1758047": "https://buy.yungching.com.tw/house/6798754", "YC1658241": "https://buy.yungching.com.tw/house/6319359", "YC1873325": "https://buy.yungching.com.tw/house/7203226", "YC1686039": "https://buy.yungching.com.tw/house/6520051", "YC1785469": "https://buy.yungching.com.tw/house/6842257", "YC1845446": "https://buy.yungching.com.tw/house/7064865", "YC1785470": "https://buy.yungching.com.tw/house/6842272", "YC1903272": "https://buy.yungching.com.tw/house/7251154", "YC1613044": "https://buy.yungching.com.tw/house/6212527", "YC1884157": "https://buy.yungching.com.tw/house/7210010", "YC1785462": "https://buy.yungching.com.tw/house/6866711", "YC1884109": "https://buy.yungching.com.tw/house/7260068", "YC1043277": "https://buy.yungching.com.tw/house/7020639", "YC1903277": "https://buy.yungching.com.tw/house/7251752", "YC0132874": "https://buy.yungching.com.tw/house/7431778", "YC0268503": "https://buy.yungching.com.tw/house/6504393", "YC0286889": "https://buy.yungching.com.tw/house/6579307", "YC0210763": "https://buy.yungching.com.tw/house/7467961", "YC0323521": "https://buy.yungching.com.tw/house/7503879", "YC0186359": "https://buy.yungching.com.tw/house/7166823", "YC0323505": "https://buy.yungching.com.tw/house/7471691", "YC0308275": "https://buy.yungching.com.tw/house/7177088", "YC1751807": "https://buy.yungching.com.tw/house/6791080", "YC0321733": "https://buy.yungching.com.tw/house/7354729", "YC0277215": "https://buy.yungching.com.tw/house/6454659", "YC0131093": "https://buy.yungching.com.tw/house/7299895", "YC0313584": "https://buy.yungching.com.tw/house/7193270", "YC0308260": "https://buy.yungching.com.tw/house/7066506", "YC0121462": "https://buy.yungching.com.tw/house/6970503", "YC0286897": "https://buy.yungching.com.tw/house/6620176", "YC0321738": "https://buy.yungching.com.tw/house/7371479", "YC0317676": "https://buy.yungching.com.tw/house/7296013", "YC0310034": "https://buy.yungching.com.tw/house/7234682", "YC0263276": "https://buy.yungching.com.tw/house/6219348", "YC0129613": "https://buy.yungching.com.tw/house/7215169", "YC0310040": "https://buy.yungching.com.tw/house/7095281", "YC0297297": "https://buy.yungching.com.tw/house/6766631", "YC0256421": "https://buy.yungching.com.tw/house/6081975", "YC0121461": "https://buy.yungching.com.tw/house/6970493", "YC0139049": "https://buy.yungching.com.tw/house/7327756", "YC0323524": "https://buy.yungching.com.tw/house/7517545", "YC0281468": "https://buy.yungching.com.tw/house/6550620", "YC0217208": "https://buy.yungching.com.tw/house/7423686", "YC0224428": "https://buy.yungching.com.tw/house/7547846", "YC0220502": "https://buy.yungching.com.tw/house/7503922", "YC0191728": "https://buy.yungching.com.tw/house/6494746", "YC0223777": "https://buy.yungching.com.tw/house/7553478", "YC0216126": "https://buy.yungching.com.tw/house/7212488", "YC0222336": "https://buy.yungching.com.tw/house/7424608", "YC0212281": "https://buy.yungching.com.tw/house/7078561", "YC0212279": "https://buy.yungching.com.tw/house/7162734", "YC0200856": "https://buy.yungching.com.tw/house/6741328", "YC0203680": "https://buy.yungching.com.tw/house/7348471", "YC0220489": "https://buy.yungching.com.tw/house/7375180", "YC0212905": "https://buy.yungching.com.tw/house/7209670", "YC0222738": "https://buy.yungching.com.tw/house/7508704", "YC0206918": "https://buy.yungching.com.tw/house/6903251", "YC0220500": "https://buy.yungching.com.tw/house/7399025", "YC0216131": "https://buy.yungching.com.tw/house/7223432", "YC0173929": "https://buy.yungching.com.tw/house/5726864", "YC0220474": "https://buy.yungching.com.tw/house/7443000", "YC0228892": "https://buy.yungching.com.tw/house/7638615", "YC0228881": "https://buy.yungching.com.tw/house/7645161", "YC0228884": "https://buy.yungching.com.tw/house/7629500", "YC0331233": "https://buy.yungching.com.tw/house/7632997", "YC0292993": "https://buy.yungching.com.tw/house/7379884", "YC0216157": "https://buy.yungching.com.tw/house/7427082", "YC0228875": "https://buy.yungching.com.tw/house/7509996", "YC1915713": "https://buy.yungching.com.tw/house/7472293", "YC0335207": "https://buy.yungching.com.tw/house/7473342", "YC0297317": "https://buy.yungching.com.tw/house/7379851", "YC0228877": "https://buy.yungching.com.tw/house/7528421", "YC1071759": "https://buy.yungching.com.tw/house/7485684", "YC1071755": "https://buy.yungching.com.tw/house/7583882", "YC0286895": "https://buy.yungching.com.tw/house/7379847", "YC1915697": "https://buy.yungching.com.tw/house/7444911", "YC1071751": "https://buy.yungching.com.tw/house/7441706", "YC1915689": "https://buy.yungching.com.tw/house/7444865", "YC1071724": "https://buy.yungching.com.tw/house/7452450", "YC1915700": "https://buy.yungching.com.tw/house/7444924", "YC0212164": "https://buy.yungching.com.tw/house/7537456", "YC0320159": "https://buy.yungching.com.tw/house/7423358", "YC0217185": "https://buy.yungching.com.tw/house/7372787", "YC1915786": "https://buy.yungching.com.tw/house/7580438", "YC0272385": "https://buy.yungching.com.tw/house/7379909", "YC0228878": "https://buy.yungching.com.tw/house/7525735", "YC1071778": "https://buy.yungching.com.tw/house/7492540", "YC1915734": "https://buy.yungching.com.tw/house/7478743", "YC1071784": "https://buy.yungching.com.tw/house/7503794", "YC1915659": "https://buy.yungching.com.tw/house/7443688", "YC1071816": "https://buy.yungching.com.tw/house/7593241", "YC1915779": "https://buy.yungching.com.tw/house/7574127", "YC1915783": "https://buy.yungching.com.tw/house/7598796", "YC1071788": "https://buy.yungching.com.tw/house/7565437", "YC0228887": "https://buy.yungching.com.tw/house/7593385", "YC1071808": "https://buy.yungching.com.tw/house/7568232", "YC0228888": "https://buy.yungching.com.tw/house/7596009", "YC1915791": "https://buy.yungching.com.tw/house/7596288", "YC0331226": "https://buy.yungching.com.tw/house/7584950", "YC1071811": "https://buy.yungching.com.tw/house/7559459", "YC1915629": "https://buy.yungching.com.tw/house/7443056", "YC1735235": "https://buy.yungching.com.tw/house/7379817", "YC1071792": "https://buy.yungching.com.tw/house/7508548", "YC1915730": "https://buy.yungching.com.tw/house/7489656", "YC1915760": "https://buy.yungching.com.tw/house/7567849", "YC1884139": "https://buy.yungching.com.tw/house/7423354", "YC0237238": "https://buy.yungching.com.tw/house/7379782", "YC1884142": "https://buy.yungching.com.tw/house/7423347", "YC0226755": "https://buy.yungching.com.tw/house/7432362", "YC0303279": "https://buy.yungching.com.tw/house/7379917", "YC0242311": "https://buy.yungching.com.tw/house/7379747", "YC0226772": "https://buy.yungching.com.tw/house/7475363"};
const SEED_META={"YC1095883": {"store": "吉安和平", "type": "華廈"}, "YC1058142": {"store": "吉安和平", "type": "透天"}, "YC1095880": {"store": "吉安和平", "type": "華廈"}, "YC1077976": {"store": "吉安和平", "type": "套房"}, "YC1095878": {"store": "吉安和平", "type": "公寓"}, "YC1095889": {"store": "吉安和平", "type": "別墅"}, "YC1095868": {"store": "吉安和平", "type": "透天"}, "YC1095890": {"store": "吉安和平", "type": ""}, "YC1094313": {"store": "吉安和平", "type": "店面"}, "YC1094327": {"store": "吉安和平", "type": "店面"}, "YC1094319": {"store": "吉安和平", "type": "車位"}, "YC1989390": {"store": "吉安和平", "type": ""}, "YC1095903": {"store": "吉安和平", "type": "套房"}, "YC1981477": {"store": "吉安和平", "type": "店面"}, "YC0327332": {"store": "吉安和平", "type": "建地"}, "YC1989396": {"store": "吉安和平", "type": "別墅"}, "YC1981495": {"store": "吉安和平", "type": "套房"}, "YC1094299": {"store": "吉安和平", "type": "套房"}, "YC1997861": {"store": "吉安和平", "type": "華廈"}, "YC1098972": {"store": "吉安和平", "type": ""}, "YC1094298": {"store": "吉安和平", "type": "店面"}, "YC1981480": {"store": "吉安和平", "type": "別墅"}, "YC1884186": {"store": "吉安和平", "type": "華廈"}, "YC0329674": {"store": "吉安和平", "type": "農地"}, "YC1102205": {"store": "吉安和平", "type": ""}, "YC0133984": {"store": "吉安和平", "type": "大樓"}, "YC1095904": {"store": "吉安和平", "type": "華廈"}, "YC1916362": {"store": "吉安和平", "type": ""}, "YC1981485": {"store": "吉安和平", "type": "別墅"}, "YC1977640": {"store": "吉安和平", "type": "大樓"}, "YC1098969": {"store": "吉安和平", "type": "建地"}, "YC1098965": {"store": "吉安和平", "type": "別墅"}, "YC1997851": {"store": "吉安和平", "type": "別墅"}, "YC0327322": {"store": "吉安和平", "type": "建地"}, "YC1981478": {"store": "吉安和平", "type": "別墅"}, "YC1997860": {"store": "吉安和平", "type": "套房"}, "YC1873281": {"store": "吉安和平", "type": "華廈"}, "YC1997858": {"store": "吉安和平", "type": "華廈"}, "YC0224451": {"store": "吉安和平", "type": "農地"}, "YC0321701": {"store": "吉安和平", "type": ""}, "YC1981482": {"store": "吉安和平", "type": "透天"}, "YC1997850": {"store": "吉安和平", "type": "別墅"}, "YC0132934": {"store": "吉安和平", "type": "大樓"}, "YC0132939": {"store": "吉安和平", "type": "大樓"}, "YC0133983": {"store": "吉安和平", "type": "大樓"}, "YC1981474": {"store": "吉安和平", "type": ""}, "YC1932419": {"store": "吉安和平", "type": "透天"}, "YC1989399": {"store": "吉安和平", "type": "透天"}, "YC1102210": {"store": "吉安和平", "type": "套房"}, "YC1102228": {"store": "吉安和平", "type": "透天"}, "YC1989391": {"store": "吉安和平", "type": "別墅"}, "YC0225246": {"store": "吉安和平", "type": "土地"}, "YC1977613": {"store": "吉安和平", "type": ""}, "YC1094296": {"store": "吉安和平", "type": "套房"}, "YC1095876": {"store": "吉安和平", "type": "別墅"}, "YC1989386": {"store": "吉安和平", "type": "別墅"}, "YC1098971": {"store": "吉安和平", "type": ""}, "YC1981493": {"store": "吉安和平", "type": "華廈"}, "YC1095893": {"store": "吉安和平", "type": "大樓"}, "YC0225251": {"store": "吉安和平", "type": "農地"}, "YC1102215": {"store": "吉安和平", "type": "公寓"}, "YC0224421": {"store": "吉安和平", "type": "農地"}, "YC0133981": {"store": "吉安和平", "type": "大樓"}, "YC0132937": {"store": "吉安和平", "type": "大樓"}, "YC0132936": {"store": "吉安和平", "type": "大樓"}, "YC1095905": {"store": "吉安和平", "type": "華廈"}, "YC1102216": {"store": "吉安和平", "type": "別墅"}, "YC1997855": {"store": "吉安和平", "type": "店面"}, "YC1997876": {"store": "吉安和平", "type": "套房"}, "YC1997871": {"store": "吉安和平", "type": "公寓"}, "YC1095901": {"store": "吉安和平", "type": "透天"}, "YC0329675": {"store": "吉安和平", "type": "農地"}, "YC1977614": {"store": "吉安和平", "type": "透天"}, "YC1102203": {"store": "吉安和平", "type": ""}, "YC1989383": {"store": "吉安和平", "type": "車位"}, "YC1997899": {"store": "吉安和平", "type": "華廈"}, "YC1098962": {"store": "吉安和平", "type": "別墅"}, "YC0320161": {"store": "吉安和平", "type": "農地"}, "YC1981488": {"store": "吉安和平", "type": "套房"}, "YC1981486": {"store": "吉安和平", "type": "別墅"}, "YC1102201": {"store": "吉安和平", "type": ""}, "YC1077890": {"store": "吉安和平", "type": "華廈"}, "YC1981481": {"store": "吉安和平", "type": ""}, "YC0327350": {"store": "吉安和平", "type": "農地"}, "YC0225227": {"store": "吉安和平", "type": "建地"}, "YC1873282": {"store": "吉安和平", "type": "套房"}, "YC1981479": {"store": "吉安和平", "type": "套房"}, "YC1997859": {"store": "吉安和平", "type": "華廈"}, "YC1981492": {"store": "吉安和平", "type": "華廈"}, "YC1997847": {"store": "吉安和平", "type": "套房"}, "YC0225250": {"store": "吉安和平", "type": "農地"}, "YC0321718": {"store": "吉安和平", "type": ""}, "YC1094320": {"store": "吉安和平", "type": "別墅"}, "YC0132940": {"store": "吉安和平", "type": "大樓"}, "YC1102202": {"store": "吉安和平", "type": "透天"}, "YC0132935": {"store": "吉安和平", "type": "大樓"}, "YC1094343": {"store": "吉安和平", "type": "透天"}, "YC0323475": {"store": "吉安和平", "type": "農地"}, "YC1094297": {"store": "吉安和平", "type": "大樓"}, "YC0132933": {"store": "吉安和平", "type": "大樓"}, "YC1997852": {"store": "吉安和平", "type": "別墅"}, "YC1095867": {"store": "吉安和平", "type": ""}, "YC1981497": {"store": "吉安和平", "type": ""}, "YC1932404": {"store": "吉安和平", "type": "別墅"}, "YC1981473": {"store": "吉安和平", "type": ""}, "YC1981487": {"store": "吉安和平", "type": "別墅"}, "YC0327345": {"store": "吉安和平", "type": "農地"}, "YC1997846": {"store": "吉安和平", "type": ""}, "YC1077961": {"store": "吉安和平", "type": "套房"}, "YC1977659": {"store": "吉安和平", "type": "華廈"}, "YC1997856": {"store": "吉安和平", "type": "華廈"}, "YC1964314": {"store": "吉安和平", "type": "店面"}, "YC1089315": {"store": "吉安和平", "type": "透天"}, "YC1981463": {"store": "吉安和平", "type": "套房"}, "YC1925533": {"store": "吉安和平", "type": "車位"}, "YC1997869": {"store": "吉安和平", "type": "透天"}, "YC1997868": {"store": "吉安和平", "type": "華廈"}, "YC1932433": {"store": "吉安和平", "type": "套房"}, "YC0132938": {"store": "吉安和平", "type": "大樓"}, "YC1989384": {"store": "吉安和平", "type": "透天"}, "YC0133982": {"store": "吉安和平", "type": "大樓"}, "YC0327337": {"store": "吉安和平", "type": "農地"}, "YC1989395": {"store": "吉安和平", "type": ""}, "YC0073995": {"store": "吉安和平", "type": ""}, "YC0323483": {"store": "吉安和平", "type": "建地"}, "YC1102221": {"store": "吉安和平", "type": "別墅"}, "YC1098978": {"store": "吉安和平", "type": "農地"}, "YC1945599": {"store": "吉安和平", "type": ""}, "YC1981499": {"store": "吉安和平", "type": ""}, "YC1977666": {"store": "吉安和平", "type": ""}, "YC1658240": {"store": "吉安和平", "type": "套房"}, "YC1061906": {"store": "吉安和平", "type": "別墅"}, "YC1866465": {"store": "吉安和平", "type": "透天"}, "YC1686087": {"store": "吉安和平", "type": "華廈"}, "YC1785466": {"store": "吉安和平", "type": "別墅"}, "YC1055814": {"store": "吉安和平", "type": ""}, "YC0291226": {"store": "吉安和平", "type": ""}, "YC0305863": {"store": "吉安和平", "type": "農地"}, "YC1658242": {"store": "吉安和平", "type": "店面"}, "YC0176780": {"store": "吉安和平", "type": "農地"}, "YC1012977": {"store": "吉安和平", "type": ""}, "YC1758077": {"store": "吉安和平", "type": "別墅"}, "YC1058148": {"store": "吉安和平", "type": ""}, "YC1903278": {"store": "吉安和平", "type": ""}, "YC1890744": {"store": "吉安和平", "type": "別墅"}, "YC1853456": {"store": "吉安和平", "type": "華廈"}, "YC1730511": {"store": "吉安和平", "type": "別墅"}, "YC1785437": {"store": "吉安和平", "type": "別墅"}, "YC1692485": {"store": "吉安和平", "type": "透天"}, "YC0310042": {"store": "吉安和平", "type": "建地"}, "YC0114239": {"store": "吉安和平", "type": "農地"}, "YC1884198": {"store": "吉安和平", "type": ""}, "YC0281441": {"store": "吉安和平", "type": "農地"}, "YC1049094": {"store": "吉安和平", "type": "別墅"}, "YC1873265": {"store": "吉安和平", "type": ""}, "YC0220286": {"store": "吉安和平", "type": "農地"}, "YC1873329": {"store": "吉安和平", "type": "透天"}, "YC0310041": {"store": "吉安和平", "type": "建地"}, "YC1038101": {"store": "吉安和平", "type": "透天"}, "YC0313591": {"store": "吉安和平", "type": "建地"}, "YC1692438": {"store": "吉安和平", "type": ""}, "YC1041003": {"store": "吉安和平", "type": "別墅"}, "YC0315566": {"store": "吉安和平", "type": "農地"}, "YC1730486": {"store": "吉安和平", "type": ""}, "YC1067402": {"store": "吉安和平", "type": "大樓"}, "YC1031793": {"store": "吉安和平", "type": "別墅"}, "YC1067444": {"store": "吉安和平", "type": "華廈"}, "YC1692435": {"store": "吉安和平", "type": "別墅"}, "YC1873279": {"store": "吉安和平", "type": "華廈"}, "YC1538757": {"store": "吉安和平", "type": "透天"}, "YC1700646": {"store": "吉安和平", "type": ""}, "YC1061870": {"store": "吉安和平", "type": "大樓"}, "YC1873269": {"store": "吉安和平", "type": ""}, "YC1658224": {"store": "吉安和平", "type": "套房"}, "YC1798579": {"store": "吉安和平", "type": "華廈"}, "YC1903292": {"store": "吉安和平", "type": "華廈"}, "YC1847247": {"store": "吉安和平", "type": "大樓"}, "YC0210281": {"store": "吉安和平", "type": "建地"}, "YC1735249": {"store": "吉安和平", "type": "套房"}, "YC0317683": {"store": "吉安和平", "type": "農地"}, "YC1673135": {"store": "吉安和平", "type": "華廈"}, "YC0177599": {"store": "吉安和平", "type": ""}, "YC1067427": {"store": "吉安和平", "type": ""}, "YC1834276": {"store": "吉安和平", "type": "透天"}, "YC1884154": {"store": "吉安和平", "type": "透天"}, "YC1873317": {"store": "吉安和平", "type": ""}, "YC1785468": {"store": "吉安和平", "type": "別墅"}, "YC1798533": {"store": "吉安和平", "type": "華廈"}, "YC1873308": {"store": "吉安和平", "type": "店面"}, "YC1785438": {"store": "吉安和平", "type": "別墅"}, "YC0254355": {"store": "吉安和平", "type": "土地"}, "YC1884143": {"store": "吉安和平", "type": "華廈"}, "YC1824724": {"store": "吉安和平", "type": "店面"}, "YC1061915": {"store": "吉安和平", "type": "華廈"}, "YC0303246": {"store": "吉安和平", "type": "農地"}, "YC1785467": {"store": "吉安和平", "type": "別墅"}, "YC0957048": {"store": "吉安和平", "type": "別墅"}, "YC0272371": {"store": "吉安和平", "type": "農地"}, "YC1785407": {"store": "吉安和平", "type": "別墅"}, "YC1613104": {"store": "吉安和平", "type": "套房"}, "YC1049085": {"store": "吉安和平", "type": ""}, "YC1730492": {"store": "吉安和平", "type": "透天"}, "YC0272390": {"store": "吉安和平", "type": ""}, "YC1673160": {"store": "吉安和平", "type": "店面"}, "YC1647397": {"store": "吉安和平", "type": ""}, "YC1758047": {"store": "吉安和平", "type": "公寓"}, "YC1658241": {"store": "吉安和平", "type": "透天"}, "YC1873325": {"store": "吉安和平", "type": "別墅"}, "YC1686039": {"store": "吉安和平", "type": "透天"}, "YC1785469": {"store": "吉安和平", "type": "別墅"}, "YC1845446": {"store": "吉安和平", "type": "別墅"}, "YC1785470": {"store": "吉安和平", "type": "別墅"}, "YC1903272": {"store": "吉安和平", "type": "店面"}, "YC1613044": {"store": "吉安和平", "type": "建地"}, "YC1884157": {"store": "吉安和平", "type": "華廈"}, "YC1785462": {"store": "吉安和平", "type": "別墅"}, "YC1884109": {"store": "吉安和平", "type": "華廈"}, "YC1043277": {"store": "吉安和平", "type": "透天"}, "YC1903277": {"store": "吉安和平", "type": ""}, "YC0132874": {"store": "吉安和平", "type": ""}, "YC0268503": {"store": "吉安和平", "type": "別墅"}, "YC0286889": {"store": "吉安和平", "type": "農地"}, "YC0210763": {"store": "吉安和平", "type": "土地"}, "YC0323521": {"store": "吉安和平", "type": "農地"}, "YC0186359": {"store": "吉安和平", "type": "農地"}, "YC0323505": {"store": "吉安和平", "type": "農地"}, "YC0308275": {"store": "吉安和平", "type": "農地"}, "YC1751807": {"store": "吉安和平", "type": "透天"}, "YC0321733": {"store": "吉安和平", "type": "農地"}, "YC0277215": {"store": "吉安和平", "type": "農地"}, "YC0131093": {"store": "吉安和平", "type": "華廈"}, "YC0313584": {"store": "吉安和平", "type": "農地"}, "YC0308260": {"store": "吉安和平", "type": ""}, "YC0121462": {"store": "吉安和平", "type": "華廈"}, "YC0286897": {"store": "吉安和平", "type": "店面"}, "YC0321738": {"store": "吉安和平", "type": "建地"}, "YC0317676": {"store": "吉安和平", "type": "建地"}, "YC0310034": {"store": "吉安和平", "type": "農地"}, "YC0263276": {"store": "吉安和平", "type": ""}, "YC0129613": {"store": "吉安和平", "type": ""}, "YC0310040": {"store": "吉安和平", "type": "農地"}, "YC0297297": {"store": "吉安和平", "type": "農地"}, "YC0256421": {"store": "吉安和平", "type": ""}, "YC0121461": {"store": "吉安和平", "type": "華廈"}, "YC0139049": {"store": "吉安和平", "type": "農地"}, "YC0323524": {"store": "吉安和平", "type": ""}, "YC0281468": {"store": "吉安和平", "type": "農地"}, "YC0217208": {"store": "吉安和平", "type": "建地"}, "YC0224428": {"store": "吉安和平", "type": "農地"}, "YC0220502": {"store": "吉安和平", "type": "農地"}, "YC0191728": {"store": "吉安和平", "type": "農地"}, "YC0223777": {"store": "吉安和平", "type": "農地"}, "YC0216126": {"store": "吉安和平", "type": "農地"}, "YC0222336": {"store": "吉安和平", "type": "農地"}, "YC0212281": {"store": "吉安和平", "type": "農地"}, "YC0212279": {"store": "吉安和平", "type": "農地"}, "YC0200856": {"store": "吉安和平", "type": "農地"}, "YC0203680": {"store": "吉安和平", "type": "建地"}, "YC0220489": {"store": "吉安和平", "type": "農地"}, "YC0212905": {"store": "吉安和平", "type": "店面"}, "YC0222738": {"store": "吉安和平", "type": "農地"}, "YC0206918": {"store": "吉安和平", "type": "建地"}, "YC0220500": {"store": "吉安和平", "type": "農地"}, "YC0216131": {"store": "吉安和平", "type": "土地"}, "YC0173929": {"store": "吉安和平", "type": "農地"}, "YC0220474": {"store": "吉安和平", "type": ""}, "YC1071741": {"store": "重劃和平", "type": "大樓"}, "YC1071760": {"store": "重劃和平", "type": ""}, "YC1071814": {"store": "重劃和平", "type": ""}, "YC1071803": {"store": "重劃和平", "type": "別墅"}, "YC1071790": {"store": "重劃和平", "type": "透天"}, "YC1071810": {"store": "重劃和平", "type": "別墅"}, "YC1071761": {"store": "重劃和平", "type": "透天"}, "YC1071804": {"store": "重劃和平", "type": "透天"}, "YC0335212": {"store": "重劃和平", "type": "建地"}, "YC0335186": {"store": "重劃和平", "type": ""}, "YC1071806": {"store": "重劃和平", "type": ""}, "YC1915770": {"store": "重劃和平", "type": "別墅"}, "YC0331228": {"store": "重劃和平", "type": "建地"}, "YC0331229": {"store": "重劃和平", "type": ""}, "YC1915782": {"store": "重劃和平", "type": "別墅"}, "YC0228892": {"store": "重劃和平", "type": "建地"}, "YC0335205": {"store": "重劃和平", "type": "建地"}, "YC1915776": {"store": "重劃和平", "type": ""}, "YC0228881": {"store": "重劃和平", "type": "農地"}, "YC0331221": {"store": "重劃和平", "type": ""}, "YC1915763": {"store": "重劃和平", "type": ""}, "YC0228908": {"store": "重劃和平", "type": ""}, "YC0331223": {"store": "重劃和平", "type": "建地"}, "YC0228895": {"store": "重劃和平", "type": "農地"}, "YC0228876": {"store": "重劃和平", "type": "農地"}, "YC0228894": {"store": "重劃和平", "type": "農地"}, "YC1915732": {"store": "重劃和平", "type": "別墅"}, "YC0228884": {"store": "重劃和平", "type": "農地"}, "YC1094347": {"store": "重劃和平", "type": "別墅"}, "YC0335204": {"store": "重劃和平", "type": "農地"}, "YC0226763": {"store": "重劃和平", "type": "建地"}, "YC1915795": {"store": "重劃和平", "type": "別墅"}, "YC0228886": {"store": "重劃和平", "type": ""}, "YC1071794": {"store": "重劃和平", "type": "車位"}, "YC0331233": {"store": "重劃和平", "type": "建地"}, "YC1977671": {"store": "重劃和平", "type": "透天"}, "YC1071813": {"store": "重劃和平", "type": "華廈"}, "YC1071770": {"store": "重劃和平", "type": "別墅"}, "YC1915638": {"store": "重劃和平", "type": ""}, "YC1071817": {"store": "重劃和平", "type": "公寓"}, "YC0191205": {"store": "重劃和平", "type": "農地"}, "YC0335191": {"store": "重劃和平", "type": "土地"}, "YC0226743": {"store": "重劃和平", "type": "農地"}, "YC0310048": {"store": "重劃和平", "type": "農地"}, "YC0335194": {"store": "重劃和平", "type": "建地"}, "YC0223742": {"store": "重劃和平", "type": "農地"}, "YC0223747": {"store": "重劃和平", "type": ""}, "YC1068484": {"store": "重劃和平", "type": "透天"}, "YC0323479": {"store": "重劃和平", "type": "農地"}, "YC0303264": {"store": "重劃和平", "type": ""}, "YC0303256": {"store": "重劃和平", "type": ""}, "YC0292993": {"store": "重劃和平", "type": "農地"}, "YC0216157": {"store": "重劃和平", "type": "建地"}, "YC0228875": {"store": "重劃和平", "type": "農地"}, "YC0335218": {"store": "重劃和平", "type": "農地"}, "YC0335181": {"store": "重劃和平", "type": "農地"}, "YC0320158": {"store": "重劃和平", "type": "農地"}, "YC0308274": {"store": "重劃和平", "type": "農地"}, "YC0228879": {"store": "重劃和平", "type": "建地"}, "YC1070024": {"store": "重劃和平", "type": "別墅"}, "YC1915751": {"store": "重劃和平", "type": ""}, "YC1925552": {"store": "重劃和平", "type": "透天"}, "YC0226780": {"store": "重劃和平", "type": "農地"}, "YC0186754": {"store": "重劃和平", "type": "建地"}, "YC1915694": {"store": "重劃和平", "type": "華廈"}, "YC1915698": {"store": "重劃和平", "type": "華廈"}, "YC1915619": {"store": "重劃和平", "type": "華廈"}, "YC1915684": {"store": "重劃和平", "type": "華廈"}, "YC1915657": {"store": "重劃和平", "type": ""}, "YC1915690": {"store": "重劃和平", "type": "華廈"}, "YC1915655": {"store": "重劃和平", "type": "別墅"}, "YC1890721": {"store": "重劃和平", "type": "別墅"}, "YC1915713": {"store": "重劃和平", "type": "廠房"}, "YC1915653": {"store": "重劃和平", "type": "店面"}, "YC1916352": {"store": "重劃和平", "type": "套房"}, "YC1915645": {"store": "重劃和平", "type": "華廈"}, "YC1915737": {"store": "重劃和平", "type": "透天"}, "YC1977673": {"store": "重劃和平", "type": "透天"}, "YC1915757": {"store": "重劃和平", "type": ""}, "YC1068495": {"store": "重劃和平", "type": "透天"}, "YC1071782": {"store": "重劃和平", "type": "華廈"}, "YC1071744": {"store": "重劃和平", "type": "華廈"}, "YC1075221": {"store": "重劃和平", "type": "透天"}, "YC1915736": {"store": "重劃和平", "type": "店面"}, "YC1915687": {"store": "重劃和平", "type": "華廈"}, "YC1824712": {"store": "重劃和平", "type": "華廈"}, "YC1915787": {"store": "重劃和平", "type": "透天"}, "YC1915733": {"store": "重劃和平", "type": ""}, "YC0228880": {"store": "重劃和平", "type": "建地"}, "YC1915775": {"store": "重劃和平", "type": "透天"}, "YC0331225": {"store": "重劃和平", "type": "農地"}, "YC1915746": {"store": "重劃和平", "type": "別墅"}, "YC0313564": {"store": "重劃和平", "type": ""}, "YC1071791": {"store": "重劃和平", "type": "別墅"}, "YC0290292": {"store": "重劃和平", "type": "建地"}, "YC1915724": {"store": "重劃和平", "type": "華廈"}, "YC1020500": {"store": "重劃和平", "type": ""}, "YC1071756": {"store": "重劃和平", "type": "華廈"}, "YC1068471": {"store": "重劃和平", "type": "套房"}, "YC1038107": {"store": "重劃和平", "type": "別墅"}, "YC0335207": {"store": "重劃和平", "type": "建地"}, "YC0223748": {"store": "重劃和平", "type": ""}, "YC1915643": {"store": "重劃和平", "type": "華廈"}, "YC1061879": {"store": "重劃和平", "type": "大樓"}, "YC1068421": {"store": "重劃和平", "type": "店面"}, "YC1915642": {"store": "重劃和平", "type": "華廈"}, "YC1394388": {"store": "重劃和平", "type": ""}, "YC0209665": {"store": "重劃和平", "type": ""}, "YC0220514": {"store": "重劃和平", "type": "農地"}, "YC0223745": {"store": "重劃和平", "type": "農地"}, "YC0329641": {"store": "重劃和平", "type": "農地"}, "YC0297317": {"store": "重劃和平", "type": "建地"}, "YC0315554": {"store": "重劃和平", "type": "建地"}, "YC0313605": {"store": "重劃和平", "type": "土地"}, "YC0228874": {"store": "重劃和平", "type": "農地"}, "YC0226779": {"store": "重劃和平", "type": "農地"}, "YC0335219": {"store": "重劃和平", "type": "農地"}, "YC0329648": {"store": "重劃和平", "type": "土地"}, "YC0129626": {"store": "重劃和平", "type": "建地"}, "YC0291239": {"store": "重劃和平", "type": "農地"}, "YC0184218": {"store": "重劃和平", "type": "土地"}, "YC0226767": {"store": "重劃和平", "type": "農地"}, "YC0329643": {"store": "重劃和平", "type": "建地"}, "YC0228877": {"store": "重劃和平", "type": "建地"}, "YC0228873": {"store": "重劃和平", "type": "農地"}, "YC1915664": {"store": "重劃和平", "type": ""}, "YC1071737": {"store": "重劃和平", "type": "透天"}, "YC1903324": {"store": "重劃和平", "type": "華廈"}, "YC1903325": {"store": "重劃和平", "type": "華廈"}, "YC1915688": {"store": "重劃和平", "type": "華廈"}, "YC1915753": {"store": "重劃和平", "type": ""}, "YC1071780": {"store": "重劃和平", "type": "華廈"}, "YC1915616": {"store": "重劃和平", "type": "透天"}, "YC1915740": {"store": "重劃和平", "type": "別墅"}, "YC1071752": {"store": "重劃和平", "type": "透天"}, "YC1915632": {"store": "重劃和平", "type": ""}, "YC1071759": {"store": "重劃和平", "type": "華廈"}, "YC1915726": {"store": "重劃和平", "type": "別墅"}, "YC1071787": {"store": "重劃和平", "type": ""}, "YC1915749": {"store": "重劃和平", "type": ""}, "YC1884119": {"store": "重劃和平", "type": "別墅"}, "YC1915695": {"store": "重劃和平", "type": "華廈"}, "YC1915768": {"store": "重劃和平", "type": "套房"}, "YC1071774": {"store": "重劃和平", "type": "華廈"}, "YC1071773": {"store": "重劃和平", "type": "華廈"}, "YC1071755": {"store": "重劃和平", "type": ""}, "YC1071779": {"store": "重劃和平", "type": "店面"}, "YC1853454": {"store": "重劃和平", "type": ""}, "YC0226774": {"store": "重劃和平", "type": "土地"}, "YC1915723": {"store": "重劃和平", "type": "華廈"}, "YC0286892": {"store": "重劃和平", "type": "農地"}, "YC1884176": {"store": "重劃和平", "type": ""}, "YC1538784": {"store": "重劃和平", "type": ""}, "YC1613054": {"store": "重劃和平", "type": ""}, "YC0217183": {"store": "重劃和平", "type": "農地"}, "YC0242276": {"store": "重劃和平", "type": ""}, "YC1049087": {"store": "重劃和平", "type": ""}, "YC1915785": {"store": "重劃和平", "type": "透天"}, "YC0315966": {"store": "重劃和平", "type": "農地"}, "YC0335188": {"store": "重劃和平", "type": "農地"}, "YC0220516": {"store": "重劃和平", "type": "建地"}, "YC0303241": {"store": "重劃和平", "type": ""}, "YC0228871": {"store": "重劃和平", "type": "建地"}, "YC0286895": {"store": "重劃和平", "type": "農地"}, "YC1906003": {"store": "重劃和平", "type": "農地"}, "YC0226764": {"store": "重劃和平", "type": "農地"}, "YC0335216": {"store": "重劃和平", "type": "建地"}, "YC0226760": {"store": "重劃和平", "type": ""}, "YC0335217": {"store": "重劃和平", "type": "農地"}, "YC0335200": {"store": "重劃和平", "type": "建地"}, "YC0195612": {"store": "重劃和平", "type": "農地"}, "YC1785397": {"store": "重劃和平", "type": "店面"}, "YC0226770": {"store": "重劃和平", "type": "農地"}, "YC0335208": {"store": "重劃和平", "type": "農地"}, "YC0226745": {"store": "重劃和平", "type": ""}, "YC1916389": {"store": "重劃和平", "type": ""}, "YC1068472": {"store": "重劃和平", "type": "套房"}, "YC1915692": {"store": "重劃和平", "type": "華廈"}, "YC1915717": {"store": "重劃和平", "type": "店面"}, "YC1915681": {"store": "重劃和平", "type": "華廈"}, "YC1915651": {"store": "重劃和平", "type": ""}, "YC1916423": {"store": "重劃和平", "type": "車位"}, "YC1903336": {"store": "重劃和平", "type": "華廈"}, "YC1915697": {"store": "重劃和平", "type": "華廈"}, "YC1071751": {"store": "重劃和平", "type": "別墅"}, "YC1915689": {"store": "重劃和平", "type": "華廈"}, "YC1071724": {"store": "重劃和平", "type": "華廈"}, "YC1915640": {"store": "重劃和平", "type": ""}, "YC1915691": {"store": "重劃和平", "type": "華廈"}, "YC1915700": {"store": "重劃和平", "type": "華廈"}, "YC1915628": {"store": "重劃和平", "type": "別墅"}, "YC1915635": {"store": "重劃和平", "type": "透天"}, "YC1890737": {"store": "重劃和平", "type": ""}, "YC1915767": {"store": "重劃和平", "type": "別墅"}, "YC1071754": {"store": "重劃和平", "type": "華廈"}, "YC1915696": {"store": "重劃和平", "type": "華廈"}, "YC1915759": {"store": "重劃和平", "type": "透天"}, "YC1915650": {"store": "重劃和平", "type": ""}, "YC1071775": {"store": "重劃和平", "type": ""}, "YC1915658": {"store": "重劃和平", "type": ""}, "YC1915741": {"store": "重劃和平", "type": ""}, "YC1915714": {"store": "重劃和平", "type": "車位"}, "YC1903358": {"store": "重劃和平", "type": ""}, "YC1915685": {"store": "重劃和平", "type": "華廈"}, "YC1915784": {"store": "重劃和平", "type": "華廈"}, "YC1977674": {"store": "重劃和平", "type": "透天"}, "YC1915769": {"store": "重劃和平", "type": "別墅"}, "YC0226769": {"store": "重劃和平", "type": "農地"}, "YC1915774": {"store": "重劃和平", "type": "華廈"}, "YC0212164": {"store": "重劃和平", "type": "農地"}, "YC1798585": {"store": "重劃和平", "type": "華廈"}, "YC1915722": {"store": "重劃和平", "type": "別墅"}, "YC1915673": {"store": "重劃和平", "type": ""}, "YC1915644": {"store": "重劃和平", "type": "華廈"}, "YC1071777": {"store": "重劃和平", "type": "透天"}, "YC1068426": {"store": "重劃和平", "type": ""}, "YC1058166": {"store": "重劃和平", "type": ""}, "YC1915649": {"store": "重劃和平", "type": "華廈"}, "YC1915641": {"store": "重劃和平", "type": ""}, "YC1915615": {"store": "重劃和平", "type": "華廈"}, "YC1847243": {"store": "重劃和平", "type": "店面"}, "YC0226771": {"store": "重劃和平", "type": "農地"}, "YC1847242": {"store": "重劃和平", "type": "別墅"}, "YC0192571": {"store": "重劃和平", "type": "農地"}, "YC0335185": {"store": "重劃和平", "type": "建地"}, "YC0335182": {"store": "重劃和平", "type": "農地"}, "YC0329649": {"store": "重劃和平", "type": "農地"}, "YC0335184": {"store": "重劃和平", "type": "建地"}, "YC0329646": {"store": "重劃和平", "type": ""}, "YC0220501": {"store": "重劃和平", "type": "建地"}, "YC0329647": {"store": "重劃和平", "type": "農地"}, "YC1915634": {"store": "重劃和平", "type": "別墅"}, "YC0329645": {"store": "重劃和平", "type": "農地"}, "YC0293010": {"store": "重劃和平", "type": "農地"}, "YC0320159": {"store": "重劃和平", "type": "農地"}, "YC0217185": {"store": "重劃和平", "type": "建地"}, "YC0281470": {"store": "重劃和平", "type": "建地"}, "YC0291232": {"store": "重劃和平", "type": "農地"}, "YC0305864": {"store": "重劃和平", "type": "農地"}, "YC0249713": {"store": "重劃和平", "type": "農地"}, "YC1932390": {"store": "重劃和平", "type": ""}, "YC0313565": {"store": "重劃和平", "type": "農地"}, "YC0335201": {"store": "重劃和平", "type": "農地"}, "YC1031792": {"store": "重劃和平", "type": "透天"}, "YC1915742": {"store": "重劃和平", "type": "別墅"}, "YC1915656": {"store": "重劃和平", "type": "別墅"}, "YC1071789": {"store": "重劃和平", "type": "華廈"}, "YC1884112": {"store": "重劃和平", "type": "公寓"}, "YC1915719": {"store": "重劃和平", "type": "大樓"}, "YC1915663": {"store": "重劃和平", "type": "華廈"}, "YC1915699": {"store": "重劃和平", "type": "華廈"}, "YC1070032": {"store": "重劃和平", "type": "華廈"}, "YC1915735": {"store": "重劃和平", "type": ""}, "YC1071723": {"store": "重劃和平", "type": "大樓"}, "YC1884192": {"store": "重劃和平", "type": "透天"}, "YC1071728": {"store": "重劃和平", "type": ""}, "YC1071750": {"store": "重劃和平", "type": "透天"}, "YC1915693": {"store": "重劃和平", "type": "華廈"}, "YC1915624": {"store": "重劃和平", "type": ""}, "YC1070023": {"store": "重劃和平", "type": ""}, "YC1915661": {"store": "重劃和平", "type": ""}, "YC0335192": {"store": "重劃和平", "type": ""}, "YC0335187": {"store": "重劃和平", "type": "農地"}, "YC1915778": {"store": "重劃和平", "type": "華廈"}, "YC1915773": {"store": "重劃和平", "type": "華廈"}, "YC1071768": {"store": "重劃和平", "type": "華廈"}, "YC0313563": {"store": "重劃和平", "type": ""}, "YC0282915": {"store": "重劃和平", "type": "建地"}, "YC0226773": {"store": "重劃和平", "type": "土地"}, "YC0226778": {"store": "重劃和平", "type": "農地"}, "YC1915750": {"store": "重劃和平", "type": "店面"}, "YC1915731": {"store": "重劃和平", "type": "華廈"}, "YC1915725": {"store": "重劃和平", "type": "華廈"}, "YC1071772": {"store": "重劃和平", "type": "華廈"}, "YC1715140": {"store": "重劃和平", "type": "公寓"}, "YC0220486": {"store": "重劃和平", "type": ""}, "YC1071739": {"store": "重劃和平", "type": ""}, "YC1915786": {"store": "重劃和平", "type": "大樓"}, "YC1916372": {"store": "重劃和平", "type": ""}, "YC1884163": {"store": "重劃和平", "type": ""}, "YC1597532": {"store": "重劃和平", "type": "華廈"}, "YC1853455": {"store": "重劃和平", "type": ""}, "YC1070012": {"store": "重劃和平", "type": "透天"}, "YC1071748": {"store": "重劃和平", "type": "透天"}, "YC1915720": {"store": "重劃和平", "type": "別墅"}, "YC0243234": {"store": "重劃和平", "type": ""}, "YC0329642": {"store": "重劃和平", "type": "農地"}, "YC0226748": {"store": "重劃和平", "type": "土地"}, "YC0335196": {"store": "重劃和平", "type": "建地"}, "YC0226762": {"store": "重劃和平", "type": ""}, "YC0192588": {"store": "重劃和平", "type": "建地"}, "YC0293043": {"store": "重劃和平", "type": "農地"}, "YC0305865": {"store": "重劃和平", "type": "農地"}, "YC0206933": {"store": "重劃和平", "type": "建地"}, "YC0272385": {"store": "重劃和平", "type": "農地"}, "YC0329650": {"store": "重劃和平", "type": "農地"}, "YC0218501": {"store": "重劃和平", "type": "農地"}, "YC0223741": {"store": "重劃和平", "type": "農地"}, "YC0132862": {"store": "重劃和平", "type": "建地"}, "YC0228878": {"store": "重劃和平", "type": "建地"}, "YC0226775": {"store": "重劃和平", "type": "農地"}, "YC0335210": {"store": "重劃和平", "type": "建地"}, "YC1915738": {"store": "重劃和平", "type": "透天"}, "YC1903282": {"store": "重劃和平", "type": ""}, "YC1884178": {"store": "重劃和平", "type": ""}, "YC1071783": {"store": "重劃和平", "type": "華廈"}, "YC1903335": {"store": "重劃和平", "type": "華廈"}, "YC1070066": {"store": "重劃和平", "type": "套房"}, "YC1915686": {"store": "重劃和平", "type": "華廈"}, "YC1058177": {"store": "重劃和平", "type": "別墅"}, "YC1884196": {"store": "重劃和平", "type": "華廈"}, "YC1071732": {"store": "重劃和平", "type": "別墅"}, "YC1915682": {"store": "重劃和平", "type": "華廈"}, "YC1873311": {"store": "重劃和平", "type": "別墅"}, "YC1915654": {"store": "重劃和平", "type": ""}, "YC1071778": {"store": "重劃和平", "type": ""}, "YC1915734": {"store": "重劃和平", "type": ""}, "YC1071784": {"store": "重劃和平", "type": "華廈"}, "YC1915659": {"store": "重劃和平", "type": ""}, "YC1071816": {"store": "重劃和平", "type": ""}, "YC1915779": {"store": "重劃和平", "type": "華廈"}, "YC1915783": {"store": "重劃和平", "type": "透天"}, "YC1071788": {"store": "重劃和平", "type": "透天"}, "YC0228887": {"store": "重劃和平", "type": "農地"}, "YC1071808": {"store": "重劃和平", "type": "大樓"}, "YC0228888": {"store": "重劃和平", "type": "農地"}, "YC1915791": {"store": "重劃和平", "type": "套房"}, "YC0331226": {"store": "重劃和平", "type": "農地"}, "YC1071811": {"store": "重劃和平", "type": ""}, "YC1915629": {"store": "重劃和平", "type": "別墅"}, "YC1735235": {"store": "重劃和平", "type": "套房"}, "YC1071792": {"store": "重劃和平", "type": ""}, "YC1915730": {"store": "重劃和平", "type": "華廈"}, "YC1915760": {"store": "重劃和平", "type": "大樓"}, "YC1884139": {"store": "重劃和平", "type": "別墅"}, "YC0237238": {"store": "重劃和平", "type": ""}, "YC1884142": {"store": "重劃和平", "type": ""}, "YC0226755": {"store": "重劃和平", "type": "土地"}, "YC0303279": {"store": "重劃和平", "type": "農地"}, "YC0242311": {"store": "重劃和平", "type": "農地"}, "YC0226772": {"store": "重劃和平", "type": "農地"}};
const SEED_PEOPLE=[{"name": "何怡珍", "phone": "0986061138", "store": "吉安和平"}, {"name": "唐語茜", "phone": "0907099796", "store": "吉安和平"}, {"name": "陳子茜", "phone": "0916806060", "store": "吉安和平"}, {"name": "林素鈴", "phone": "0984251430", "store": "吉安和平"}, {"name": "唐嘉萍", "phone": "0926519639", "store": "吉安和平"}, {"name": "黎杭菊", "phone": "0919912666", "store": "吉安和平"}, {"name": "瞿君容", "phone": "0928688378", "store": "吉安和平"}, {"name": "戴淑萍", "phone": "0915473473", "store": "吉安和平"}, {"name": "黃進財", "phone": "0932655562", "store": "吉安和平"}, {"name": "林佳樺", "phone": "0916330332", "store": "重劃和平"}, {"name": "洪慈君", "phone": "0981557937", "store": "吉安和平"}, {"name": "鄭志偉", "phone": "0925120261", "store": "吉安和平"}, {"name": "周靖富", "phone": "0989554354", "store": "吉安和平"}, {"name": "羅毅展", "phone": "0937621529", "store": "吉安和平"}, {"name": "温珞廷", "phone": "0922655883", "store": "吉安和平"}, {"name": "盧姿妙", "phone": "0937975437", "store": "吉安和平"}, {"name": "邱慧玲", "phone": "0913929282", "store": "吉安和平"}, {"name": "林煥鈞", "phone": "0903530994", "store": "吉安和平"}, {"name": "游繪民", "phone": "0922910430", "store": "重劃和平"}, {"name": "彭曉君", "phone": "0921337128", "store": "吉安和平"}, {"name": "古家銘", "phone": "0978047788", "store": "吉安和平"}, {"name": "許耕豪", "phone": "0978330202", "store": "吉安和平"}, {"name": "林億盈", "phone": "0919289570", "store": "吉安和平"}, {"name": "李建明", "phone": "0926667893", "store": "重劃和平"}, {"name": "陳詩羽", "phone": "0979286968", "store": "吉安和平"}, {"name": "陳姸邑", "phone": "0917832950", "store": "吉安和平"}, {"name": "游立銘", "phone": "0912469856", "store": "吉安和平"}, {"name": "彭康政", "phone": "0987733769", "store": "重劃和平"}, {"name": "林瑋倢", "phone": "0978179652", "store": "吉安和平"}, {"name": "張美姝", "phone": "0985681079", "store": "吉安和平"}, {"name": "錢宜邦", "phone": "0931385718", "store": "吉安和平"}, {"name": "楊耀華", "phone": "0976093663", "store": "重劃和平"}, {"name": "何佳蓉", "phone": "0913233771", "store": "吉安和平"}, {"name": "吳福隆", "phone": "0977384919", "store": "重劃和平"}, {"name": "郭逢英", "phone": "0921039532", "store": "重劃和平"}, {"name": "游貴宏", "phone": "0986681276", "store": "重劃和平"}, {"name": "余立夫", "phone": "0972881800", "store": "吉安和平"}, {"name": "鍾元迪", "phone": "0938366660", "store": "吉安和平"}, {"name": "馮郁涵", "phone": "0919355092", "store": "吉安和平"}, {"name": "彭勝銀", "phone": "0919074266", "store": "重劃和平"}, {"name": "賴偉鴻", "phone": "0955303212", "store": "重劃和平"}, {"name": "賴柏元", "phone": "0987065625", "store": "吉安和平"}, {"name": "鍾嘉祐", "phone": "0907323266", "store": "重劃和平"}, {"name": "高銘謙", "phone": "0933616504", "store": "吉安和平"}, {"name": "葉蕙菱", "phone": "0915390956", "store": "吉安和平"}, {"name": "彭康治", "phone": "0917087953", "store": "重劃和平"}, {"name": "陳姸妤", "phone": "0925791019", "store": "吉安和平"}, {"name": "彭浩洺", "phone": "0965235469", "store": "吉安和平"}, {"name": "王靜雪", "phone": "0932521477", "store": "吉安和平"}, {"name": "楊居龍", "phone": "0955016016", "store": "吉安和平"}, {"name": "彭穎蓁", "phone": "0966437341", "store": "吉安和平"}, {"name": "周麗娟", "phone": "0919010649", "store": "重劃和平"}, {"name": "張秀娟", "phone": "0953513991", "store": "重劃和平"}, {"name": "羅建櫻", "phone": "0988326056", "store": "重劃和平"}, {"name": "沈慕凡", "phone": "0908695173", "store": "重劃和平"}, {"name": "韓叢任", "phone": "0975739582", "store": "重劃和平"}, {"name": "林宣瑤", "phone": "0978520706", "store": "重劃和平"}, {"name": "陳芊卉", "phone": "0979433920", "store": "重劃和平"}, {"name": "許琳", "phone": "0955072962", "store": "重劃和平"}, {"name": "楊士寬", "phone": "0955755695", "store": "重劃和平"}, {"name": "李麗華", "phone": "0919245520", "store": "重劃和平"}, {"name": "洪傑紳", "phone": "0905635812", "store": "重劃和平"}, {"name": "黃玥靜", "phone": "0909038666", "store": "重劃和平"}];
if(p==='/api/borrower-lookup'){const phone=String(u.query.phone||'').replace(/\D/g,'');const seed=SEED_PEOPLE.find(x=>x.phone===phone);if(seed)return send(res,200,seed);const r=[...db.records].reverse().find(x=>String(x.phone||'').replace(/\D/g,'')===phone);
return send(res,200,r?{name:r.name,store:r.store}:{});}

// staff/admin
if(p==='/api/state'&&req.method==='GET'){if(!requireRole(req,res,['admin','staff']))return;
const props=db.properties.filter(prop=>auth(req).role==='admin'||!['已成交','委託結束','屋主不賣'].includes(prop.status)).map(prop=>({...prop,ownerName:auth(req).role==='admin'?(prop.ownerName||''):'' ,ownerPhone:auth(req).role==='admin'?(prop.ownerPhone||''):'' ,commissionStart:auth(req).role==='admin'?(prop.commissionStart||''):'' ,commissionEnd:auth(req).role==='admin'?(prop.commissionEnd||''):'' ,keyRecord:keyState(prop.code,'key'),docRecord:keyState(prop.code,'doc'),borrowCount:db.records.filter(r=>r.code===prop.code&&r.itemType==='key').length,borrowCount30:db.records.filter(r=>r.code===prop.code&&r.itemType==='key'&&Date.now()-new Date(r.borrowedAt)<30*86400e3).length,weekCount:db.records.filter(r=>r.code===prop.code&&r.itemType==='key'&&Date.now()-new Date(r.borrowedAt)<7*86400e3).length,lastBorrowedAt:(db.records.filter(r=>r.code===prop.code&&r.itemType==='key').slice(-1)[0]||{}).borrowedAt||null}));
return send(res,200,{properties:props,records:[...db.records].reverse(),
settings:{secretaryId:db.settings.secretaryId,overdueHours:db.settings.overdueHours,lineConnected:!!db.settings.lineToken,lineCount:db.settings.lineMonth===new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'}).slice(0,7)?(db.settings.lineCount||0):0,lineLastError:db.settings.lineLastError||'',lineLastPushAt:db.settings.lineLastPushAt||''},contacts:(db.lineContacts||[]).map(c=>({id:c.id,name:c.name||'',type:c.type,role:c.role||'非公司人員',store:c.store||'',card:c.card||''})),reviews:(db.reviews||[]).filter(r=>r.status==='待審核'),duty:db.duty||{},guestNeeds:(db.guestNeeds||[]).slice(0,100),subscribers:(db.subscribers||[]).length,guestChats:(db.guestChats||[]).slice(0,100),audit:(auth(req).role==='admin'?(db.audit||[]).slice(0,100):[]),trash:(auth(req).role==='admin'?(db.trash||[]).map(t=>({code:t.prop.code,address:t.prop.address,deletedAt:t.deletedAt})):[]),duplicates:(auth(req).role==='admin'?(()=>{const m={};db.properties.forEach(x=>{const k=(x.address||'').replace(/\s/g,'').replace(/台/g,'臺');if(k)(m[k]=m[k]||[]).push(x.code)});return Object.entries(m).filter(([k,v])=>v.length>1).map(([address,codes])=>({address,codes}))})():[])});}
if(p==='/api/return-confirm'&&req.method==='POST'){if(!requireRole(req,res,['admin','staff']))return;const b=await body(req);
const r=db.records.find(x=>x.id===b.recordId);if(!r)return send(res,404,{error:'找不到紀錄'});
r.status='已歸還';r.returnedAt=new Date().toISOString();r.confirmedBy=(auth(req)||{}).name||b.confirmedBy||'';audit(req,'確認歸還',r.code+' '+(r.itemType==='doc'?'產調':'鑰匙'));save();
const prop=db.properties.find(x=>x.code===r.code);if(prop)notify('return_ok',prop,r);
return send(res,200,{ok:true});}
if(p==='/api/return-reject'&&req.method==='POST'){if(!requireRole(req,res,['admin','staff']))return;const b=await body(req);
const r=db.records.find(x=>x.id===b.recordId);if(!r)return send(res,404,{error:'找不到紀錄'});
r.status='借出中';audit(req,'退回借出中',r.code);save();return send(res,200,{ok:true});}
if(p==='/api/reviews'&&req.method==='GET'){if(!requireRole(req,res,['admin','staff']))return;
return send(res,200,{reviews:db.reviews||[]});}
if(p==='/api/review-action'&&req.method==='POST'){if(!requireRole(req,res,['admin','staff']))return;const b=await body(req);
const rv=(db.reviews||[]).find(x=>x.id===b.id);if(!rv)return send(res,404,{error:'找不到審核單'});
if(rv.status!=='待審核')return send(res,400,{error:'此審核單已處理'});
const prop=db.properties.find(x=>x.code===rv.code);
if(b.action==='approve'){
if(prop&&rv.proposed){if(b.correctedStatus)rv.proposed.status=b.correctedStatus;
if(b.correctedPrice)rv.proposed.price=/萬$/.test(String(b.correctedPrice).trim())?b.correctedPrice:String(b.correctedPrice).trim()+'萬';
if(b.correctedEnd)rv.proposed.commissionEnd=b.correctedEnd;
if(rv.proposed.status)prop.status=rv.proposed.status;markSold(prop);
if(rv.proposed.commissionEnd&&rv.proposed.commissionEnd!==prop.commissionEnd){prop.commissionEnd=rv.proposed.commissionEnd;prop.expiryNotified=false;prop.expiredAskNotified=false;prop.expiryNotifiedDays=(prop.expiryNotifiedDays||[]).filter(x=>!x.endsWith(':'+prop.commissionEnd));if(prop.status==='已過期'&&new Date(prop.commissionEnd+'T23:59:59+08:00')>=Date.now())prop.status='已延期'}
if(rv.proposed.note)prop.note=rv.proposed.note;
if(rv.proposed.price){if(prop.price&&parseFloat(rv.proposed.price)<parseFloat(prop.price)){prop.priceDrop={from:prop.price,to:rv.proposed.price,at:new Date().toISOString()};setTimeout(()=>trackPush(prop,'drop'),500)}prop.price=rv.proposed.price;}
if(rv.proposed.agent){prop.agent=rv.proposed.agent;prop.agentLineId=rv.proposed.agentLineId||''}
prop.agentReport={text:rv.text,at:new Date().toISOString(),by:rv.agent};}
rv.status='已核准';rv.reviewedBy=(auth(req)||{}).name||b.by||'';audit(req,'審核核准',rv.code+' '+rv.type);rv.reviewedAt=new Date().toISOString();save();
if(false&&prop&&prop.agentLineId)linePushAgentOnly(`審核通過\n物件：${prop.code} ${prop.address}\n你的回報「${rv.text}」已核准，系統已更新狀態。`,prop.agentLineId);
return send(res,200,{ok:true});}
if(b.action==='reject'){rv.status='已退回';rv.reviewedBy=(auth(req)||{}).name||b.by||'';audit(req,'審核退回',rv.code+' '+rv.type);rv.reviewedAt=new Date().toISOString();save();
if(prop&&prop.agentLineId)linePushAgentOnly(`審核退回\n物件：${prop.code} ${prop.address}\n你的回報「${rv.text}」未通過，請確認後重新回報或洽秘書。`,prop.agentLineId);
return send(res,200,{ok:true});}
return send(res,400,{error:'未知動作'});}
if(p==='/api/property'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
if(!b.code||!b.address)return send(res,400,{error:'請填物件編號與地址'});
const i=db.properties.findIndex(x=>x.code===b.code);
const old=i>=0?db.properties[i]:null;
const prop={code:b.code,address:b.address,type:b.type||(old?old.type||'':''),layout:b.layout!==undefined?b.layout:(old?old.layout||'':''),feature:b.feature!==undefined?b.feature:(old?old.feature||'':''),warning:b.warning!==undefined?b.warning:(old?old.warning||'':''),buildPing:b.buildPing!==undefined?b.buildPing:(old?old.buildPing||'':''),landPing:b.landPing!==undefined?b.landPing:(old?old.landPing||'':''),landCounty:b.landCounty!==undefined?b.landCounty:(old?old.landCounty||'':''),landTown:b.landTown!==undefined?b.landTown:(old?old.landTown||'':''),landSection:b.landSection!==undefined?b.landSection:(old?old.landSection||'':''),landNo:b.landNo!==undefined?b.landNo:(old?old.landNo||'':''),store:b.store||(old?old.store||'吉安和平':'吉安和平'),agent:b.agent||'',agentLineId:b.agentLineId||'',commissionStart:b.commissionStart!==undefined?b.commissionStart:(old?old.commissionStart||'':''),commissionEnd:b.commissionEnd||'',status:b.status||'委託中',note:b.note!==undefined?b.note:(old?old.note||'':''),ownerName:b.ownerName!==undefined?b.ownerName:(old?old.ownerName||'':''),ownerPhone:b.ownerPhone!==undefined?b.ownerPhone:(old?old.ownerPhone||'':''),
price:b.price!==undefined?(b.price&&!/萬$|元$/.test(String(b.price).trim())?String(b.price).trim()+'萬':b.price):(old?old.price||'':''),
keyState:b.keyState||(old?old.keyState||'在店內':'在店內'),
docState:b.docState||(old?old.docState||'已列印':'已列印'),qrPrinted:b.qrPrinted!==undefined?!!b.qrPrinted:(old?!!old.qrPrinted:false),keyCount:b.keyCount!==undefined?Number(b.keyCount)||1:(old?old.keyCount||1:1),keyLost:old?!!old.keyLost:false,reservations:old?old.reservations||[]:[],docDate:b.docDate!==undefined?b.docDate:(old?old.docDate||'':''),keyReturned:old?!!old.keyReturned:false};
if(!prop.agentLineId&&prop.agent){const c=(db.lineContacts||[]).find(x=>x.name&&normName(x.name)===normName(prop.agent));if(c)prop.agentLineId=c.id}
if(i>=0)db.properties[i]={...db.properties[i],...prop};else db.properties.push(prop);
const _saved=db.properties.find(x=>x.code===prop.code);markSold(_saved);
audit(req,i>=0?'編輯物件':'新增物件',prop.code+' '+prop.address);
if(old&&old.price&&prop.price&&parseFloat(prop.price)<parseFloat(old.price)){prop.priceDrop={from:old.price,to:prop.price,at:new Date().toISOString()};setTimeout(()=>trackPush(prop,'drop'),500)}if(old&&old.price!==prop.price)audit(req,'改價格',prop.code+' '+prop.address+'：'+(old.price||'未填')+' → '+(prop.price||'未填'));
if(old&&old.status!==prop.status)audit(req,'改狀態',prop.code+' '+prop.address+'：'+old.status+' → '+prop.status);
if(old&&old.agent!==prop.agent)audit(req,'改承辦人',prop.code+' '+prop.address+'：'+(old.agent||'')+' → '+(prop.agent||''));
save();
if(!old)setTimeout(()=>trackPush(_saved,'new'),500);
if(!old&&db.settings.geminiKey){(async()=>{try{
const prompt='你是房仲助理。檢查這筆新開發物件資料有沒有需要特別注意的事項：兇殺、非自然死亡、凶宅、漏水、違建、產權糾紛、查封、抵押異常、坪數異常（建坪地坪為0或不合理）。請用 Google 搜尋查這個地址的公開資訊：凶宅、兇殺、非自然死亡、法拍、漏水糾紛、實價行情異常。只能根據搜尋結果和以下資料判斷，不要編造，查不到就說無。資料：'+JSON.stringify({code:prop.code,address:prop.address,type:prop.type,price:prop.price,buildPing:prop.buildPing,landPing:prop.landPing,layout:prop.layout,feature:prop.feature,warning:prop.warning,note:prop.note})+'。有注意事項就簡短列出，沒有就只回「無」。';
for(const model of ['gemini-3.5-flash-lite','gemini-3.5-flash']){
const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':db.settings.geminiKey},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],tools:[{google_search:{}}]})});
const d=await r.json();const out=d.candidates&&d.candidates[0]&&d.candidates[0].content.parts.map(x=>x.text||'').join('').trim();
if(out){if(out!=='無'&&!out.startsWith('無')){const saved=db.properties.find(x=>x.code===prop.code);if(saved){saved.warning=(saved.warning?saved.warning+'；':'')+out.slice(0,200);save();
const c=(db.lineContacts||[]).find(x=>normName(x.name)===normName(prop.agent));if(c)await pushOne('⚠️ 新物件特別注意\n'+prop.code+' '+prop.address+'\n'+out.slice(0,300),c.id);}}break}}
}catch(e){}})()}
const dup=db.properties.find(x=>x.code!==prop.code&&x.address.trim()===prop.address.trim()&&!['已成交','委託結束','屋主不賣'].includes(x.status));
if(dup)linePush(`⚠️ 地址重複提醒\n地址：${prop.address}\n新物件：${prop.code}（承辦 ${prop.agent||''}）\n舊物件：${dup.code}（承辦 ${dup.agent||''}）\n同地址但委託編號不同，請秘書確認是否需要更新編號或承辦人。`,null);
if(['已成交','委託結束'].includes(prop.status)&&(!old||old.status!==prop.status)&&!prop.keyReturned){
const text=`🏠 物件${prop.status}，請交還鑰匙\n物件：${prop.code} ${prop.address}\n承辦人：${prop.agent||''}\n請把鑰匙還給屋主，交還後在系統標記「鑰匙已交還」。`;
if(prop.agentLineId)linePushAgentOnly(text,prop.agentLineId);linePush(text,null);}
return send(res,200,{ok:true});}
if(p==='/api/key-lost'&&req.method==='POST'){const sess=requireRole(req,res,['admin','staff']);if(!sess)return;const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);if(!prop)return send(res,404,{error:'找不到物件'});
prop.keyLost=!!b.lost;audit(req,b.lost?'鑰匙遺失登記':'鑰匙已補打',prop.code+' '+prop.address);save();
if(b.lost){const text=`🔑 鑰匙遺失\n物件：${prop.code} ${prop.address}\n承辦人：${prop.agent||''}\n登記人：${sess.name}\n請補打鑰匙，補好後在系統取消遺失。`;
if(prop.agentLineId)linePushAgentOnly(text,prop.agentLineId);linePush(text,null);}
return send(res,200,{ok:true});}
if(p==='/api/reserve'&&req.method==='POST'){const sess=requireRole(req,res,['admin','staff']);if(!sess)return;const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);if(!prop)return send(res,404,{error:'找不到物件'});
prop.reservations=prop.reservations||[];
if(b.cancel)prop.reservations=prop.reservations.filter(r=>r.id!==b.id);
else prop.reservations.push({id:'rs'+Date.now(),by:sess.name,when:b.when||'',note:b.note||''});
audit(req,b.cancel?'取消預約帶看':'預約帶看',prop.code+' '+(b.when||''));save();return send(res,200,{ok:true});}
if(p==='/api/key-returned'&&req.method==='POST'){const sess=requireRole(req,res,['admin','staff']);if(!sess)return;const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);if(!prop)return send(res,404,{error:'找不到物件'});
prop.keyReturned=!!b.returned;audit(req,b.returned?'鑰匙已交還屋主':'取消鑰匙交還',prop.code+' '+prop.address);save();return send(res,200,{ok:true});}
if(p==='/api/qr-printed'&&req.method==='POST'){if(!requireRole(req,res,['admin','staff']))return;const b=await body(req);
for(const code of (b.codes||[])){const pr=db.properties.find(x=>x.code===code);if(pr)pr.qrPrinted=!!b.printed}
save();return send(res,200,{ok:true});}
if(p==='/api/property-delete'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
const _del=db.properties.find(x=>x.code===b.code);audit(req,'刪除物件',b.code+' '+(_del?_del.address:''));db.trash=db.trash||[];if(_del)db.trash.push({prop:_del,records:db.records.filter(r=>r.code===b.code),deletedAt:Date.now()});db.trash=db.trash.filter(t=>Date.now()-t.deletedAt<30*86400e3);db.properties=db.properties.filter(x=>x.code!==b.code);db.records=db.records.filter(r=>r.code!==b.code);db.reviews=(db.reviews||[]).filter(r=>r.code!==b.code);save();return send(res,200,{ok:true});}
if(p==='/api/batch-expired'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);let n=0;db.properties.forEach(x=>{const exp=x.commissionEnd&&new Date(x.commissionEnd+'T23:59:59+08:00')<Date.now()&&['委託中','已延期','已過期'].includes(x.status);if(exp&&(!b.agent||x.agent===b.agent)){if(b.action==='close')x.status='委託結束';if(b.action==='transfer'&&b.to){x.agent=b.to;const c=(db.lineContacts||[]).find(y=>normName(y.name)===normName(b.to));x.agentLineId=c?c.id:''}n++}});audit(req,'批次處理過期物件',n+' 件 '+(b.action||''));save();return send(res,200,{ok:true,n});}
if(p==='/api/mark-valid'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);const set=new Set(b.codes||[]);let v=0,c=0;
db.properties.forEach(x=>{if(set.has(x.code)){if(['委託結束','屋主不賣','已成交'].includes(x.status))x.status='委託中';v++}else if(['委託中','已延期'].includes(x.status)){x.status='委託結束';c++}});
audit(req,'有效清單整理','有效 '+v+' 解約 '+c);save();return send(res,200,{ok:true,valid:v,closed:c,total:db.properties.length});}
if(p==='/api/delete-agent'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);const list=db.properties.filter(x=>x.agent===b.from);db.trash=db.trash||[];list.forEach(x=>db.trash.push({prop:x,records:db.records.filter(r=>r.code===x.code),at:Date.now()}));db.properties=db.properties.filter(x=>x.agent!==b.from);audit(req,'移除離職業務資料',(b.from||'')+' '+list.length+' 件');save();return send(res,200,{ok:true,n:list.length});}
if(p==='/api/transfer-agent'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);let n=0;db.properties.forEach(x=>{if(x.agent===b.from){x.agent=b.to||'秘書代管';const c=(db.lineContacts||[]).find(y=>normName(y.name)===normName(x.agent));x.agentLineId=c?c.id:'';n++}});audit(req,'批次轉承辦',(b.from||'')+'→'+(b.to||'秘書代管')+' '+n+' 件');save();return send(res,200,{ok:true,n});}
if(p==='/api/trash-restore'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);db.trash=db.trash||[];const i=db.trash.findIndex(t=>t.prop.code===b.code);if(i<0)return send(res,404,{error:'回收桶找不到'});const t=db.trash.splice(i,1)[0];if(!db.properties.some(x=>x.code===t.prop.code))db.properties.push(t.prop);db.records.push(...(t.records||[]));audit(req,'還原物件',b.code);save();return send(res,200,{ok:true});}
if(p==='/api/merge-duplicate'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);const keep=db.properties.find(x=>x.code===b.keep),drop=db.properties.find(x=>x.code===b.drop);if(!keep||!drop)return send(res,404,{error:'找不到物件'});for(const k in drop)if(!keep[k])keep[k]=drop[k];db.records.forEach(r=>{if(r.code===b.drop)r.code=b.keep});db.properties=db.properties.filter(x=>x.code!==b.drop);audit(req,'合併重複物件',b.drop+'→'+b.keep);save();return send(res,200,{ok:true});}
if(p==='/api/backup-download'&&req.method==='GET'){if(!requireRole(req,res,['admin']))return;const copy=JSON.parse(JSON.stringify(db));if(copy.settings){delete copy.settings.lineToken;delete copy.settings.lineSecret;delete copy.settings.geminiKey;delete copy.settings.docSecret;delete copy.settings.adminPinHash;delete copy.settings.staffPinHash}copy.sessions={};res.writeHead(200,{'Content-Type':'application/json','Content-Disposition':'attachment; filename=hongtian-backup.json','Cache-Control':'no-store'});return res.end(JSON.stringify(copy,null,2))}
if(p==='/api/import'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
const rows=b.rows||[];let added=0,updated=0,merged=0;const missing=[];
const norm=a=>String(a||'').replace(/\s/g,'').replace(/台/g,'臺');
for(const r of rows){if(!r.address)continue;
let i=r.code?db.properties.findIndex(x=>x.code===String(r.code)):-1;
if(i<0){const j=db.properties.findIndex(x=>norm(x.address)===norm(r.address));if(j>=0){i=j;merged++}}
const old=i>=0?db.properties[i]:null;
const code=old?old.code:String(r.code||('IMP'+Date.now()+added));
const prop={code,address:r.address,agent:r.agent||(old?old.agent||'':''),agentLineId:r.agentLineId||(old?old.agentLineId||'':''),commissionStart:r.commissionStart||(old?old.commissionStart||'':''),commissionEnd:r.commissionEnd||(old?old.commissionEnd||'':''),ownerName:r.ownerName||(old?old.ownerName||'':''),ownerPhone:r.ownerPhone||(old?old.ownerPhone||'':''),status:r.status||(old?old.status||'委託中':'委託中'),note:r.note!==undefined&&r.note!==''?r.note:(old?old.note||'':''),
price:r.price!==undefined&&r.price!==''?(/萬$|元$/.test(String(r.price).trim())?String(r.price).trim():String(r.price).trim()+'萬'):(old?old.price||'':''),
keyState:r.keyState||(old?old.keyState||'在店內':'在店內'),
docState:r.docState||(old?old.docState||'已列印':'已列印'),type:r.type||(old?old.type||'':''),store:r.store||(old?old.store||'吉安和平':'吉安和平'),layout:r.layout||(old?old.layout||'':''),feature:r.feature||(old?old.feature||'':''),warning:r.warning||(old?old.warning||'':''),age:r.age||(old?old.age||'':''),buildPing:r.buildPing||(old?old.buildPing||'':''),landPing:r.landPing||(old?old.landPing||'':''),landCounty:r.landCounty||(old?old.landCounty||'':''),landTown:r.landTown||(old?old.landTown||'':''),landSection:r.landSection||(old?old.landSection||'':''),landNo:r.landNo||(old?old.landNo||'':'')};
if(!prop.agentLineId&&prop.agent){const c=(db.lineContacts||[]).find(x=>x.name&&normName(x.name)===normName(prop.agent));if(c)prop.agentLineId=c.id}
if(i>=0){db.properties[i]={...db.properties[i],...prop};updated++}else{db.properties.push(prop);added++}
const miss=[];if(!prop.commissionStart||!prop.commissionEnd)miss.push('委託期間');if(!prop.ownerName)miss.push('屋主姓名');if(!prop.ownerPhone)miss.push('屋主電話');
if(miss.length)missing.push(prop.code+' '+prop.address+' 缺'+miss.join('、'))}
save();return send(res,200,{ok:true,imported:added+updated,added,updated,merged,missing:missing.slice(0,20),missingCount:missing.length});}
if(p==='/api/change-pin'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);if(hash(b.currentPin||'')!==db.settings.adminPinHash)return send(res,401,{error:'目前管理員 PIN 不正確'});if(b.newAdminPin){if(String(b.newAdminPin).length<6)return send(res,400,{error:'管理員 PIN 至少 6 碼'});db.settings.adminPinHash=hash(b.newAdminPin)}if(b.newStaffPin){if(String(b.newStaffPin).length<6)return send(res,400,{error:'店內人員 PIN 至少 6 碼'});db.settings.staffPinHash=hash(b.newStaffPin)}db.sessions={};audit(req,'重設 PIN','');save();return send(res,200,{ok:true});}
if(p==='/api/allow-ip'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const ip=clientIp(req);db.settings.allowedIps=db.settings.allowedIps||[];if(!db.settings.allowedIps.includes(ip))db.settings.allowedIps.push(ip);save();return send(res,200,{ok:true,ip,allowedIps:db.settings.allowedIps});}
if(p==='/api/settings'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
if(b.lineToken!==undefined&&b.lineToken!=='')db.settings.lineToken=b.lineToken;
if(b.lineSecret!==undefined&&b.lineSecret!=='')db.settings.lineSecret=b.lineSecret;
if(b.secretaryId!==undefined)db.settings.secretaryId=b.secretaryId;
if(b.overdueHours)db.settings.overdueHours=Number(b.overdueHours);
if(b.geminiKey!==undefined&&b.geminiKey!=='')db.settings.geminiKey=b.geminiKey;
save();return send(res,200,{ok:true});}
if(p==='/api/line-auto-match'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;
let matched=0;(db.lineContacts||[]).forEach(c=>{if(autoMatchContact(c))matched++});save();
return send(res,200,{ok:true,matched,total:(db.lineContacts||[]).length})}
if(p==='/api/line-contacts'&&req.method==='GET'){if(!requireRole(req,res,['admin']))return;
return send(res,200,{contacts:db.lineContacts||[],webhookUrl:'/line/webhook',secretSet:!!db.settings.lineSecret});}
if(p==='/api/line-unbind-secretary'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;
db.settings.secretaryId='';save();return send(res,200,{ok:true});}
if(p==='/api/line-contact-delete'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
db.lineContacts=(db.lineContacts||[]).filter(c=>c.id!==b.id);
if(db.settings.secretaryId===b.id)db.settings.secretaryId='';
save();return send(res,200,{ok:true});}
if(p==='/api/line-clear'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;
db.settings.lineToken='';db.settings.lineSecret='';db.settings.secretaryId='';db.lineContacts=[];
for(const prop of db.properties)prop.agentLineId='';
save();return send(res,200,{ok:true});}
if(p==='/api/line-contact-role'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
const c=(db.lineContacts||[]).find(x=>x.id===b.id);if(!c)return send(res,404,{error:'找不到此 ID'});
if(b.role){c.role=['秘書','主管','業務','非公司人員'].includes(b.role)?b.role:'非公司人員';
if(c.role==='秘書')db.settings.secretaryId=c.id;
else if(db.settings.secretaryId===c.id)db.settings.secretaryId='';}
if(b.store!==undefined)c.store=['吉安和平','重劃和平'].includes(b.store)?b.store:'';
save();return send(res,200,{ok:true});}
if(p==='/api/line-contact-name'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
const c=(db.lineContacts||[]).find(x=>x.id===b.id);if(!c)return send(res,404,{error:'找不到此 ID'});
c.name=String(b.name||'').slice(0,30);save();return send(res,200,{ok:true});}
if(p==='/api/line-test'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;
if(!db.settings.lineToken)return send(res,400,{error:'尚未填入 LINE Channel access token'});
const testTo=db.settings.secretaryId||((db.lineContacts||[]).find(c=>c.role==='主管')||{}).id||((db.lineContacts||[]).find(c=>c.role==='業務')||{}).id;
if(!testTo)return send(res,400,{error:'尚未綁定主管或業務，無法測試推播'});
const ok=await pushOne('LINE 通知測試成功',testTo);
return send(res,ok?200:502,ok?{ok:true}:{error:db.settings.lineLastError||'推播失敗'});}
if(p==='/api/property-doc'&&req.method==='POST'){if(!requireRole(req,res,['admin','staff']))return;const b=await body(req);const prop=db.properties.find(x=>x.code===b.code);if(!prop||!b.image||!b.kind)return send(res,400,{error:'缺物件或檔案'});if(!['謄本','地籍圖','建物成果圖','國有承租租約'].includes(b.kind))return send(res,400,{error:'檔案種類不正確'});const m=String(b.image).match(/^data:image\/(jpeg|png);base64,(.+)$/);if(!m)return send(res,400,{error:'請上傳 JPG 或 PNG 圖檔，LINE 才能直接傳圖給業務'});const ext=m[1]==='jpeg'?'jpg':'png';const dir=path.join(path.dirname(DB),'docs');fs.mkdirSync(dir,{recursive:true});const fn=crypto.randomBytes(16).toString('hex')+'.'+ext;fs.writeFileSync(path.join(dir,fn),Buffer.from(m[2],'base64'));prop.docs=prop.docs||{};const _u='https://hongtian-key-system.fly.dev/docs/'+fn;prop.docs[b.kind]=Array.isArray(prop.docs[b.kind])?[...prop.docs[b.kind],_u]:prop.docs[b.kind]?[prop.docs[b.kind],_u]:[_u];
let converted='';
if(b.kind==='謄本'&&db.settings.geminiKey){
try{const prompt='這是台灣土地或建物謄本圖片。請找出面積（平方公尺），換算成坪（平方公尺乘以0.3025等於坪，四捨五入到小數2位）。只回覆 JSON：{"type":"土地或建物","sqm":數字,"ping":數字}，找不到面積回 {"type":"","sqm":0,"ping":0}';
for(const model of ['gemini-3.5-flash-lite','gemini-3.5-flash']){
const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':db.settings.geminiKey},body:JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:'image/'+m[1],data:m[2]}}]}]})});
const d=await r.json();const out=d.candidates&&d.candidates[0]&&d.candidates[0].content.parts.map(x=>x.text||'').join('');
if(out){const j=JSON.parse(out.replace(/```json|```/g,''));if(j.ping>0){if(j.type==='土地')prop.landPing=String(j.ping);else prop.buildPing=String(j.ping);converted=(j.type||'')+' '+j.sqm+'㎡ = '+j.ping+'坪，已自動填入'}break}}}
catch(e){}}
save();return send(res,200,{ok:true,converted})}
if(req.method==='GET'&&p.startsWith('/docpdf/')){const _v=docVerify(decodeURIComponent(p.split('/')[2]||''));if(!_v)return send(res,403,{error:'連結已失效，請重新查詢'});const code=_v.code;const kind=_v.kind;const prop=db.properties.find(x=>x.code===code);let urls=prop&&prop.docs?prop.docs[kind]:null;if(!urls)return send(res,404,{error:'not found'});if(!Array.isArray(urls))urls=[urls];
let objs=[],pages=[];let n=3;
for(const u of urls){const fn=path.basename(u);const fp=path.join(path.dirname(DB),'docs',fn);if(!fs.existsSync(fp))continue;const img=fs.readFileSync(fp);
const isPng=fn.endsWith('.png');let w=1240,h=1754;
if(!isPng){let i=2;while(i<img.length-9){if(img[i]!==0xFF){i++;continue}const m=img[i+1];if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC){h=img.readUInt16BE(i+5);w=img.readUInt16BE(i+7);break}i+=2+img.readUInt16BE(i+2)}}
const imgId=n++,pageId=n++,contId=n++;
objs[imgId]=Buffer.concat([Buffer.from(imgId+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /'+(isPng?'FlateDecode':'DCTDecode')+' /Length '+img.length+' >>\nstream\n'),img,Buffer.from('\nendstream\nendobj\n')]);
const content='q 595 0 0 842 0 0 cm /Im'+imgId+' Do Q';
objs[contId]=Buffer.from(contId+' 0 obj\n<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream\nendobj\n');
objs[pageId]=Buffer.from(pageId+' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents '+contId+' 0 R /Resources << /XObject << /Im'+imgId+' '+imgId+' 0 R >> >> >>\nendobj\n');
pages.push(pageId)}
if(!pages.length)return send(res,404,{error:'not found'});
objs[1]=Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
objs[2]=Buffer.from('2 0 obj\n<< /Type /Pages /Kids ['+pages.map(x=>x+' 0 R').join(' ')+'] /Count '+pages.length+' >>\nendobj\n');
let pdf=Buffer.from('%PDF-1.4\n');const off=[];
for(let i=1;i<n;i++){off[i]=pdf.length;pdf=Buffer.concat([pdf,objs[i]])}
const xref=pdf.length;let tail='xref\n0 '+n+'\n0000000000 65535 f \n';
for(let i=1;i<n;i++)tail+=String(off[i]).padStart(10,'0')+' 00000 n \n';
tail+='trailer\n<< /Size '+n+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
pdf=Buffer.concat([pdf,Buffer.from(tail)]);
res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="'+code+'-'+kind+'.pdf"'});return res.end(pdf)}
if(req.method==='GET'&&p.startsWith('/docs/')){const fn=path.basename(p);if(!/^[a-f0-9]{32}\.(jpg|png)$/.test(fn))return send(res,404,{error:'not found'});const fp=path.join(path.dirname(DB),'docs',fn);
if(fs.existsSync(fp)){res.writeHead(200,{'Content-Type':fn.endsWith('.jpg')?'image/jpeg':'image/png','Cache-Control':'private, max-age=86400','X-Robots-Tag':'noindex, nofollow'});return res.end(fs.readFileSync(fp))}return send(res,404,{error:'not found'})}
if(p==='/api/property-photo'&&req.method==='POST'){if(!requireRole(req,res,['admin','staff']))return;const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);if(!prop)return send(res,404,{error:'找不到此物件'});
const m=String(b.image||'').match(/^data:image\/(png|jpeg);base64,(.+)$/);if(!m)return send(res,400,{error:'圖片格式錯誤'});
const dir=path.join(path.dirname(DB),'photos');fs.mkdirSync(dir,{recursive:true});
const fn=Date.now()+'.'+(m[1]==='jpeg'?'jpg':'png');fs.writeFileSync(path.join(dir,fn),Buffer.from(m[2],'base64'));
prop.photos=prop.photos||(prop.photo?[prop.photo]:[]);prop.photos.push('https://hongtian-key-system.fly.dev/photos/'+fn);prop.photo=prop.photos[0];save();return send(res,200,{ok:true,photo:prop.photo,count:prop.photos.length})}
if(req.method==='GET'&&p.startsWith('/photos/')){const fn=path.basename(p);const fp=path.join(path.dirname(DB),'photos',fn);
if(fs.existsSync(fp)){res.writeHead(200,{'Content-Type':fn.endsWith('.jpg')?'image/jpeg':'image/png'});return res.end(fs.readFileSync(fp))}return send(res,404,{error:'not found'})}
if(p==='/api/duty-paste'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);let n=0,miss=[];db.duty=db.duty||{};
for(const line of String(b.text||'').split(/\n/)){const m=line.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})|(\d{1,2})[\/月](\d{1,2})/);if(!m)continue;
const y=m[1]?+m[1]:new Date().getFullYear(),mo=+(m[2]||m[4]),da=+(m[3]||m[5]);const ds=y+'-'+String(mo).padStart(2,'0')+'-'+String(da).padStart(2,'0');
const store=line.includes('重劃')?'重劃和平':'吉安和平';
const cs=(db.lineContacts||[]).filter(x=>x.name&&line.replace(/温/g,'溫').includes(normName(x.name)));const c=cs[0]||{id:'name:'+line.split(/\s+/).slice(2).join('、')};

db.duty[store]=db.duty[store]||{};db.duty[store][ds]=cs.map(x=>x.id);n++}
audit(req,'貼上值班表',n+' 天');save();return send(res,200,{ok:true,n,miss:miss.slice(0,10)});}
if(p==='/api/duty-auto-month'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);const roster={'吉安和平':['盧姿妙','古家銘','葉蕙菱','戴淑萍','王靜雪','黎杭菊','黃進財','周靖富','洪慈君','邱慧玲','林煥鈞','羅傑','彭曉君','溫珞廷','錢宜邦','陳詩羽','林瑋倢','馮郁涵','陳姸妤','張美姝','賴柏元','陳姸邑','楊居龍','彭穎蓁','鍾元迪','余立夫','林億盈','高銘謙'],'重劃和平':['彭康政','羅建櫻','周麗娟','李麗華','李建明','楊耀華','許琳','吳福隆','林宣瑤','郭逢英','游貴宏','張秀娟','彭康治','黃玥靜','鍾嘉祐','陳芊卉','韓叢任','彭勝銀','賴偉鴻','楊士寬','游立銘','林佳樺','游繪民']};
db.duty=db.duty||{};let n=0;const now=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Taipei'}));const y=now.getFullYear(),mo=now.getMonth();const days=new Date(y,mo+1,0).getDate();
for(const store of ['吉安和平','重劃和平']){const list=roster[store];db.duty[store]=db.duty[store]||{};for(let d=1;d<=days;d++){const ds=y+'-'+String(mo+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');const a=list[(d*2-2)%list.length],bb=list[(d*2-1)%list.length];const idOf=n=>{const c=(db.lineContacts||[]).find(x=>normName(x.name)===normName(n));return c?c.id:'name:'+n};db.duty[store][ds]=[idOf(a),idOf(bb)];n++}}
audit(req,'一鍵自動排班',n+' 天');save();return send(res,200,{ok:true,n});}
if(p==='/api/duty-auto'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
const ids=(b.ids||[]).filter(Boolean);if(!ids.length)return send(res,400,{error:'請先勾選值班業務'});
db.duty=db.duty||{};db.duty[b.store]=db.duty[b.store]||{};for(let i=0;i<30;i++){const d=new Date(Date.now()+i*86400e3).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});db.duty[b.store][d]=ids[i%ids.length]}save();return send(res,200,{ok:true})}
if(p==='/api/duty'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
db.duty=db.duty||{};db.duty[b.store]=db.duty[b.store]||{};if(b.contactId)db.duty[b.store][b.date]=b.contactId;else delete db.duty[b.store][b.date];save();return send(res,200,{ok:true})}
if(p==='/api/guest-need-done'&&req.method==='POST'){if(!requireRole(req,res,['admin','staff']))return;const b=await body(req);
const n=(db.guestNeeds||[]).find(x=>x.id===b.id);if(n)n.done=true;save();return send(res,200,{ok:true})}
if(p==='/api/contact-card'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
const c=(db.lineContacts||[]).find(x=>x.id===b.id);if(!c)return send(res,404,{error:'找不到此人'});
const m=String(b.image||'').match(/^data:image\/(png|jpeg);base64,(.+)$/);if(!m)return send(res,400,{error:'圖片格式錯誤'});
const dir=path.join(path.dirname(DB),'cards');fs.mkdirSync(dir,{recursive:true});
const fn=Date.now()+'.'+(m[1]==='jpeg'?'jpg':'png');fs.writeFileSync(path.join(dir,fn),Buffer.from(m[2],'base64'));
c.card='https://hongtian-key-system.fly.dev/cards/'+fn;save();return send(res,200,{ok:true,card:c.card})}
if(req.method==='GET'&&p.startsWith('/cards/')){const fn=path.basename(p);const fp=path.join(path.dirname(DB),'cards',fn);
if(fs.existsSync(fp)){res.writeHead(200,{'Content-Type':fn.endsWith('.jpg')?'image/jpeg':'image/png'});return res.end(fs.readFileSync(fp))}return send(res,404,{error:'not found'})}
if(p==='/api/weekly-image'&&req.method==='POST'){if(!requireRole(req,res,['admin','staff']))return;const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);if(!prop)return send(res,404,{error:'找不到此物件'});
const to=prop.agentLineId||((db.lineContacts||[]).find(c=>c.name&&normName(c.name)===normName(prop.agent))||{}).id;
if(!to)return send(res,400,{error:'承辦尚未綁 LINE，無法傳送'});
const m=String(b.image||'').match(/^data:image\/(png|jpeg);base64,(.+)$/);if(!m)return send(res,400,{error:'圖片格式錯誤'});
const dir=path.join(path.dirname(DB),'weekly');fs.mkdirSync(dir,{recursive:true});
const fn=Date.now()+'.'+(m[1]==='jpeg'?'jpg':'png');fs.writeFileSync(path.join(dir,fn),Buffer.from(m[2],'base64'));
const url='https://hongtian-key-system.fly.dev/weekly/'+fn;
const token=db.settings.lineToken;if(!token)return send(res,400,{error:'尚未填入 LINE token'});
try{const r=await fetch('https://api.line.me/v2/bot/message/push',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({to,messages:[{type:'image',originalContentUrl:url,previewImageUrl:url}]})});
if(r.ok){const mo=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'}).slice(0,7);if(db.settings.lineMonth!==mo){db.settings.lineMonth=mo;db.settings.lineCount=0}db.settings.lineCount=(db.settings.lineCount||0)+1;save();return send(res,200,{ok:true})}
return send(res,502,{error:'LINE 推播失敗'})}catch(e){return send(res,502,{error:e.message})}}
if(req.method==='GET'&&p.startsWith('/weekly/')){const fn=path.basename(p);const fp=path.join(path.dirname(DB),'weekly',fn);
if(fs.existsSync(fp)){res.writeHead(200,{'Content-Type':fn.endsWith('.jpg')?'image/jpeg':'image/png'});return res.end(fs.readFileSync(fp))}return send(res,404,{error:'not found'})}
if(p==='/api/export.csv'&&req.method==='GET'){if(!requireRole(req,res,['admin','staff']))return;
const head='物件編號,項目,借用人,電話,店名,狀態,借出時間,歸還時間,確認人\n';
const csv=head+db.records.map(r=>[r.code,r.itemType==='doc'?'產調':'鑰匙',r.name,r.phone,r.store,r.status,r.borrowedAt,r.returnedAt||'',r.confirmedBy||''].map(x=>`"${String(x).replace(/"/g,'""')}"`).join(',')).join('\n');
res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="records.csv"'});return res.end('\ufeff'+csv);}
send(res,404,{error:'not found'});
});
server.listen(PORT,()=>console.log('弘天團隊鑰匙管理 running on port '+PORT));
