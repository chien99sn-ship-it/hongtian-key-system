const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),url=require('url');
const PORT=process.env.PORT||3000;
const DB=process.env.DATA_FILE||path.join(__dirname,'data.json');
let db;
function load(){try{db=JSON.parse(fs.readFileSync(DB,'utf8'))}catch{db={properties:[],records:[],settings:{lineToken:'',lineSecret:'',secretaryId:'',adminPinHash:'',staffPinHash:'',overdueHours:10},lineContacts:[]}}}
function save(){fs.writeFileSync(DB,JSON.stringify(db,null,2))}
load();db.lineContacts=db.lineContacts||[];db.settings.lineSecret=db.settings.lineSecret||'';save();
const sessions=new Map();
const hash=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
function send(res,code,body,type='application/json; charset=utf-8'){res.writeHead(code,{'Content-Type':type});res.end(typeof body==='string'?body:JSON.stringify(body))}
function body(req){return new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch{r({raw:d})}})})}
function rawBody(req){return new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>r(d))})}
async function lineReply(replyToken,text){const token=db.settings.lineToken;if(!token||!replyToken)return;
try{await fetch('https://api.line.me/v2/bot/message/reply',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({replyToken,messages:[{type:'text',text}]})})}catch(e){console.error('LINE reply failed',e.message)}}
function auth(req){const t=(req.headers.authorization||'').replace('Bearer ','');return sessions.get(t)||null}
function requireRole(req,res,roles){const s=auth(req);if(!s||!roles.includes(s.role)){send(res,401,{error:'權限不足，請先登入'});return null}return s}
function propStatus(p){ // derive overdue commission
return p.status||'委託中';
}
function keyState(code,type='key'){
const recs=db.records.filter(r=>r.code===code&&r.itemType===type&&r.status!=='已歸還');
return recs[recs.length-1]||null;
}
async function linePush(text,agentId){
const token=db.settings.lineToken; if(!token)return;
const targets=[...new Set([db.settings.secretaryId,agentId].filter(Boolean))];
for(const to of targets){
try{await fetch('https://api.line.me/v2/bot/message/push',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({to,messages:[{type:'text',text}]})})}catch(e){console.error('LINE push failed',e.message)}
}
}
async function linePushAgentOnly(text,to){const token=db.settings.lineToken;if(!token||!to)return;
try{await fetch('https://api.line.me/v2/bot/message/push',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({to,messages:[{type:'text',text}]})})}catch(e){console.error('LINE push failed',e.message)}}
function notify(event,p,rec){
const map={borrow:'鑰匙借出',return_req:'申請歸還',return_ok:'確認歸還',overdue:'逾時未還',expiring:'委託即將到期'};
const item=rec?(rec.itemType==='doc'?'產調':'鑰匙'):'';
const text=`${map[event]||event}\n物件：${p.code} ${p.address}\n承辦人：${p.agent||''}`+(rec?`\n${item}借用人：${rec.name}（${rec.store}）${rec.phone}\n時間：${new Date().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})}`:'')+(event==='expiring'?`\n委託期限：${p.commissionEnd}`:'');
if(event!=='return_req')linePush(text,p.agentLineId);
}
// overdue + expiring check hourly
setInterval(()=>{
const now=Date.now(),hrs=db.settings.overdueHours||10;
for(const r of db.records){
if(r.status==='借出中'&&!r.overdueNotified&&now-new Date(r.borrowedAt)>hrs*3600e3){
r.overdueNotified=true;const p=db.properties.find(x=>x.code===r.code);if(p)notify('overdue',p,r);
}
}
const in7=now+7*86400e3;
for(const p of db.properties){
if(p.commissionEnd&&p.status==='委託中'){
const t=new Date(p.commissionEnd).getTime();
if(t>now&&t<in7&&!p.expiryNotified){p.expiryNotified=true;notify('expiring',p,null)}
if(t<=now&&!p.expiredAskNotified){p.expiredAskNotified=true;p.expiredAskAt=new Date().toISOString();
const k=keyState(p.code,'key'),d=keyState(p.code,'doc');
const st=`鑰匙：${k?k.status+'（'+k.name+' '+k.phone+'）':'在店內'}／產調：${d?d.status+'（'+d.name+' '+d.phone+'）':'在店內'}`;
const text=`委託已過期，請回報狀態\n物件：${p.code} ${p.address}\n承辦人：${p.agent||''}\n委託期限：${p.commissionEnd}\n目前借出狀況：${st}\n\n請直接回覆這則訊息，例如：\n「${p.code} 已延期到2027-12-31」\n「${p.code} 屋主不賣」\n「${p.code} 已成交」\n「${p.code} 鑰匙已借出」\n系統會自動更新物件狀態並通知秘書確認。`;
if(p.agentLineId)linePushAgentOnly(text,p.agentLineId);else linePush(text,null);
}
}
}
save();
},3600e3);

