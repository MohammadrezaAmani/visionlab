import { allowedPaths, MODEL_CACHE } from './src/vision/offline-models.ts';
/** Both production and development workers use the same digest-addressed model cache. */
export function modelCacheRuntime(externalRoot?: string) {
  return `
const VISION_CACHE=${JSON.stringify(MODEL_CACHE)};
const VISION_ROOT=${externalRoot ? JSON.stringify(externalRoot) : "new URL('vision-assets/',self.registration.scope).href"};
const VISION_LOCAL_ROOT=new URL('vision-assets/',self.registration.scope).href;
const VISION_PATHS=new Set(${JSON.stringify(allowedPaths)});
const VISION_MANIFEST=VISION_ROOT+'manifest.json';
async function visionManifest(request){const cache=await caches.open(VISION_CACHE);try{const response=await fetch(request);if(!response.ok)throw new Error('Inventory unavailable');const data=await response.clone().json();if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Invalid inventory');try{await cache.put(VISION_MANIFEST,response.clone());}catch{}return response;}catch(e){return (await cache.match(VISION_MANIFEST))||Response.error();}}
function visionEntry(data,path){const e=data?.[path];return e&&typeof e.sha256==='string'&&/^[a-f0-9]{64}$/.test(e.sha256)&&Number.isSafeInteger(e.bytes)&&e.bytes>(path.startsWith('photos/models/')&&path.endsWith('.json')?0:1000)?e:null;}
function visionFetch(event){const request=event.request,url=new URL(request.url);if(request.method!=='GET'||request.headers.has('range')||url.search)return false;
 const localOCR=url.href===VISION_LOCAL_ROOT+'photos/ocr/worker.min.js';
 if(!localOCR&&!url.href.startsWith(VISION_ROOT))return false;
 const path=localOCR?'photos/ocr/worker.min.js':url.href.slice(VISION_ROOT.length);if(path==='manifest.json'){event.respondWith(visionManifest(request));return true;}if(!VISION_PATHS.has(path))return false;
 event.respondWith((async()=>{let cache,entry,key;try{cache=await caches.open(VISION_CACHE);const inventory=await cache.match(VISION_MANIFEST);entry=visionEntry(inventory?await inventory.json():null,path);if(entry){key=VISION_ROOT+path+'?sha256='+entry.sha256;const hit=await cache.match(key);if(hit)return hit;}}catch{}const response=await fetch(request);if(!cache||!entry||!key||!response.ok||response.status!==200||response.headers.get('content-type')?.includes('text/html')||(path.endsWith('.onnx')&&!path.startsWith('photos/models/')))return response;
 // ONNX is already verified and cached by the YOLOX runtime. Other assets use the same keys.
 const copy=response.clone();event.waitUntil((async()=>{try{const bytes=await copy.arrayBuffer();if(bytes.byteLength!==entry.bytes)return;const digest=await crypto.subtle.digest('SHA-256',bytes);if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')!==entry.sha256)return;await cache.put(key,copyResponse(bytes,path));}catch{}})());return response;})());return true;
}
function copyResponse(bytes,path){return new Response(bytes,{headers:{'Content-Type':path.endsWith('.wasm')?'application/wasm':/\\.m?js$/.test(path)?'application/javascript':path.endsWith('.json')?'application/json':path.endsWith('/LICENSE')?'text/plain':'application/octet-stream','Content-Length':String(bytes.byteLength)}});}
`;
}
