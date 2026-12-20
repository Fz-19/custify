// DADOS DEMONSTRATIVOS — tudo aqui é fictício e existe só para mostrar as telas.
// Nada deste arquivo vai para o banco real. Os valores de taxas são EXEMPLOS e não refletem
// o contrato de nenhuma plataforma. Gerado de forma determinística (mesma semente = mesmos dados).
import { addDays, toISODate, diffDays } from '../lib/dates.js';
import { makeFeeSnapshot, productCost } from '../lib/finance.js';
import { convert } from '../lib/units.js';

function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const weighted = (r, items) => { const sum = items.reduce((s, i) => s + i[1], 0); let x = r() * sum; for (const [v, w] of items) { if ((x -= w) < 0) return v; } return items[0][0]; };
const pad = (n) => String(n).padStart(2, '0');

export const PAYMENT_METHODS = ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Pago no aplicativo'];
export const EXPENSE_CATEGORIES = ['Aluguel', 'Energia', 'Água', 'Internet', 'Folha e pró-labore', 'Embalagens', 'Gás', 'Marketing', 'Manutenção', 'Taxas de canais', 'Contabilidade', 'Impostos', 'Outros'];
export const BUSINESS_CATEGORIES = ['Pizzaria', 'Hamburgueria', 'Restaurante', 'Marmitaria', 'Doceria / Confeitaria', 'Lanchonete', 'Japonês / Sushi', 'Açaíteria', 'Outro'];
export const CHANNEL_CATALOG = [
  { key: 'ifood', name: 'iFood', kind: 'marketplace' }, { key: 'whatsapp', name: 'WhatsApp', kind: 'direto' },
  { key: 'instagram', name: 'Instagram', kind: 'direto' }, { key: '99food', name: '99Food', kind: 'marketplace' },
  { key: 'rappi', name: 'Rappi', kind: 'marketplace' }, { key: 'telefone', name: 'Telefone', kind: 'direto' },
  { key: 'retirada', name: 'Retirada no balcão', kind: 'direto' },
];
const noFees = { configured: false, commissionBp: 0, commissionBase: 'net', paymentBp: 0, fixedCents: 0, promoBp: 0, monthlyCents: 0, promoNote: '', notes: '' };