const server=http.createServer(async(req,res)=>{
const u=url.parse(req.url,true),p=u.pathname;
// static
if(req.method==='GET'&&(p==='/'||p.startsWith('/borrow/')||p==='/labels')){
return send(res,200,fs.readFileSync(path.join(__dirname,'public','index.html'),'utf8'),'text/html; charset=utf-8');
}
if(req.method==='GET'&&p==='/app.js')return send(res,200,fs.readFileSync(path.join(__dirname,'public','app.js'),'utf8'),'text/javascript; charset=utf-8');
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
const text=(ev.message&&ev.message.text||'').trim();
// 承辦回報過期物件狀態：訊息含物件編號 + 狀態關鍵字
const prop=db.properties.find(x=>text.includes(x.code));
if(prop&&id===prop.agentLineId&&/(延期|不賣|成交|借出|歸還|在店內|續約)/.test(text)){
let newStatus=null,note='';
const dm=text.match(/(20\d{2})[-\/](\d{1,2})[-\/](\d{1,2})/);
if(/延期|續約/.test(text)){newStatus='已延期';if(dm)prop.commissionEnd=`${dm[1]}-${dm[2].padStart(2,'0')}-${dm[3].padStart(2,'0')}`;prop.expiryNotified=false;prop.expiredAskNotified=false;note='委託延期'+(dm?'至 '+prop.commissionEnd:'')}
else if(/不賣/.test(text)){newStatus='屋主不賣';note='屋主不賣，已下架'}
else if(/成交/.test(text)){newStatus='已成交';note='已成交'}
else if(/借出/.test(text)){note='承辦回報鑰匙已借出'}
else if(/歸還|在店內/.test(text)){note='承辦回報鑰匙在店內'}
if(newStatus)prop.status=newStatus;
prop.agentReport={text,at:new Date().toISOString(),by:prop.agent};
save();
await lineReply(ev.replyToken,`已收到回報\n物件：${prop.code} ${prop.address}\n狀態更新：${note}${newStatus?'（'+newStatus+'）':''}\n已通知秘書確認。`);
linePush(`承辦回報過期物件狀態\n物件：${prop.code} ${prop.address}\n承辦人：${prop.agent}\n回報：${text}\n系統更新：${note}${newStatus?'（狀態改為'+newStatus+'）':''}`,null);
}
else if(/綁定|ID/i.test(text))await lineReply(ev.replyToken,'你的 LINE 推播 ID 是：\n'+id+'\n\n已記錄到弘天團隊鑰匙管理系統，請管理員到 LINE 設定頁選用。');}
db.lineContacts=db.lineContacts.slice(0,50);save();return send(res,200,{ok:true});}
if(p==='/api/setup-status')return send(res,200,{needsSetup:!db.settings.adminPinHash});
if(p==='/api/setup'&&req.method==='POST'){const b=await body(req);
if(db.settings.adminPinHash)return send(res,400,{error:'已設定過 PIN'});
if(!b.adminPin||!b.staffPin)return send(res,400,{error:'請填管理員與店內人員 PIN'});
db.settings.adminPinHash=hash(b.adminPin);db.settings.staffPinHash=hash(b.staffPin);save();return send(res,200,{ok:true});}
if(p==='/api/login'&&req.method==='POST'){const b=await body(req);
let role=null;
if(hash(b.pin||'')===db.settings.adminPinHash)role='admin';
else if(hash(b.pin||'')===db.settings.staffPinHash)role='staff';
if(!role)return send(res,401,{error:'PIN 錯誤'});
const token=crypto.randomBytes(24).toString('hex');sessions.set(token,{role});return send(res,200,{token,role});}

