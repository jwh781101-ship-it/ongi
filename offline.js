// Builds the self-contained offline viewer (index.html) that goes inside the exported ZIP.
// No network, no external fonts. Media are referenced by relative path next to this file.
window.buildOfflineViewer = function (album) {
  const json = JSON.stringify(album).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const css = `
:root{--paper:#FBF7F0;--ink:#26231F;--terra:#A85A3B;--line:#e6ddcc}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:'Noto Serif KR','AppleMyungjo','Batang',serif;line-height:1.6}
main{max-width:560px;margin:0 auto;padding:20px 18px 80px}
h1{font-size:1.8rem;margin:.6em 0 .2em;text-align:center}.sub{text-align:center;color:#7d7365;margin-bottom:24px;font-family:system-ui,sans-serif;font-size:.95rem}
.pg{background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px;margin:0 0 18px}
.pg img{display:block;width:100%;max-height:60vh;object-fit:cover;border:10px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.18);margin-bottom:12px}
.q{font-size:1.15rem;margin:6px 0}.note{font-family:'Nanum Pen Script','Segoe Print',cursive;font-size:1.5rem;color:#4a3f33;margin:4px 0 8px}
.by{font-family:system-ui,sans-serif;font-size:.85rem;color:#8a8070}audio{width:100%;margin-top:10px}
.foot{text-align:center;font-family:system-ui,sans-serif;font-size:.8rem;color:#8a8070;margin-top:30px}
button{font:inherit;padding:12px 22px;border-radius:999px;border:0;background:var(--terra);color:#fff;font-weight:600;cursor:pointer}
.bar{text-align:center;margin:14px 0}`;
  const js = `
var A=JSON.parse(document.getElementById('album-data').textContent);
var main=document.getElementById('main');
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
main.appendChild(el('h1','',A.title));
main.appendChild(el('div','sub',(A.subtitle?A.subtitle+' · ':'')+'온기 목소리 앨범 · '+(A.exported_at||'').slice(0,10)));
var audios=[],cur=-1;
A.pages.forEach(function(p,i){
 var s=el('section','pg');
 if(p.photo){var im=document.createElement('img');im.src=p.photo;im.alt='';s.appendChild(im)}
 s.appendChild(el('div','q',p.question));
 if(p.note)s.appendChild(el('div','note',p.note));
 var by=(p.author?p.author+' · ':'')+(p.date||'');if(by)s.appendChild(el('div','by',by));
 if(p.voice){var a=document.createElement('audio');a.controls=true;a.preload='none';a.src=p.voice;s.appendChild(a);audios.push(a);
  a.addEventListener('ended',function(){if(window.__auto){var n=audios[audios.indexOf(a)+1];if(n){n.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(function(){n.play()},1200)}}})}
 main.appendChild(s);
});
var bar=el('div','bar');var b=el('button','','처음부터 이어서 듣기');b.onclick=function(){window.__auto=true;if(audios[0]){audios[0].scrollIntoView({behavior:'smooth',block:'center'});audios[0].play()}};bar.appendChild(b);main.insertBefore(bar,main.children[2]);
main.appendChild(el('div','foot','이 파일은 인터넷 없이 열립니다. 온기 서비스가 사라져도 사진과 목소리는 이 폴더에 그대로 남아 있습니다.'));
`;
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    String(album.title).replace(/</g, '&lt;') + ' - 온기</title><style>' + css + '</style></head><body><main id="main"></main>' +
    '<script id="album-data" type="application/json">' + json + '<\/script><script>' + js + '<\/script></body></html>';
};
