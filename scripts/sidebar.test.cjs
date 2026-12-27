'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {dispatch}=require('../adapters/codex/sidebar/server.cjs');
const {stations}=require('../stations.json');

test('desktop discovers both entrypoints and reads their self-contained panel',async()=>{
  const {tools}=await dispatch('tools/list');
  const meta=tools.find(t=>t.name==='open_radio')._meta;
  assert.deepEqual(meta['openai/ui'].entrypoints.map(e=>e.type),['global','thread']);
  const [panel]=(await dispatch('resources/read',{uri:meta.ui.resourceUri})).contents;
  assert.equal(panel.mimeType,'text/html;profile=mcp-app');
  const code=panel.text.match(/<script>([\s\S]+?)<\/script>/)[1];
  new (require('node:vm').Script)(code);
  for(const s of stations) {
    assert.ok(code.includes(JSON.stringify(s.id)));
    assert.ok(!code.includes(s.url));
  }
  await assert.rejects(dispatch('resources/read',{uri:'file:///invalid'}));
});
test('unlisted stations, unknown operations and out-of-range volume are rejected',async()=>{
  for(const args of [{action:'play',id:'https://invalid.example/'},{action:'volume',volume:-1},{action:'volume',volume:101},{action:'run'}]) {
    assert.equal((await dispatch('tools/call',{name:'radio_control',arguments:args})).isError,true);
  }
});
test('stdio initialization, notification, discovery, query and exit',()=>{
  const input=[
    {id:1,method:'initialize',params:{protocolVersion:'2025-06-18'}},
    {method:'notifications/initialized'},
    {id:2,method:'tools/list'},
    {id:3,method:'tools/call',params:{name:'radio_status',arguments:{query:'江苏新闻'}}}
  ].map(m=>JSON.stringify({jsonrpc:'2.0',...m})).join('\n')+'\n';
  const result=spawnSync(process.execPath,[require.resolve('../adapters/codex/sidebar/server.cjs')],{input,encoding:'utf8',timeout:6000});
  assert.equal(result.status,0,result.stderr);
  const replies=result.stdout.trim().split('\n').map(l=>JSON.parse(l));
  assert.deepEqual(replies.map(m=>m.id),[1,2,3]);
  assert.equal(replies[0].result.protocolVersion,'2025-06-18');
  assert.equal(replies[1].result.tools.length,3);
  assert.equal(replies[2].result.structuredContent.matches[0].id,'js-news-937');
});