// public borrow page data
let m=p.match(/^\/api\/property\/([^/]+)$/);
if(m&&req.method==='GET'){
const prop=db.properties.find(x=>x.code===decodeURIComponent(m[1]));
if(!prop)return send(res,404,{error:'找不到此物件'});
const k=keyState(prop.code,'key'),d=keyState(prop.code,'doc');
return send(res,200,{code:prop.code,address:prop.address,agent:prop.agent,commissionEnd:prop.commissionEnd,status:propStatus(prop),
keyBorrowed:!!k,keyReturnPending:k&&k.status==='待確認歸還',docBorrowed:!!d,docReturnPending:d&&d.status==='待確認歸還'});
}
if(p==='/api/borrow'&&req.method==='POST'){const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);
if(!prop)return send(res,404,{error:'找不到此物件'});
if(['屋主不賣','已成交'].includes(prop.status))return send(res,400,{error:'此物件已下架，請洽承辦人'});
if(prop.status==='已過期')return send(res,400,{error:'此物件委託已過期，請洽承辦人'});
if(!b.name||!b.phone||!b.store)return send(res,400,{error:'請填姓名、電話、店名'});
const items=[]; if(b.borrowKey!==false)items.push('key'); if(b.borrowDoc)items.push('doc');
if(!items.length)return send(res,400,{error:'請至少勾選鑰匙或產調'});
for(const t of items)if(keyState(b.code,t))return send(res,400,{error:(t==='key'?'鑰匙':'產調')+'已借出中'});
const recs=items.map(t=>{const r={id:crypto.randomUUID(),code:b.code,itemType:t,name:b.name,phone:b.phone,store:b.store,status:'借出中',borrowedAt:new Date().toISOString()};db.records.push(r);return r});
save();recs.forEach(r=>notify('borrow',prop,r));
return send(res,200,{ok:true,records:recs});}
if(p==='/api/return-request'&&req.method==='POST'){const b=await body(req);
const prop=db.properties.find(x=>x.code===b.code);if(!prop)return send(res,404,{error:'找不到此物件'});
let done=0;
for(const t of ['key','doc']){const r=keyState(b.code,t);if(r&&r.status==='借出中'&&(!b.itemType||b.itemType===t)){r.status='待確認歸還';r.returnRequestedAt=new Date().toISOString();notify('return_req',prop,r);done++}}
if(!done)return send(res,400,{error:'沒有可申請歸還的借出紀錄'});
save();return send(res,200,{ok:true});}
if(p==='/api/borrower-lookup'){const phone=u.query.phone;const r=[...db.records].reverse().find(x=>x.phone===phone);
return send(res,200,r?{name:r.name,store:r.store}:{});}

