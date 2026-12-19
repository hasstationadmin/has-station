const test=require('node:test'),assert=require('node:assert/strict');
const {parseEmail}=require('../migration-runtime/has/server/hasMuEmail');
const received=Date.parse('2026-12-14T19:45:00Z');
const expected=[{flightNo:'MU586',station:'LAX',date:'2026-12-14',fields:{H:'11:20',I:'11:36',K:303},notes:{registration:'B-7349'},kind:'MVT',hasDelay:false}];
test('MVT departure parses with or without spaces around the AD slash',()=>{
 for(const line of ['AD141920/141936','AD141920 /141936','AD141920 / 141936','AD 141920/141936'])
  assert.deepEqual(parseEmail('MVT MU586/14DEC','MVT\nMU586/14.B7349.LAX\n'+line+' EA150925 PVG\nPX303\n',received),expected,line);
});
test('MVT arrival parses with a space before the AA slash',()=>{
 const [r]=parseEmail('MVT MU583/14DEC','MVT\nMU583/14.B7349.LAX\nAA141625 /141633\n',received);
 assert.equal(r.fields.F,'08:33');assert.equal(r.notes.touchdown,'08:25');
});
