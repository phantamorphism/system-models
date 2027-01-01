// Finding something by its name or by a word about it: what is found, in which order, and what it says about why.
const { SV } = require('../src/core.js'), { shelf } = require('../../examples/read.js');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const text = `system Shop
use Cloudflare
entity Order as page
  about What somebody asked for
  id: id
  coupon: text
message PlaceOrder
  order: Order
contract Store
  save: Order
browser Web shop
  component Order form
    note: Checks the address first
server Back office
  called: Café desk
  worker Orders
    state: open orders, refunds
    actor Order keeper
      is: Store
  database Archive
  queue Jobs
flow Buy every 3s
  Order form -> Order keeper: PlaceOrder by save
flow Night run every 9s
  Order keeper -> Archive: Order
`;
const m = SV.parse(text, { docs: shelf() }), got = q => SV.search(m, q), names = q => got(q).map(x => `${x.sort} ${x.label}`);
ok(!m.errors.length, 'the text reads cleanly', m.errors);
ok(names('orders')[0] === 'part Orders' && names('order')[0] === 'type Order' && names('order').at(-1) === 'type PlaceOrder', 'the same name comes first, then those that start with it, then those that have it inside', names('order'));
ok(names('keeper').join() === 'part Order keeper' && names('KEEPER order').join() === 'part Order keeper', 'a word in the middle of a name, in any order and in capitals');
ok(names('place order').join() === 'type PlaceOrder' && names('address form').join() === 'part Order form' && names('open')[0] === 'part Orders', 'also one inside a name written as one word, and one in its name with one in its note');
const why = (q, n) => got(q).find(x => x.label === n)?.why;
ok(why('refunds', 'Orders') === 'holds refunds' && why('address', 'Order form') === 'Checks the address first' && why('coupon', 'Order') === 'has coupon: text' && why('store', 'Order keeper') === 'keeps Store', 'its state, its note, its fields and its contract count too, and it says which', [why('refunds', 'Orders'), why('address', 'Order form'), why('coupon', 'Order'), why('store', 'Order keeper')]);
ok(why('orders', 'Orders') === null && names('queue').includes('part Jobs') && why('queue', 'Jobs') === null, 'what its name or its kind says needs no reason');
ok(names('cafe').join() === 'part Café desk' && got('cafe')[0].name === 'Back office', 'what people read counts, with or without its accents');
ok(names('desk keeper').join() === 'part Order keeper', 'where it stands narrows it down', names('desk keeper'));
ok(!names('desk').includes('part Jobs'), 'and alone it finds only the place itself', names('desk'));
ok(names('buy').join() === 'flow Buy' && names('night').join() === 'flow Night run' && got('save').some(x => x.sort === 'flow' && x.why === 'calls save'), 'flows are found, also by what they call');
ok(!got('').length && !got('   ').length && !got('nothing like this').length && !got('order zzz').length, 'every word has to be there');
ok(got('(').length === 0 && got('a*').length === 0, 'and signs are only signs');
const lib = SV.parse('library Mine\nentity Coin\nshape till\n  about: counts coins\n  box 20 20 20\n', {}); ok(SV.search(lib, 'coin').map(x => x.sort).join() === 'type,part' && !SV.search(lib, 'shelf').length, 'in a library too, and never its shelves', SV.search(lib, 'coin'));
console.log('all good');
