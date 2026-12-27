'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {control,stations} = require('./audio.cjs');
const uri='ui://fm-agent/radio.html';
const resource={uri,name:'FM Agent',mimeType:'text/html;profile=mcp-app'};
const empty={type:'object',properties:{},additionalProperties:false};
const tools=[
  {name:'open_radio',title:'FM Agent',description:'打开 FM Agent 电台面板，查看当前台站。不会自动播放。',inputSchema:empty,
    annotations:{readOnlyHint:true},
    _meta:{ui:{resourceUri:uri},'openai/outputTemplate':uri,
      'openai/ui':{entrypoints:[{type:'global'},{type:'thread'}]}}},
  {name:'radio_status',title:'查看播放状态',description:'查看后台电台状态，可按关键词查询台站 ID。',
    _meta:{ui:{visibility:['app','model']}},annotations:{readOnlyHint:true},inputSchema:{...empty,properties:{query:{type:'string',maxLength:80}}}},
  {name:'radio_control',title:'控制 FM Agent',description:'仅在用户要求时播放内置台站、停止、切换或调整音量。切换对话后仍会播放。',
    _meta:{ui:{visibility:['app','model']}},
    annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:true},
    inputSchema:{...empty,required:['action'],properties:{
      action:{enum:['play','stop','prev','next','volume'],type:'string'},
      id:{type:'string',description:'来自 radio_status 的台站 ID'},
      volume:{type:'integer',minimum:0,maximum:100}}}}
];
const list=stations.map(({id,name,region,freq})=>({id,name,region,freq}));
const html=fs.readFileSync(path.join(__dirname,'panel.html'),'utf8')
  .replace('/*STATIONS*/',()=>JSON.stringify(list).replace(/</g,'\\u003c'));
async function dispatch(method,p={}) {
  switch(method) {
    case 'initialize':return {protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(p.protocolVersion)?p.protocolVersion:'2025-11-25',
      capabilities:{tools:{},resources:{}},serverInfo:{name:'fm-radio',version:require('./.codex-plugin/plugin.json').version}};
    case 'ping':return {};
    case 'tools/list':return {tools};
    case 'resources/list':return {resources:[resource]};
    case 'resources/templates/list':return {resourceTemplates:[]};
    case 'resources/read':
      if(p.uri!==uri) throw Object.assign(Error('Unknown resource'),{code:-32002});
      return {contents:[{...resource,text:html,_meta:{ui:{prefersBorder:false}}}]};
    case 'tools/call': {
      if(!tools.some(t=>t.name===p.name)) throw Object.assign(Error('Unknown tool'),{code:-32602});
      const args=p.arguments||{};
      try {
        const state=await control(p.name==='radio_control'?args:{action:'status'});
        const data={...state,station:list.find(s=>s.id===state.id)};
        if(p.name==='radio_status' && typeof args.query==='string') {
          const q=args.query.trim().toLowerCase();
          data.matches=list.filter(s=>Object.values(s).join(' ').toLowerCase().includes(q));
        }
        return {structuredContent:data,content:[{type:'text',text:JSON.stringify(data)}]};
      } catch(e) {return {isError:true,content:[{type:'text',text:e.message}]};}
    }
    default:throw Object.assign(Error('Method not found'),{code:-32601});
  }
}
if(require.main===module) {
  const lines=require('node:readline').createInterface({input:process.stdin});
  (async()=>{
    for await(const line of lines) {
      const reply={jsonrpc:'2.0',id:null};
      try {
        const msg=JSON.parse(line);
        if(msg.id===undefined || !msg.method) continue;
        reply.id=msg.id;
        reply.result=await dispatch(msg.method,msg.params);
      } catch(e) {reply.error={code:typeof e.code==='number'?e.code:-32600,message:e.message};}
      process.stdout.write(JSON.stringify(reply)+'\n');
    }
  })();
}
module.exports={dispatch};