// staff/admin
if(p==='/api/state'&&req.method==='GET'){if(!requireRole(req,res,['admin','staff']))return;
const props=db.properties.map(prop=>({...prop,keyRecord:keyState(prop.code,'key'),docRecord:keyState(prop.code,'doc')}));
return send(res,200,{properties:props,records:[...db.records].reverse(),
settings:{secretaryId:db.settings.secretaryId,overdueHours:db.settings.overdueHours,lineConnected:!!db.settings.lineToken},contacts:(db.lineContacts||[]).map(c=>({id:c.id,name:c.name||'',type:c.type}))});}
if(p==='/api/return-confirm'&&req.method==='POST'){if(!requireRole(req,res,['admin','staff']))return;const b=await body(req);
const r=db.records.find(x=>x.id===b.recordId);if(!r)return send(res,404,{error:'找不到紀錄'});
r.status='已歸還';r.returnedAt=new Date().toISOString();r.confirmedBy=b.confirmedBy||'';save();
const prop=db.properties.find(x=>x.code===r.code);if(prop)notify('return_ok',prop,r);
return send(res,200,{ok:true});}
if(p==='/api/return-reject'&&req.method==='POST'){if(!requireRole(req,res,['admin','staff']))return;const b=await body(req);
const r=db.records.find(x=>x.id===b.recordId);if(!r)return send(res,404,{error:'找不到紀錄'});
r.status='借出中';save();return send(res,200,{ok:true});}
if(p==='/api/property'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
if(!b.code||!b.address)return send(res,400,{error:'請填物件編號與地址'});
const i=db.properties.findIndex(x=>x.code===b.code);
const prop={code:b.code,address:b.address,agent:b.agent||'',agentLineId:b.agentLineId||'',commissionEnd:b.commissionEnd||'',status:b.status||'委託中',note:b.note||''};
if(!prop.agentLineId&&prop.agent){const c=(db.lineContacts||[]).find(x=>x.name&&x.name.trim()===prop.agent.trim());if(c)prop.agentLineId=c.id}
if(i>=0)db.properties[i]={...db.properties[i],...prop};else db.properties.push(prop);
save();return send(res,200,{ok:true});}
if(p==='/api/property-delete'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
db.properties=db.properties.filter(x=>x.code!==b.code);save();return send(res,200,{ok:true});}
if(p==='/api/import'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
const rows=b.rows||[];let n=0;
for(const r of rows){if(!r.code||!r.address)continue;
const i=db.properties.findIndex(x=>x.code===String(r.code));
const prop={code:String(r.code),address:r.address,agent:r.agent||'',agentLineId:r.agentLineId||'',commissionEnd:r.commissionEnd||'',status:r.status||'委託中',note:r.note||''};
if(!prop.agentLineId&&prop.agent){const c=(db.lineContacts||[]).find(x=>x.name&&x.name.trim()===prop.agent.trim());if(c)prop.agentLineId=c.id}
if(i>=0)db.properties[i]={...db.properties[i],...prop};else db.properties.push(prop);n++}
save();return send(res,200,{ok:true,imported:n});}
if(p==='/api/settings'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
if(b.lineToken!==undefined&&b.lineToken!=='')db.settings.lineToken=b.lineToken;
if(b.lineSecret!==undefined&&b.lineSecret!=='')db.settings.lineSecret=b.lineSecret;
if(b.secretaryId!==undefined)db.settings.secretaryId=b.secretaryId;
if(b.overdueHours)db.settings.overdueHours=Number(b.overdueHours);
save();return send(res,200,{ok:true});}
if(p==='/api/line-contacts'&&req.method==='GET'){if(!requireRole(req,res,['admin']))return;
return send(res,200,{contacts:db.lineContacts||[],webhookUrl:'/line/webhook',secretSet:!!db.settings.lineSecret});}
if(p==='/api/line-contact-name'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;const b=await body(req);
const c=(db.lineContacts||[]).find(x=>x.id===b.id);if(!c)return send(res,404,{error:'找不到此 ID'});
c.name=String(b.name||'').slice(0,30);save();return send(res,200,{ok:true});}
if(p==='/api/line-test'&&req.method==='POST'){if(!requireRole(req,res,['admin']))return;
if(!db.settings.lineToken)return send(res,400,{error:'尚未填入 LINE Channel access token'});
await linePush('LINE 通知測試成功',null);
return send(res,200,{ok:true});}
if(p==='/api/export.csv'&&req.method==='GET'){if(!requireRole(req,res,['admin','staff']))return;
const head='物件編號,項目,借用人,電話,店名,狀態,借出時間,歸還時間,確認人\n';
const csv=head+db.records.map(r=>[r.code,r.itemType==='doc'?'產調':'鑰匙',r.name,r.phone,r.store,r.status,r.borrowedAt,r.returnedAt||'',r.confirmedBy||''].map(x=>`"${String(x).replace(/"/g,'""')}"`).join(',')).join('\n');
res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="records.csv"'});return res.end('\ufeff'+csv);}
send(res,404,{error:'not found'});
});
server.listen(PORT,()=>console.log('弘天團隊鑰匙管理 running on port '+PORT));