/** Banco vazio: nenhum estabelecimento, nenhuma venda. O usuário começa do zero. */
export function buildEmpty(today = toISODate(new Date())) {
  return { user: { id: 'u1', name: 'Fernando', email: 'fernando@exemplo.com.br', role: 'Proprietário' }, businesses: [], channels: [], suppliers: [], ingredients: [], costHistory: [], products: [], sales: [], expenses: [], stock: [], audit: [], today, seq: {} };
}
export function buildDemo(today = toISODate(new Date())) {
  const r = rng(20261204);
  const DAYS = 70;
  const user = { id: 'u1', name: 'Fernando', email: 'fernando@exemplo.com.br', role: 'Proprietário' };
  const businesses = [
    { id: 'b1', name: 'Pizzaria do Guga', category: 'Pizzaria', city: 'Campo Grande, MS', createdOn: addDays(today, -400) },
    { id: 'b2', name: 'Hamburgueria Brasa', category: 'Hamburgueria', city: 'Campo Grande, MS', createdOn: addDays(today, -210) },
  ];

  /* ---- canais com histórico de contrato ---- */
  const channels = [];
  const mk = (b, key, active, fees, oldFees) => {
    const cat = CHANNEL_CATALOG.find((c) => c.key === key);
    const cur = { ...noFees, ...fees };
    const history = [{ validFrom: addDays(today, -400), fees: { ...noFees, ...(oldFees ?? fees) } }];
    if (oldFees) history.push({ validFrom: addDays(today, -26), fees: cur });
    channels.push({ id: `${b}-${key}`, businessId: b, key, name: cat.name, kind: cat.kind, active, fees: cur, history });
  };
  mk('b1', 'ifood', true, { configured: true, commissionBp: 1200, paymentBp: 320, monthlyCents: 13000, promoNote: 'Cupom de entrega grátis custeado pelo lojista em alguns dias.' }, { configured: true, commissionBp: 1100, paymentBp: 320, monthlyCents: 13000 });
  mk('b1', 'whatsapp', true, { configured: true, paymentBp: 99, notes: 'Taxa do Pix cobrada pelo banco (exemplo).' });
  mk('b1', 'instagram', true, {});
  mk('b1', '99food', false, {});
  mk('b1', 'retirada', true, { configured: true });
  mk('b1', 'telefone', true, { configured: true });
  mk('b2', 'ifood', true, { configured: true, commissionBp: 1350, paymentBp: 300, fixedCents: 0, monthlyCents: 10000 });
  mk('b2', 'rappi', true, { configured: true, commissionBp: 1500, commissionBase: 'gross', paymentBp: 250, fixedCents: 150 });
  mk('b2', 'whatsapp', true, { configured: true, paymentBp: 120 });
  mk('b2', 'retirada', true, { configured: true });

  /* ---- fornecedores, ingredientes, produtos ---- */
  const suppliers = [
    { id: 's-b1-1', businessId: 'b1', name: 'Atacadão do Cerrado', contact: 'Marcos', phone: '(67) 99999-0101' },
    { id: 's-b1-2', businessId: 'b1', name: 'Laticínios Pantanal', contact: 'Dona Lúcia', phone: '(67) 99999-0202' },
    { id: 's-b1-3', businessId: 'b1', name: 'Embalagens Rápidas', contact: 'Paulo', phone: '(67) 99999-0303' },
    { id: 's-b2-1', businessId: 'b2', name: 'Frigorífico Boi Bom', contact: 'Rafael', phone: '(67) 99999-0404' },
    { id: 's-b2-2', businessId: 'b2', name: 'Hortifruti Central', contact: 'Sandra', phone: '(67) 99999-0505' },
    { id: 's-b2-3', businessId: 'b2', name: 'Distribuidora Padaria Sol', contact: 'Jorge', phone: '(67) 99999-0606' },
  ];
  const ING = {
    b1: [['farinha', 'Farinha de trigo', 'kg', 520, 1], ['fermento', 'Fermento biológico', 'kg', 3500, 1], ['azeite', 'Azeite', 'l', 3200, 1], ['molho', 'Molho de tomate', 'kg', 890, 1],
      ['queijo', 'Queijo muçarela', 'kg', 3890, 2], ['calabresa', 'Calabresa', 'kg', 2790, 1], ['presunto', 'Presunto', 'kg', 3200, 2], ['frango', 'Frango desfiado', 'kg', 2200, 1],
      ['catupiry', 'Requeijão cremoso', 'kg', 3300, 2], ['cebola', 'Cebola', 'kg', 450, 1], ['tomate', 'Tomate', 'kg', 600, 1], ['oregano', 'Orégano', 'kg', 4800, 1],
      ['caixa', 'Caixa de pizza', 'un', 190, 3], ['refri2l', 'Refrigerante 2 L', 'un', 680, 1]],
    b2: [['pao', 'Pão brioche', 'un', 180, 3], ['carne', 'Hambúrguer 160 g', 'un', 520, 1], ['cheddar', 'Queijo cheddar (fatia)', 'un', 90, 1], ['bacon', 'Bacon', 'kg', 3800, 1],
      ['alface', 'Alface', 'kg', 1200, 2], ['tomate', 'Tomate', 'kg', 600, 2], ['maionese', 'Maionese da casa', 'kg', 1800, 2], ['barbecue', 'Molho barbecue', 'kg', 2500, 2],
      ['batata', 'Batata congelada', 'kg', 1700, 1], ['oleo', 'Óleo de soja', 'l', 900, 1], ['embalagem', 'Embalagem de hambúrguer', 'un', 120, 3], ['lata', 'Refrigerante lata', 'un', 360, 1]],
  };
  const ingredients = [], costHistory = [];
  for (const b of ['b1', 'b2']) for (const [key, name, unit, price, sup] of ING[b]) {
    const id = `i-${b}-${key}`;
    ingredients.push({ id, businessId: b, key, name, unit, priceCents: price, supplierId: `s-${b}-${sup}`, updatedOn: addDays(today, -Math.floor(r() * 20) - 2), minQty: 0 });
    const steps = 2 + Math.floor(r() * 2); let p = Math.round(price * (0.86 + r() * 0.06));
    for (let k = 0; k < steps; k++) { const on = addDays(today, -120 + k * Math.floor(100 / steps)); costHistory.push({ id: `ch-${id}-${k}`, ingredientId: id, priceCents: p, on, supplierId: `s-${b}-${sup}`, by: 'Fernando' }); p = Math.round(p * (1.02 + r() * 0.05)); }
    costHistory.push({ id: `ch-${id}-now`, ingredientId: id, priceCents: price, on: ingredients.at(-1).updatedOn, supplierId: `s-${b}-${sup}`, by: 'Fernando' });
  }
  const L = (b, key, qty, unit) => ({ ingredientId: `i-${b}-${key}`, qty, unit });
  const recipe = (lines, lossBp = 0, packagingCents = 0) => ({ lines, yieldQty: 1, lossBp, packagingCents });
  const P = (id, b, name, category, priceCents, rec, extra = {}) => ({ id, businessId: b, name, category, priceCents, status: 'active', costMode: rec ? 'recipe' : 'none', manualCostCents: null, recipe: rec ?? { lines: [], yieldQty: 1, lossBp: 0, packagingCents: 0 }, ...extra });
  const massa = (g) => [L('b1', 'farinha', g, 'g'), L('b1', 'fermento', Math.round(g / 70), 'g'), L('b1', 'azeite', 20, 'ml')];
  const products = [
    P('p-b1-1', 'b1', 'Pizza grande de calabresa', 'Pizzas salgadas', 5990, recipe([...massa(350), L('b1', 'molho', 120, 'g'), L('b1', 'queijo', 300, 'g'), L('b1', 'calabresa', 150, 'g'), L('b1', 'cebola', 40, 'g'), L('b1', 'oregano', 1, 'g'), L('b1', 'caixa', 1, 'un')], 300, 40)),
    P('p-b1-2', 'b1', 'Pizza grande de muçarela', 'Pizzas salgadas', 5490, recipe([...massa(350), L('b1', 'molho', 120, 'g'), L('b1', 'queijo', 380, 'g'), L('b1', 'oregano', 1, 'g'), L('b1', 'caixa', 1, 'un')], 300, 40)),
    P('p-b1-3', 'b1', 'Pizza média de frango com requeijão', 'Pizzas salgadas', 4990, recipe([...massa(250), L('b1', 'molho', 90, 'g'), L('b1', 'queijo', 200, 'g'), L('b1', 'frango', 180, 'g'), L('b1', 'catupiry', 80, 'g'), L('b1', 'tomate', 30, 'g'), L('b1', 'caixa', 1, 'un')], 300, 30)),
    P('p-b1-4', 'b1', 'Pizza broto de presunto', 'Pizzas salgadas', 2990, recipe([...massa(150), L('b1', 'molho', 50, 'g'), L('b1', 'queijo', 100, 'g'), L('b1', 'presunto', 60, 'g'), L('b1', 'caixa', 1, 'un')], 300, 20)),
    P('p-b1-5', 'b1', 'Borda recheada (adicional)', 'Adicionais', 1200, recipe([L('b1', 'catupiry', 120, 'g'), L('b1', 'farinha', 40, 'g')])),
    P('p-b1-6', 'b1', 'Refrigerante 2 L', 'Bebidas', 1200, recipe([L('b1', 'refri2l', 1, 'un')])),
    P('p-b1-7', 'b1', 'Combo família (pizza grande + refrigerante 2 L)', 'Combos', 8990, null, { costMode: 'manual', manualCostCents: 3480 }),
    P('p-b1-8', 'b1', 'Pizza doce de chocolate', 'Pizzas doces', 4490, null, { costMode: 'none' }),
    P('p-b2-1', 'b2', 'X-Burger clássico', 'Hambúrgueres', 2890, recipe([L('b2', 'pao', 1, 'un'), L('b2', 'carne', 1, 'un'), L('b2', 'cheddar', 1, 'un'), L('b2', 'alface', 15, 'g'), L('b2', 'tomate', 25, 'g'), L('b2', 'maionese', 20, 'g'), L('b2', 'embalagem', 1, 'un')], 200)),
    P('p-b2-2', 'b2', 'X-Bacon', 'Hambúrgueres', 3490, recipe([L('b2', 'pao', 1, 'un'), L('b2', 'carne', 1, 'un'), L('b2', 'cheddar', 1, 'un'), L('b2', 'bacon', 30, 'g'), L('b2', 'barbecue', 15, 'g'), L('b2', 'alface', 15, 'g'), L('b2', 'embalagem', 1, 'un')], 200)),
    P('p-b2-3', 'b2', 'Duplo cheddar', 'Hambúrgueres', 3990, recipe([L('b2', 'pao', 1, 'un'), L('b2', 'carne', 2, 'un'), L('b2', 'cheddar', 2, 'un'), L('b2', 'maionese', 20, 'g'), L('b2', 'embalagem', 1, 'un')], 200)),
    P('p-b2-4', 'b2', 'Batata frita média', 'Acompanhamentos', 1690, recipe([L('b2', 'batata', 200, 'g'), L('b2', 'oleo', 40, 'ml')], 0, 60)),
    P('p-b2-5', 'b2', 'Refrigerante lata', 'Bebidas', 700, recipe([L('b2', 'lata', 1, 'un')])),
    P('p-b2-6', 'b2', 'Combo X-Bacon + batata + refrigerante', 'Combos', 4990, null, { costMode: 'manual', manualCostCents: 2650 }),
  ];
  const ingById = Object.fromEntries(ingredients.map((i) => [i.id, i]));
  const costNow = Object.fromEntries(products.map((p) => [p.id, productCost(p, ingById).costCents]));

  /* ---- vendas ---- */
  const sales = [], audit = [], seqs = { b1: 1000, b2: 600 };
  const cancelReasons = ['Cliente desistiu do pedido', 'Pedido duplicado', 'Endereço fora da área de entrega', 'Falta de ingrediente'];
  const chanW = { b1: [['b1-ifood', 48], ['b1-whatsapp', 28], ['b1-instagram', 8], ['b1-retirada', 10], ['b1-telefone', 6]], b2: [['b2-ifood', 44], ['b2-rappi', 18], ['b2-whatsapp', 22], ['b2-retirada', 16]] };
  const prodW = { b1: [['p-b1-1', 26], ['p-b1-2', 22], ['p-b1-3', 14], ['p-b1-4', 8], ['p-b1-6', 14], ['p-b1-7', 9], ['p-b1-5', 4], ['p-b1-8', 3]], b2: [['p-b2-1', 28], ['p-b2-2', 24], ['p-b2-3', 16], ['p-b2-4', 18], ['p-b2-5', 14]] };
  const pmByChannel = (key) => key === 'ifood' || key === 'rappi' ? 'Pago no aplicativo' : weighted(r, [['Pix', 50], ['Cartão de crédito', 20], ['Cartão de débito', 12], ['Dinheiro', 18]]);
  for (let back = DAYS; back >= 0; back--) {
    const day = addDays(today, -back);
    const dow = new Date(day + 'T12:00').getDay();
    const boost = dow === 5 || dow === 6 ? 1.5 : dow === 0 ? 1.25 : dow === 1 ? 0.6 : 1;
    for (const b of ['b1', 'b2']) {
      const base = b === 'b1' ? 12 : 13; let n = Math.round(base * boost * (0.8 + r() * 0.5));
      if (back === 0) n = Math.max(2, Math.round(n * 0.55));
      for (let k = 0; k < n; k++) {
        const chId = weighted(r, chanW[b]); const ch = channels.find((c) => c.id === chId);
        const nItems = weighted(r, [[1, 55], [2, 33], [3, 12]]); const items = [];
        for (let q = 0; q < nItems; q++) {
          const pId = weighted(r, prodW[b]); const p = products.find((x) => x.id === pId); if (items.some((i) => i.productId === p.id)) continue;
          let cost = costNow[p.id]; if (cost !== null && back > 25) cost = Math.round(cost * 0.95);
          items.push({ productId: p.id, name: p.name, qty: weighted(r, [[1, 80], [2, 20]]), unitPriceCents: p.priceCents, unitCostCentsSnapshot: cost });
        }
        const gross = items.reduce((s, i) => s + i.qty * i.unitPriceCents, 0);
        const discountCents = r() < 0.12 ? Math.round((gross * (5 + Math.floor(r() * 10))) / 100 / 10) * 10 : 0;
        const feeVer = [...ch.history].reverse().find((h) => h.validFrom <= day) ?? ch.history[0];
        const hh = weighted(r, [[12, 10], [13, 8], [19, 22], [20, 28], [21, 22], [22, 10]]);
        const at = `${day}T${pad(hh)}:${pad(Math.floor(r() * 60))}`;
        const pm = pmByChannel(ch.key);
        const marketplace = ch.kind === 'marketplace';
        const settled = marketplace ? back >= 7 : !(back === 0 && pm.startsWith('Cartão'));
        const id = `s-${b}-${seqs[b] + 1}`;
        const sale = {
          id, businessId: b, number: ++seqs[b], at, channelId: ch.id, paymentMethod: pm, status: 'completed', items, discountCents,
          feesSnapshot: makeFeeSnapshot({ grossCents: gross, discountCents, fees: feeVer.fees }),
          receipt: settled ? { status: 'received', receivedOn: addDays(day, marketplace ? 7 : 0) } : { status: 'pending', expectedOn: marketplace ? addDays(day, 7) : addDays(day, 1) },
          notes: '', createdAt: at, updatedAt: at, version: 1, demo: true,
        };
        if (r() < 0.03) { sale.status = 'cancelled'; sale.cancelReason = pick(r, cancelReasons); audit.push({ id: `a-${id}-c`, at, user: 'Fernando', entity: 'sale', entityId: id, businessId: b, action: 'cancelada', summary: `Venda cancelada: ${sale.cancelReason}.`, changes: [] }); sale.version = 2; }
        else if (r() < 0.04) { audit.push({ id: `a-${id}-e`, at, user: 'Fernando', entity: 'sale', entityId: id, businessId: b, action: 'editada', summary: 'Forma de pagamento corrigida.', changes: [{ field: 'Forma de pagamento', from: 'Dinheiro', to: pm }] }); sale.version = 2; }
        audit.push({ id: `a-${id}-n`, at, user: 'Fernando', entity: 'sale', entityId: id, businessId: b, action: 'criada', summary: 'Venda registrada.', changes: [] });
        sales.push(sale);
      }
    }
  }

  /* ---- despesas ---- */
  const expenses = [];
  const monthDue = (offsetMonth, dayNum) => { const d = new Date(today + 'T12:00'); d.setDate(1); d.setMonth(d.getMonth() + offsetMonth); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(Math.min(dayNum, last))}`; };
  const fixed = [
    ['b1', 'Aluguel do ponto', 'Aluguel', 180000, 5], ['b1', 'Energia elétrica', 'Energia', 42000, 10], ['b1', 'Internet', 'Internet', 11990, 15], ['b1', 'Mensalidade iFood', 'Taxas de canais', 13000, 20],
    ['b1', 'Ajudante de cozinha', 'Folha e pró-labore', 240000, 5], ['b2', 'Aluguel do ponto', 'Aluguel', 120000, 8], ['b2', 'Energia elétrica', 'Energia', 31000, 12], ['b2', 'Mensalidade iFood', 'Taxas de canais', 10000, 20], ['b2', 'Chapeiro', 'Folha e pró-labore', 210000, 5],
  ];
  let ex = 0;
  for (const off of [-2, -1, 0, 1]) for (const [b, desc, cat, amt, dd] of fixed) {
    const dueOn = monthDue(off, dd); if (off === 1 && dd > 12) continue;
    const jitter = cat === 'Energia' ? Math.round(amt * (0.9 + r() * 0.2)) : amt;
    const paid = dueOn < addDays(today, -1) && !(desc === 'Internet' && off === 0);
    expenses.push({ id: `e-${++ex}`, businessId: b, allocations: null, description: desc, kind: 'fixa', category: cat, amountCents: jitter, dueOn, paidOn: paid ? dueOn : null, recurrence: 'mensal', attachments: cat === 'Energia' && paid ? [{ name: `conta-energia-${dueOn.slice(0, 7)}.pdf`, size: 184320 }] : [], notes: '', demo: true });
  }
  for (const off of [-2, -1, 0]) expenses.push({ id: `e-${++ex}`, businessId: null, allocations: [{ businessId: 'b1', weight: 60 }, { businessId: 'b2', weight: 40 }], description: 'Contabilidade (rateada entre os dois negócios)', kind: 'fixa', category: 'Contabilidade', amountCents: 45000, dueOn: monthDue(off, 9), paidOn: monthDue(off, 9) < addDays(today, -1) ? monthDue(off, 9) : null, recurrence: 'mensal', attachments: [], notes: 'Rateio 60% / 40%.', demo: true });
  const varList = [['b1', 'Caixas e sacolas', 'Embalagens', 28000], ['b1', 'Gás de cozinha', 'Gás', 24000], ['b1', 'Impulsionamento Instagram', 'Marketing', 15000], ['b1', 'Manutenção do forno', 'Manutenção', 38000], ['b2', 'Embalagens e guardanapos', 'Embalagens', 19000], ['b2', 'Gás de cozinha', 'Gás', 16000], ['b2', 'Manutenção da chapa', 'Manutenção', 14000], ['b2', 'Anúncios', 'Marketing', 12000]];
  for (const [b, desc, cat, amt] of varList) for (const back of [38, 17, 5]) { const dueOn = addDays(today, -back - Math.floor(r() * 4)); expenses.push({ id: `e-${++ex}`, businessId: b, allocations: null, description: desc, kind: 'variável', category: cat, amountCents: Math.round(amt * (0.7 + r() * 0.6) / 100) * 100, dueOn, paidOn: back === 5 && r() < 0.4 ? null : dueOn, recurrence: null, attachments: [], notes: '', demo: true }); }
  expenses.push({ id: `e-${++ex}`, businessId: 'b1', allocations: null, description: 'Compra de uniformes', kind: 'variável', category: 'Outros', amountCents: 32000, dueOn: addDays(today, -3), paidOn: null, recurrence: null, attachments: [], notes: 'Pagamento atrasado (exemplo de alerta).', demo: true });
  expenses.push({ id: `e-${++ex}`, businessId: 'b2', allocations: null, description: 'Manutenção do exaustor', kind: 'variável', category: 'Manutenção', amountCents: 18000, dueOn: addDays(today, 3), paidOn: null, recurrence: null, attachments: [], notes: '', demo: true });

  /* ---- estoque ---- */
  const stock = []; let sm = 0;
  const use = {}; // consumo por dia e ingrediente
  const prodById = Object.fromEntries(products.map((p) => [p.id, p]));
  for (const s of sales) { if (s.status === 'cancelled') continue; const day = s.at.slice(0, 10);
    for (const it of s.items) for (const ln of prodById[it.productId].recipe.lines) { const ing = ingById[ln.ingredientId]; if (ing.businessId !== s.businessId) continue; const k = `${day}|${ing.id}`; use[k] = (use[k] ?? 0) + convert(ln.qty, ln.unit, ing.unit) * it.qty; } }
  const total = {}; for (const [k, q] of Object.entries(use)) { const id = k.split('|')[1]; total[id] = (total[id] ?? 0) + q; }
  for (const ing of ingredients) {
    const weekly = ((total[ing.id] ?? 0) / (DAYS + 1)) * 7 || 1; ing.minQty = Math.max(ing.unit === 'un' ? 6 : 1, Math.round(weekly * 0.5 * 10) / 10);
    stock.push({ id: `m-${++sm}`, businessId: ing.businessId, ingredientId: ing.id, type: 'entrada', qty: Math.round(weekly * 2.4 * 10) / 10, unit: ing.unit, costCents: null, on: addDays(today, -DAYS - 1), note: 'Estoque inicial', demo: true });
    for (let d = DAYS - 6; d >= 0; d -= 7) stock.push({ id: `m-${++sm}`, businessId: ing.businessId, ingredientId: ing.id, type: 'entrada', qty: Math.round(weekly * (0.95 + r() * 0.1) * 10) / 10, unit: ing.unit, costCents: null, on: addDays(today, -d), note: 'Compra semanal', demo: true });
    if (r() < 0.5) stock.push({ id: `m-${++sm}`, businessId: ing.businessId, ingredientId: ing.id, type: 'perda', qty: Math.round(weekly * 0.04 * 10) / 10 || 0.1, unit: ing.unit, costCents: null, on: addDays(today, -Math.floor(r() * 30)), note: 'Validade vencida', demo: true });
  }
  for (const [k, q] of Object.entries(use)) { const [day, id] = k.split('|'); stock.push({ id: `m-${++sm}`, businessId: ingById[id].businessId, ingredientId: id, type: 'consumo', qty: Math.round(q * 1000) / 1000, unit: ingById[id].unit, costCents: null, on: day, note: 'Baixa automática pelas vendas', source: 'venda', demo: true }); }
  // dois itens por negócio ficam abaixo do mínimo para demonstrar o alerta
  for (const id of ['i-b1-farinha', 'i-b1-catupiry', 'i-b2-bacon', 'i-b2-embalagem']) { const ing = ingById[id]; const bal = stock.filter((m) => m.ingredientId === id).reduce((s, m) => s + (['entrada', 'estorno'].includes(m.type) ? m.qty : -m.qty), 0); stock.push({ id: `m-${++sm}`, businessId: ing.businessId, ingredientId: id, type: 'ajuste', qty: -(bal - ing.minQty * 0.6), unit: ing.unit, costCents: null, on: addDays(today, -1), note: 'Contagem física', demo: true }); }
  for (const m of stock) if (m.type === 'perda') m.costCents = Math.round(convert(m.qty, m.unit, ingById[m.ingredientId].unit) * ingById[m.ingredientId].priceCents);

  return { user, businesses, channels, suppliers, ingredients, costHistory, products, sales, expenses, stock, audit, today, seq: { b1: seqs.b1, b2: seqs.b2 } };
}
