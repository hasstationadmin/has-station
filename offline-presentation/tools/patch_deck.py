"""Turn the live presentation.html into the offline deck (site/index.html).

Run from offline-presentation/:  python3 tools/patch_deck.py
Reads ../migration-runtime/has/public/presentation.html, writes site/index.html.
"""
import re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT.parent / 'migration-runtime/has/public/presentation.html'
OUT = ROOT / 'site/index.html'
s = SRC.read_text()


def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (a[:70], n)
    s = s.replace(a, b)


# 1. no Firebase, no sign-in
for l in ['<script defer src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>\n',
          '<script defer src="https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js"></script>\n',
          '<script defer src="/__/firebase/init.js"></script>\n']:
    rep(l, '')

# 2. relative asset paths; live links go to the real site
s = s.replace('"/assets/', '"assets/').replace("'/assets/", "'assets/").replace('"/presentation-assets/', '"presentation-assets/')
rep('qaPbb: "/qa",', 'qaPbb: "https://has-station.com/qa",')
rep('admin: "/admin",', 'admin: "https://has-station.com/admin",')
rep('flightSchedule: "/qa#flight-schedule"', 'flightSchedule: "https://has-station.com/qa#flight-schedule"')
rep(":'SNAPSHOT';hd.style", ":'OFFLINE · SNAPSHOT '+DATA.snapshot.toUpperCase();hd.style")
s = re.sub(r'<iframe class="real"[^>]*></iframe>', '', s)

# 3. static cover with desktop + phone sign-in mock-ups
a = s.index('  <!-- 1 COVER -->'); b = s.index('  <!-- 2 SECURITY -->')
s = s[:a] + (ROOT / 'tools/cover.html').read_text() + '\n' + s[b:]
rep('/* cover */', '/* cover */\n' + (ROOT / 'tools/extra.css').read_text())

# 4. clickable workspace demo inserted as slide 4
rep('  <!-- 4 STATIONS -->', (ROOT / 'tools/demo-slide.html').read_text() + '\n  <!-- 4 STATIONS -->')
for o, n in [('03 · QA-PBB', '04 · QA-PBB'), ('04 · Adoption', '05 · Adoption'),
             ("05 · What's next", "06 · What's next"), ('06 · Plan 1', '07 · Plan 1')]:
    s = s.replace('>' + o, '>' + n)

# 5. scene enter hooks are keyed by index: shift those after the new slide
a = s.index('const enter={'); b = s.index('/* navigation */')
blk = s[a:b]
for k in [8, 7, 6, 5, 4, 3]:
    blk, n = re.subn(r'\n  %d\(sc\)' % k, '\n  %d(sc)' % (k + 1), blk)
    assert n == 1, k
blk = blk.replace('const enter={\n', "const enter={\n  3(sc){$$('#dm-links button').forEach(b=>b.classList.remove('on'))},\n", 1)
s = s[:a] + blk + s[b:]
rep('cur===3||cur===4', 'cur===4||cur===5', 2)

# 5b. drop the three "Plan 1" slides (data sources, the report, automation) and their hooks 7-9
a = s.index('  <!-- 7 PIPELINE -->'); b = s.index('  <!-- 10 END -->')
s = s[:a] + s[b:]
a = s.index('const enter={'); b = s.index('/* navigation */')
blk = s[a:b]
i7 = blk.index('\n  7(sc)'); end = blk.rindex('\n};')
blk = blk[:i7] + blk[end:]
assert '\n  6(sc)' in blk and '8(sc)' not in blk
s = s[:a] + blk + s[b:]
rep("$('#rep-body').innerHTML=", "if($('#rep-body'))$('#rep-body').innerHTML=")

# 6. the animated 3D apron scene moves from the cover to the last slide
end_anim = '''    <canvas id="cover-map" width="1920" height="1080" style="display:none"></canvas>
    <canvas id="cover-scene" width="1920" height="1080"></canvas>
    <div class="cover-fade"></div>
    <div class="apron-lbl" id="lbl-spotter"><i></i><span>Spotter</span></div>
    <div class="apron-lbl pbb" id="lbl-pbb"><i></i><span>PBB · Gate 152</span></div>
    <div class="apron-hud" id="apron-hud">
      <div class="hd"><em></em>LAX · TBIT Gate 152 · PBB operation</div>
      <div class="ph"><b>—</b></div>
      <div class="kv"><span>Tunnel<b>—</b></span><span>Cab floor<b>—</b></span><span>Spotter<b>—</b></span></div>
    </div>'''
rep('    <canvas id="end-map" width="1920" height="1080" style="position:absolute;inset:0;opacity:.6"></canvas>', end_anim)
rep("netMap($('#end-map'),{cx:1420,cy:560,r:380,label:false});\n", '')
rep("import('assets/presentation-apron.js?v=8')", "import('./assets/presentation-apron.js?v=8')")
rep('<section class="scene" data-title="Thank you">', '<section class="scene end-scene" data-title="Thank you">')
rep('/* cover */', '/* cover */\n.end-scene .end{max-width:900px}\n')

# 7. demo wiring; keys pressed inside the demo still move the deck
wire = """
/* workspace demo slide: side buttons drive the embedded page; keys pressed inside it still move the deck */
$$('#dm-links button').forEach(b=>b.addEventListener('click',()=>{const f=$('#demo-frame');try{f.contentWindow.go(b.dataset.dm)}catch(e){f.src='demo-home.html#'+b.dataset.dm}
  $$('#dm-links button').forEach(x=>x.classList.toggle('on',x===b))}));
addEventListener('message',e=>{const k=e.data&&e.data.deckKey;if(!k)return;document.body.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true}))});
"""
rep('/* click wiring (no inline handlers: the site CSP blocks them) */', wire + '/* click wiring (no inline handlers: the site CSP blocks them) */')
rep("[data-sched],[data-tab]'", "[data-sched],[data-tab],.browser,#dm-links'")
rep('<title>HAS-Station · Station Briefing</title>', '<title>HAS-Station · Station Briefing (offline)</title>')

# 8. latest numbers (QA → PBB coverage on has-station.com, Dec 11 2026 7:41 AM, period Dec 5 – Dec 11)
rep('const SNAP_COV={LAX:38,SFO:17,JFK:24,DFW:30};', 'const SNAP_COV={LAX:38,SFO:19,JFK:26,DFW:52};')
rep('snapshot: "Dec 10, 2026",', 'snapshot: "Dec 11, 2026",')

OUT.write_text(s)
print('wrote', OUT)
