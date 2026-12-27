'use strict';
// One short-lived audio worker per Windows user. No HTTP listener or browser.
const net = require('node:net');
const {spawn} = require('node:child_process');
const {createHash} = require('node:crypto');
const os = require('node:os');
const stations = require('./stations.json').stations;
const key = createHash('sha256').update(os.homedir() + '/fm-radio-v1').digest('hex').slice(0,24);
const pipe = '\\\\.\\pipe\\fm-agent-' + key;
const defaults = {id:'js-news-937', volume:25, status:'stopped', message:''};
function validate(q) {
  if (!q || !['play','stop','volume','status','next','prev'].includes(q.action))
    throw Error('未知操作');
  if (q.id !== undefined && !stations.some(s=>s.id===q.id)) throw Error('未知电台');
  if (q.volume !== undefined && !(Number.isInteger(q.volume) && q.volume>=0 && q.volume<=100))
    throw Error('音量范围为 0–100');
  if (q.action==='volume' && q.volume===undefined) throw Error('请指定音量');
}
function worker() {
  const state = {...defaults};
  let child, timeout, limit, idle;
  const server = net.createServer(socket=>{
    socket.setTimeout(3000,()=>socket.destroy());
    socket.on('error',()=>{});
    let buf='';
    socket.on('data',chunk=>{
      buf+=chunk;
      if(buf.length>2048) return socket.destroy();
      if(!buf.includes('\n')) return;
      try {
        const q=JSON.parse(buf);
        validate(q);
        change(q);
        socket.end(JSON.stringify(state));
      } catch { socket.destroy(); }
    });
  });
  function reap(ms=30000) {
    clearTimeout(idle);
    idle=setTimeout(()=>server.close(),ms);
  }
  function stop(message='') {
    clearTimeout(timeout); clearTimeout(limit);
    const old=child;
    child=null;
    if(old) old.kill();
    state.status=message?'error':'stopped';
    state.message=message;
    reap(message?60000:15000);
  }
  function change(q) {
    if(q.action==='status') return;
    if(q.action==='stop') return stop();
    if(q.volume!==undefined) state.volume=q.volume;
    if(q.action==='volume' && !child) return reap(300000);
    let i=stations.findIndex(s=>s.id===(q.id??state.id));
    if(q.action==='next') i=(i+1)%stations.length;
    if(q.action==='prev') i=(i+stations.length-1)%stations.length;
    const station=stations[i];
    if(new URL(station.url).protocol!=='https:') throw Error('仅允许台表中的 HTTPS 地址');
    stop(); clearTimeout(idle);
    state.id=station.id;
    state.status='loading';
    const player=child=spawn('ffplay.exe',['-nodisp','-autoexit','-hide_banner','-loglevel','error',
      '-stats','-volume',String(state.volume),'-protocol_whitelist','https,tls,tcp,crypto,http',
      '-rw_timeout','15000000','-i',station.url],{windowsHide:true,stdio:['ignore','ignore','pipe']});
    player.stderr.on('data',buf=>{
      if(child===player && /\d+\.\d+\s+M-A:/.test(buf.toString())) {
        state.status='playing'; clearTimeout(timeout);
      }
    });
    player.on('error',()=>{if(child===player) stop('未能启动 ffplay.exe，请检查 FFmpeg 和 PATH');});
    player.on('exit',()=>{if(child===player) stop('直播已断开，请重试或换台');});
    timeout=setTimeout(()=>stop('连接超时，请换台'),30000);
    limit=setTimeout(()=>stop(),6*3600000);
  }
  server.on('error',err=>{if(err.code!=='EADDRINUSE') throw err;});
  server.listen(pipe,()=>reap());
  process.on('exit',()=>child?.kill());
}
function request(q) {
  return new Promise((resolve,reject)=>{
    const socket=net.createConnection(pipe,()=>socket.write(JSON.stringify(q)+'\n'));
    let data='';
    socket.setTimeout(2400,()=>socket.destroy(Error('播放器响应超时')));
    socket.on('error',reject);
    socket.on('data',chunk=>data+=chunk);
    socket.on('end',()=>{try{resolve(JSON.parse(data));}catch{reject(Error('播放器响应无效'));}});
  });
}
async function control(q) {
  validate(q);
  try {return await request(q);}
  catch(e) {
    if(!['ENOENT','ECONNREFUSED'].includes(e.code)) throw e;
    if(['stop','status'].includes(q.action)) return defaults;
  }
  const proc=spawn(process.execPath,[__filename,'--worker'],{detached:true,windowsHide:true,stdio:'ignore'});
  let failure;
  proc.on('error',err=>{failure=err;});
  proc.unref();
  for(let i=0;i<25;i++) {
    await new Promise(r=>setTimeout(r,80));
    if(failure) throw failure;
    try{return await request(q);}catch(e){if(e.code!=='ENOENT') throw e;}
  }
  throw Error('无法启动本地播放器');
}
if(require.main===module) {
  if(process.argv[2]==='--worker') worker();
  else control({action:process.argv[2]||'status'}).then(console.log).catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={control,stations};
