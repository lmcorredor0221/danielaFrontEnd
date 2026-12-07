/* Namespace global y utilidades puras con defensas anti-XSS conformes a T072. */
window.App={acts:{},routes:{admin:{},docente:{},estudiante:{}},ui:{tab:{},f:{},modal:null,menu:false,typing:null,scroll:{}},q:{}};

function SafeHtml(str) {
  this.value = String(str == null ? '' : str);
}
SafeHtml.prototype.toString = function() { return this.value; };
SafeHtml.prototype.valueOf = function() { return this.value; };

window.U={
  SafeHtml,
  raw(s){ return new SafeHtml(s); },
  esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))},
  html(strings, ...values){
    let out = '';
    for (let i = 0; i < strings.length; i++) {
      out += strings[i];
      if (i < values.length) {
        const v = values[i];
        if (v instanceof SafeHtml || (v && v.__isSafeHtml)) {
          out += v.value;
        } else if (Array.isArray(v)) {
          out += v.map(item => ((item instanceof SafeHtml || (item && item.__isSafeHtml)) ? item.value : U.esc(item))).join('');
        } else {
          out += U.esc(v);
        }
      }
    }
    return new SafeHtml(out);
  },
  sanitize(dirty, opts){
    if (typeof window !== 'undefined' && window.DOMPurify && typeof window.DOMPurify.sanitize === 'function') {
      return window.DOMPurify.sanitize(String(dirty == null ? '' : dirty), opts || {
        ALLOWED_TAGS: ['div','span','p','b','i','strong','em','table','thead','tbody','tr','th','td','svg','path','rect','circle','line','text','g','small','pre','code','br','hr','h1','h2','h3','h4','h5','h6','ul','ol','li'],
        ALLOWED_ATTR: ['style','class','width','height','viewBox','fill','stroke','d','x','y','cx','cy','r','x1','y1','x2','y2','colspan','rowspan','title','aria-label','id']
      });
    }
    return String(dirty == null ? '' : dirty)
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
      .replace(/\son\w+\s*=\s*[^>\s]+/gi, '')
      .replace(/javascript\s*:/gi, 'blocked:');
  },
  iframeSandbox(html, style='width:100%;min-height:140px;border:none;overflow:auto'){
    return `<iframe sandbox="allow-same-origin" srcdoc="${U.esc(html)}" style="${U.esc(style)}" loading="lazy"></iframe>`;
  },
  renderVisualSafe(html){
    if (!html) return '';
    if (typeof window !== 'undefined' && window.DOMPurify) {
      return U.sanitize(html);
    }
    return U.iframeSandbox(html);
  },
  uid(p){return p+Math.random().toString(36).slice(2,8)},
  hrs(h){return Date.now()-h*36e5},
  d(ts){return new Date(ts).toLocaleDateString('es-CO',{day:'2-digit',month:'short'})},
  dt(ts){return new Date(ts).toLocaleString('es-CO',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})},
  ago(ts){const m=Math.round((Date.now()-ts)/60000);if(m<1)return 'ahora';if(m<60)return 'hace '+m+' min';const h=Math.round(m/60);if(h<24)return 'hace '+h+' h';return 'hace '+Math.round(h/24)+' d'},
  initials(n){return String(n).split(' ').filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()},
  avg(a){return a.length?a.reduce((x,y)=>x+y,0)/a.length:0},
  sum(a){return a.reduce((x,y)=>x+y,0)},
  lum(hex){if(!/^#[0-9a-f]{6}$/i.test(hex))return 0;const c=hex.replace('#','').match(/../g).map(h=>parseInt(h,16)/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4));return .2126*c[0]+.7152*c[1]+.0722*c[2]},
  contrast(a,b){const l1=U.lum(a),l2=U.lum(b);return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)},
  setPath(o,path,v){const p=path.split('.');let c=o;for(let i=0;i<p.length-1;i++)c=c[p[i]];c[p[p.length-1]]=v},
  getPath(o,path){return path.split('.').reduce((c,k)=>c==null?c:c[k],o)},
  toMin(t){const [h,m]=t.split(':').map(Number);return h*60+m},
  clone(o){return JSON.parse(JSON.stringify(o))}
};
