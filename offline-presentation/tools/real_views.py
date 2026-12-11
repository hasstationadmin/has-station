"""Add the real-page screenshot views (site/real/*.webp) to site/demo-home.html and relabel the deck's demo buttons."""
import pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
p = ROOT / 'site/demo-home.html'
s = p.read_text()
assert 'id="rv"' not in s, 'already applied'
css = """.real-view{position:fixed;inset:0;z-index:80;background:#dce9fc;overflow:auto}
.real-view[hidden]{display:none}
.rv-wrap{position:relative;width:100%}
.rv-wrap img{display:block;width:100%}
.hot{position:absolute;cursor:pointer;border-radius:8px;transition:background .15s}
.hot:hover{background:rgba(47,107,255,.10);outline:2px solid rgba(47,107,255,.35)}
</style>"""
s = s.replace('</style>', css, 1)
s = s.replace('<div class="demo-toast" id="toast"></div>',
              '<div class="real-view" id="rv" hidden><div class="rv-wrap"><img id="rv-img" alt=""><div id="rv-hots"></div></div></div>\n<div class="demo-toast" id="toast"></div>', 1)
js = r"""
/* ---- real pages: screenshots of has-station.com (LAX / MU, Dec 11 2026) with clickable menus ---- */
const NAV=(x)=>[[255,22,100,72,'home'],[x,45,64,34,'home'],[x+75,45,64,34,'report:da'],[x+157,45,64,34,'admin'],[x+238,45,84,34,'employee'],[x+322,45,46,34,'qa']];
const RSIDE=[[258,172,125,38,'report:da'],[258,216,125,38,'report:wwh'],[258,260,125,38,'report:rch']];
const QSIDE=[[258,140,125,40,'qa'],[258,188,125,38,'qa:pbb']];
const OFF='This view is a snapshot of the live page';
const REAL={
 'report:da':{img:'report-da',hots:[...NAV(430),...RSIDE]},
 'report:wwh':{img:'report-wwh',hots:[...NAV(430),...RSIDE]},
 'report:rch':{img:'report-recharge',hots:[...NAV(430),...RSIDE]},
 'request':{img:'request',hots:[...NAV(430).slice(0,4),[265,222,343,50,'!'],[613,222,344,50,'!'],[962,222,344,50,'!'],[1311,222,344,50,'!']]},
 'employee':{img:'employee',hots:[...NAV(430)]},
 'qa:sched':{img:'qa-schedule',hots:[...NAV(445),...QSIDE]},
 'qa:pbb':{img:'qa-pbb',hots:[...NAV(445),...QSIDE]}
};
const realKey=(pg,sub)=>pg==='report'?'report:'+(sub||'da'):pg==='qa'?'qa:'+(sub||'sched'):pg==='pbb'?'qa:pbb':pg==='request'?'request':pg==='employee'?'employee':null;
function showReal(key){const r=REAL[key],img=$('#rv-img');if(!r){$('#rv').hidden=true;return false}
  img.onload=()=>{const W=1920,H=img.naturalHeight*W/img.naturalWidth;
    $('#rv-hots').innerHTML=r.hots.map(([x,y,w,h,g])=>`<a class="hot" ${g==='!'?'data-toast="'+OFF+'"':'data-go="'+g+'"'} style="left:${x/W*100}%;top:${y/H*100}%;width:${w/W*100}%;height:${h/H*100}%"></a>`).join('');
    $$('#rv-hots [data-toast]').forEach(b=>b.onclick=()=>toast(b.dataset.toast))};
  img.src='real/'+r.img+'.webp';$('#rv').hidden=false;$('#rv').scrollTop=0;return true}
"""
s = s.replace('function go(where){', js + 'function go(where){', 1)
old = "  if(pg==='home'){$('#v-home').hidden=false;$('#v-page').hidden=true;return}"
assert old in s
s = s.replace(old, "  if(showReal(realKey(pg,sub)))return;\n" + old, 1)
p.write_text(s)

d = ROOT / 'tools/demo-slide.html'
t = d.read_text()
for a, b in [('Employee<small>MU team</small>', 'Employee<small>Directory</small>'),
             ('QA<small>Flight schedule</small>', 'QA<small>Flight Schedule</small>'),
             ('Request<small>Forms</small>', 'Request<small>New request</small>'),
             ('<button data-dm="pbb"><i>🛫</i>PBB<small>Checklist</small>', '<button data-dm="qa:pbb"><i>🛫</i>PBB<small>Coverage</small>'),
             ('<button data-dm="report:da"><i>📊</i>Report<small>DA · DEC-26</small>', '<button data-dm="report:da"><i>📊</i>Report<small>DA · WWH · Recharge</small>')]:
    assert a in t, a
    t = t.replace(a, b)
d.write_text(t)
print('ok')
