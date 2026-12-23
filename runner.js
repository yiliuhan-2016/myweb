importScripts('shared.js')
async function load(name){
const r=await fetch(name+'.bin')
if(!r.ok)throw Error(name+' HTTP '+r.status)
return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
onmessage=async({data:{src,stdin}})=>{
let stage='加载',output='',dec=new TextDecoder(),enc=new TextEncoder()
try{
const data={}
await Promise.all(['clang','lld','memfs','sysroot.tar'].map(async n=>data[n]=await load(n)))
const api=new API({readBuffer:async n=>data[n],compileStreaming:n=>WebAssembly.compile(data[n]),hostWrite:s=>{
output+=dec.decode(Uint8Array.from(s,c=>c.charCodeAt(0)),{stream:true})
if(output.length>100000)throw Error('输出超过 100000 字符')
if(output.length>2048){postMessage({out:output});output='';if(++chunks>48)throw Error('输出过长')}
}})
let chunks=0
api.hostLog=()=>{}
api.hostLogAsync=(msg,p)=>p
await api.ready
stage='编译';postMessage({status:'编译中…',ms:45000})
api.clangCommonArgs.push('-std=c++17')
await api.compile({input:'main.cpp',contents:enc.encode(src),obj:'main.o'})
await api.link('main.o','main.wasm')
const mod=await WebAssembly.compile(api.memfs.getFileContents('main.wasm'))
api.memfs.setStdinStr(Array.from(enc.encode(stdin),n=>String.fromCharCode(n)).join(''))
stage='运行';postMessage({status:'运行中…',ms:10000})
await api.run(mod,'main.wasm')
postMessage({out:output+dec.decode(),end:'运行完成'})
}catch(e){postMessage({out:output.replace(/\x1b\[[0-9;]*m/g,'')+(output.includes(e.message)?'':'\n'+e.message),end:stage+'失败'})}
}
