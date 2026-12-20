// Estado do aplicativo (ETAPA 2: tudo em memória, com dados demonstrativos).
// Ao recarregar a página, os dados voltam ao estado inicial. Não há banco nem login reais.
// Cada alteração gera um registro de auditoria — o mesmo comportamento previsto para o servidor.
import { buildDemo, buildEmpty, CHANNEL_CATALOG } from './data/demo.js';
import { toISODate, toISODateTime, presetRange } from './lib/dates.js';
import { makeFeeSnapshot, productCost, saleTotals, stockBalance, summarize, expenseShare } from './lib/finance.js';
import { convert } from './lib/units.js';
import { formatBRL } from './lib/money.js';

const today = () => toISODate(new Date());
let seqId = 0;
export const uid = (p) => `${p}-${(globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${++seqId}`).slice(0, 13)}`;

export const state = {
  db: buildEmpty(today()), // começa vazio; os dados de exemplo são opcionais (Configurações)
  activeBusinessId: 'all',
  period: { preset: 'last30', from: '', to: '' },
  demoState: null, // 'carregando' | 'vazio' | 'erro' — só para pré-visualizar estados de tela
  offline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
};
try { const saved = localStorage.getItem('custify.activeBusiness'); if (saved && (saved === 'all' || state.db.businesses.some((b) => b.id === saved))) state.activeBusinessId = saved; } catch { /* armazenamento indisponível: segue sem lembrar */ }

const listeners = new Set();
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emit = () => listeners.forEach((fn) => fn());

/* ---------- seleção de estabelecimento e período ---------- */
export const scopeId = () => (state.activeBusinessId === 'all' ? null : state.activeBusinessId);
export const activeBusiness = () => state.db.businesses.find((b) => b.id === state.activeBusinessId) ?? null;
export function setActiveBusiness(id) {
  state.activeBusinessId = id;
  try { localStorage.setItem('custify.activeBusiness', id); } catch { /* ignora */ }
  emit();
}
export const getRange = () => presetRange(state.period.preset, today(), state.period);
export function setPeriod(preset, custom) { state.period = { preset, from: custom?.from ?? state.period.from, to: custom?.to ?? state.period.to }; emit(); }
export const bizName = (id) => state.db.businesses.find((b) => b.id === id)?.name ?? '—';
export const channelName = (id) => state.db.channels.find((c) => c.id === id)?.name ?? '—';

/* ---------- consultas já filtradas pelo estabelecimento ativo ---------- */
const mine = (arr) => (scopeId() ? arr.filter((x) => x.businessId === scopeId()) : arr);
export const sales = () => mine(state.db.sales).slice().sort((a, b) => (a.at < b.at ? 1 : -1));
export const products = () => mine(state.db.products);
export const ingredients = () => mine(state.db.ingredients);
export const suppliers = () => mine(state.db.suppliers);
export const channels = () => mine(state.db.channels);
export const stockMoves = () => mine(state.db.stock).slice().sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0));
export const expenses = () => state.db.expenses.filter((e) => expenseShare(e, scopeId()) > 0).slice().sort((a, b) => (a.dueOn < b.dueOn ? 1 : -1));
export const ingById = () => Object.fromEntries(state.db.ingredients.map((i) => [i.id, i]));
export const stockLosses = () => state.db.stock.filter((m) => m.type === 'perda').map((m) => ({ businessId: m.businessId, on: m.on, costCents: m.costCents ?? 0 }));
export const summary = (range = getRange(), businessId = scopeId()) =>
  summarize({ sales: state.db.sales, expenses: state.db.expenses, stockLosses: stockLosses(), businesses: state.db.businesses, range, businessId, today: today() });
export const currentCost = (product) => productCost(product, ingById());
export const ingredientBalance = (ing) => stockBalance(state.db.stock.filter((m) => m.ingredientId === ing.id), ing);
export const auditFor = (entity, id) => state.db.audit.filter((a) => a.entity === entity && a.entityId === id).sort((a, b) => (a.at < b.at ? 1 : -1));

/* ---------- auditoria ---------- */
function log(entity, entityId, businessId, action, summaryText, changes = []) {
  state.db.audit.push({ id: uid('a'), at: toISODateTime(new Date()), user: state.db.user.name, entity, entityId, businessId, action, summary: summaryText, changes });
}

/* ---------- vendas ---------- */
function consumptionFor(sale) {
  const prods = Object.fromEntries(state.db.products.map((p) => [p.id, p])); const ings = ingById(); const out = [];
  for (const it of sale.items) for (const ln of prods[it.productId]?.recipe.lines ?? []) {
    const ing = ings[ln.ingredientId]; if (!ing || ing.businessId !== sale.businessId) continue;
    out.push({ id: uid('m'), businessId: sale.businessId, ingredientId: ing.id, type: 'consumo', qty: Math.round(convert(ln.qty, ln.unit, ing.unit) * it.qty * 1000) / 1000, unit: ing.unit, costCents: null, on: sale.at.slice(0, 10), note: `Baixa automática da venda #${sale.number}`, source: 'venda', saleId: sale.id });
  }
  return out;
}
function reverseConsumption(saleId) {
  for (const m of state.db.stock.filter((x) => x.saleId === saleId && x.type === 'consumo' && !x.reversedBy)) {
    const rev = { ...m, id: uid('m'), type: 'estorno', note: 'Estorno automático (venda alterada ou cancelada)', on: today(), reverses: m.id }; delete rev.reversedBy;
    m.reversedBy = rev.id; state.db.stock.push(rev);
  }
}
const FIELD = { at: 'Data e hora', channelId: 'Canal', paymentMethod: 'Forma de pagamento', discountCents: 'Desconto', notes: 'Observações' };

/** Confere uma venda ANTES de gravar. Regras que o servidor também vai aplicar na Etapa 3 (nunca confiar só na tela). */
export function validateSaleInput(input, db = state.db) {
  const int = (n) => Number.isInteger(n);
  if (!db.channels.some((c) => c.id === input.channelId)) throw new Error('Canal de venda inválido.');
  if (!Array.isArray(input.items) || !input.items.length) throw new Error('O pedido precisa de ao menos um item.');
  for (const it of input.items) {
    if (!db.products.some((p) => p.id === it.productId)) throw new Error('Produto inválido no pedido.');
    if (!int(it.qty) || it.qty < 1 || it.qty > 999) throw new Error('Quantidade inválida.');
    if (!int(it.unitPriceCents) || it.unitPriceCents < 0) throw new Error('Preço inválido.');
  }
  if (input.discountCents != null && (!int(input.discountCents) || input.discountCents < 0)) throw new Error('Desconto inválido.');
  if (input.deliveryCostCents != null && (!int(input.deliveryCostCents) || input.deliveryCostCents < 0)) throw new Error('Valor da entrega inválido.');
  if (input.stage != null && !(input.stage in STAGES)) throw new Error('Etapa do pedido inválida.');
}
export function saveSale(input, { id = null, recalc = false } = {}) {
  validateSaleInput(input);
  const db = state.db; const ch = db.channels.find((c) => c.id === input.channelId); const ings = ingById();
  input = { ...input, discountCents: Math.min(input.discountCents ?? 0, input.items.reduce((s, i) => s + i.qty * i.unitPriceCents, 0)) }; // desconto nunca passa do bruto
  const existing = id ? db.sales.find((s) => s.id === id) : null;
  const items = input.items.map((it) => {
    const keep = existing && !recalc ? existing.items.find((o) => o.productId === it.productId) : null;
    const prod = db.products.find((p) => p.id === it.productId);
    return { productId: it.productId, name: prod.name, qty: it.qty, unitPriceCents: it.unitPriceCents, unitCostCentsSnapshot: keep ? keep.unitCostCentsSnapshot : productCost(prod, ings).costCents };
  });
  const gross = items.reduce((s, i) => s + i.qty * i.unitPriceCents, 0);
  const rates = existing && !recalc && existing.channelId === input.channelId ? existing.feesSnapshot : ch.fees; // mantém as taxas do momento da venda
  const feesSnapshot = makeFeeSnapshot({ grossCents: gross, discountCents: input.discountCents, fees: rates });
  // Motoboy: o valor por entrega vigente fica gravado na venda (mudar depois não altera vendas antigas).
  const bizOps = opsOf(db.businesses.find((b) => b.id === (existing?.businessId ?? input.businessId)));
  const delivery = !!input.delivery;
  const motoboyId = delivery ? (input.motoboyId || null) : null;
  const deliveryCostCents = !delivery ? 0 : input.deliveryCostCents != null ? input.deliveryCostCents : existing && !recalc && !!existing.delivery === delivery ? (existing.deliveryCostCents ?? 0) : bizOps.motoboyPerDeliveryCents;
  if (!existing) {
    const biz = input.businessId; db.seq[biz] = (db.seq[biz] ?? 0) + 1;
    const sale = { id: uid('s'), businessId: biz, number: db.seq[biz], at: input.at, stage: input.stage ?? 'concluido', customer: input.customer ?? '', channelId: input.channelId, paymentMethod: input.paymentMethod, status: 'completed', items, discountCents: input.discountCents, feesSnapshot, delivery, deliveryCostCents, motoboyId, receipt: input.receipt, notes: input.notes ?? '', createdAt: toISODateTime(new Date()), updatedAt: toISODateTime(new Date()), version: 1 };
    db.sales.push(sale); db.stock.push(...consumptionFor(sale));
    log('sale', sale.id, biz, 'criada', `Venda #${sale.number} registrada (${formatBRL(saleTotals(sale).netRevenueCents)}).`);
    return sale;
  }
  const before = { ...existing }; const changes = [];
  for (const [k, label] of Object.entries(FIELD)) if (String(before[k] ?? '') !== String(input[k] ?? '')) changes.push({ field: label, from: k === 'discountCents' ? formatBRL(before[k]) : String(before[k] ?? '—'), to: k === 'discountCents' ? formatBRL(input[k]) : String(input[k] ?? '—') });
  const itemsTxt = (arr) => arr.map((i) => `${i.qty}× ${i.name} (${formatBRL(i.unitPriceCents)})`).join(', ');
  if (itemsTxt(before.items) !== itemsTxt(items)) changes.push({ field: 'Itens', from: itemsTxt(before.items), to: itemsTxt(items) });
  if (before.receipt.status !== input.receipt.status) changes.push({ field: 'Recebimento', from: before.receipt.status === 'received' ? 'Recebido' : 'A receber', to: input.receipt.status === 'received' ? 'Recebido' : 'A receber' });
  if (!!before.delivery !== delivery || (before.deliveryCostCents ?? 0) !== deliveryCostCents) changes.push({ field: 'Entrega com motoboy', from: before.delivery ? formatBRL(before.deliveryCostCents ?? 0) : 'Não', to: delivery ? formatBRL(deliveryCostCents) : 'Não' });
  if (recalc) changes.push({ field: 'Taxas e custos', from: 'Valores gravados na venda', to: 'Recalculados com os valores atuais' });
  Object.assign(existing, { at: input.at, channelId: input.channelId, paymentMethod: input.paymentMethod, discountCents: input.discountCents, notes: input.notes ?? '', items, feesSnapshot, delivery, deliveryCostCents, motoboyId, receipt: input.receipt, updatedAt: toISODateTime(new Date()), version: existing.version + 1 });
  reverseConsumption(existing.id); db.stock.push(...consumptionFor(existing));
  log('sale', existing.id, existing.businessId, 'editada', changes.length ? `Venda #${existing.number} editada.` : `Venda #${existing.number} salva sem alterações.`, changes);
  return existing;
}
export function cancelSale(id, reason) {
  const s = state.db.sales.find((x) => x.id === id); if (!s || s.status === 'cancelled') return;
  s.status = 'cancelled'; s.cancelReason = reason; s.version += 1; s.updatedAt = toISODateTime(new Date()); reverseConsumption(id);
  log('sale', id, s.businessId, 'cancelada', `Venda #${s.number} cancelada: ${reason}`);
}
export const STAGES = { fazer: 'A fazer', pronto: 'Pronto', aguardando: 'Aguardando entrega', em_entrega: 'Em entrega', concluido: 'Concluído' };
export function setOrderStage(id, stage, { motoboyId } = {}) {
  if (!(stage in STAGES)) throw new Error('Etapa do pedido inválida.');
  const s = state.db.sales.find((x) => x.id === id); if (!s || s.status === 'cancelled') return;
  const from = s.stage ?? 'concluido'; s.stage = stage; if (motoboyId !== undefined) s.motoboyId = motoboyId || null;
  s.version += 1; s.updatedAt = toISODateTime(new Date());
  log('sale', id, s.businessId, 'editada', `Pedido #${s.number}: ${STAGES[from]} → ${STAGES[stage]}.`, [{ field: 'Andamento', from: STAGES[from], to: STAGES[stage] }]);
}
export function markSaleReceived(id) {
  const s = state.db.sales.find((x) => x.id === id); if (!s || s.receipt.status === 'received') return;
  s.receipt = { status: 'received', receivedOn: today() }; s.version += 1;
  log('sale', id, s.businessId, 'editada', `Venda #${s.number}: recebimento confirmado.`, [{ field: 'Recebimento', from: 'A receber', to: 'Recebido' }]);
}

/* ---------- produtos e ingredientes ---------- */
export function saveProduct(input, id = null) {
  const db = state.db;
  if (!id) { const p = { id: uid('p'), status: 'active', ...input }; db.products.push(p); log('product', p.id, p.businessId, 'criada', `Produto “${p.name}” criado.`); return p; }
  const p = db.products.find((x) => x.id === id); const changes = [];
  if (p.priceCents !== input.priceCents) changes.push({ field: 'Preço de venda', from: formatBRL(p.priceCents), to: formatBRL(input.priceCents) });
  if (p.name !== input.name) changes.push({ field: 'Nome', from: p.name, to: input.name });
  Object.assign(p, input); log('product', id, p.businessId, 'editada', `Produto “${p.name}” atualizado.`, changes); return p;
}
export function toggleProduct(id) { const p = state.db.products.find((x) => x.id === id); p.status = p.status === 'active' ? 'inactive' : 'active'; log('product', id, p.businessId, 'editada', `Produto “${p.name}” ${p.status === 'active' ? 'reativado' : 'desativado'}.`); }
export function saveIngredient(input, id = null) {
  const db = state.db;
  if (!id) { const i = { id: uid('i'), minQty: 0, updatedOn: today(), ...input }; db.ingredients.push(i); db.costHistory.push({ id: uid('ch'), ingredientId: i.id, priceCents: i.priceCents, on: today(), supplierId: i.supplierId, by: db.user.name }); log('ingredient', i.id, i.businessId, 'criada', `Ingrediente “${i.name}” criado.`); return { ingredient: i, affected: 0 }; }
  const i = db.ingredients.find((x) => x.id === id); const priceChanged = i.priceCents !== input.priceCents; const old = i.priceCents;
  Object.assign(i, input); let affected = 0;
  if (priceChanged) {
    i.updatedOn = today(); db.costHistory.push({ id: uid('ch'), ingredientId: id, priceCents: i.priceCents, on: today(), supplierId: i.supplierId, by: db.user.name });
    affected = db.products.filter((p) => p.costMode === 'recipe' && p.recipe.lines.some((l) => l.ingredientId === id)).length;
  }
  log('ingredient', id, i.businessId, 'editada', `Ingrediente “${i.name}” atualizado.`, priceChanged ? [{ field: 'Preço de compra', from: formatBRL(old), to: formatBRL(i.priceCents) }] : []);
  return { ingredient: i, affected };
}
export function saveSupplier(input, id = null) { if (id) Object.assign(state.db.suppliers.find((s) => s.id === id), input); else state.db.suppliers.push({ id: uid('s'), ...input }); }

/* ---------- estoque, despesas, canais, negócios ---------- */
export function addStockMovement(input) {
  const ing = ingById()[input.ingredientId]; const m = { id: uid('m'), businessId: ing.businessId, costCents: null, source: 'manual', ...input, on: input.on ?? today() };
  if (m.type === 'perda') m.costCents = Math.round(convert(m.qty, m.unit, ing.unit) * ing.priceCents);
  state.db.stock.push(m); log('stock', m.id, m.businessId, 'criada', `${m.type[0].toUpperCase() + m.type.slice(1)} de ${ing.name}.`);
  return m;
}
export function saveExpense(input, id = null) {
  const db = state.db;
  if (!id) { const e = { id: uid('e'), ...input }; db.expenses.push(e); log('expense', e.id, e.businessId, 'criada', `Despesa “${e.description}” lançada (${formatBRL(e.amountCents)}).`); return e; }
  const e = db.expenses.find((x) => x.id === id); const changes = [];
  if (e.amountCents !== input.amountCents) changes.push({ field: 'Valor', from: formatBRL(e.amountCents), to: formatBRL(input.amountCents) });
  Object.assign(e, input); log('expense', id, e.businessId, 'editada', `Despesa “${e.description}” atualizada.`, changes); return e;
}
export function markExpensePaid(id, paidOn = today()) { const e = state.db.expenses.find((x) => x.id === id); e.paidOn = paidOn; log('expense', id, e.businessId, 'editada', `Despesa “${e.description}” marcada como paga.`, [{ field: 'Situação', from: 'Pendente', to: `Paga em ${paidOn}` }]); }
export function saveChannel(id, patch) {
  const c = state.db.channels.find((x) => x.id === id); const before = JSON.stringify(c.fees);
  if (patch.fees) { c.fees = { ...c.fees, ...patch.fees }; c.history.push({ validFrom: today(), fees: { ...c.fees } }); }
  if ('active' in patch) c.active = patch.active;
  if ('logo' in patch) { c.logo = patch.logo || ''; log('channel', id, c.businessId, 'editada', `Canal ${c.name}: logo ${patch.logo ? 'atualizada' : 'removida'}.`); return; }
  log('channel', id, c.businessId, 'editada', `Canal ${c.name}: ${patch.fees ? 'taxas atualizadas (vale só para vendas novas)' : 'situação alterada'}.`, patch.fees ? [{ field: 'Taxas', from: before === '{}' ? '—' : 'Configuração anterior', to: 'Nova configuração' }] : []);
}
/** Equipe e entrega de um estabelecimento (com valores padrão para negócios antigos). */
export const opsOf = (b) => ({ motoboyPerDeliveryCents: b?.ops?.motoboyPerDeliveryCents ?? 0, staff: b?.ops?.staff ?? [], configured: b?.ops?.configured ?? true });

/** O que ainda falta configurar em um estabelecimento (usado no aviso do Painel). */
export function setupPending(businessId) {
  const db = state.db; const b = db.businesses.find((x) => x.id === businessId); if (!b) return [];
  const out = [];
  if (db.channels.some((c) => c.businessId === businessId && c.active && !c.fees.configured)) out.push({ key: 'taxas', label: 'Taxas dos canais', href: '#/canais' });
  if (!opsOf(b).configured) out.push({ key: 'equipe', label: 'Motoboy e diárias da equipe', href: '#/operacao' });
  if (!db.ingredients.some((i) => i.businessId === businessId)) out.push({ key: 'insumos', label: 'Ingredientes', href: '#/ingredientes' });
  else if (!db.products.some((x) => x.businessId === businessId)) out.push({ key: 'produto', label: 'Produtos com ficha técnica (custo)', href: '#/produtos' });
  return out;
}

const EMPTY_FEES = { configured: false, commissionBp: 0, commissionBase: 'net', paymentBp: 0, fixedCents: 0, promoBp: 0, monthlyCents: 0, promoNote: '', notes: '' };

/**
 * Cria o estabelecimento já com tudo que o dono informou no cadastro:
 * taxas de cada canal, motoboy, diárias, ingredientes e o primeiro produto (ficha técnica).
 */
export function createBusiness({ name, category, city, logo = '', channelKeys, fees = {}, ops = {}, ingredients: ingInputs = [], product = null }) {
  const db = state.db; const id = uid('b');
  const b = { id, name, category, city: city ?? '', logo, createdOn: today(), ops: { configured: ops.configured !== false, motoboyPerDeliveryCents: ops.motoboyPerDeliveryCents ?? 0, staff: (ops.staff ?? []).map((p) => ({ id: uid('st'), name: p.name, kind: p.kind ?? 'diarista', role: p.role ?? '', dailyCents: p.dailyCents ?? 0, daysPerWeek: p.daysPerWeek })) } };
  db.businesses.push(b); db.seq[id] = 0;
  for (const cat of CHANNEL_CATALOG) {
    const f = fees[cat.key] ? { ...EMPTY_FEES, ...fees[cat.key] } : { ...EMPTY_FEES };
    db.channels.push({ id: `${id}-${cat.key}`, businessId: id, key: cat.key, name: cat.name, kind: cat.kind, active: channelKeys.includes(cat.key), fees: f, history: f.configured ? [{ validFrom: today(), fees: { ...f } }] : [] });
  }
  log('business', id, id, 'criada', `Estabelecimento “${name}” criado.`);
  // Mensalidade de canal vira despesa fixa mensal (e não entra na taxa por pedido, para não contar duas vezes).
  for (const ch of db.channels.filter((c) => c.businessId === id && c.active && c.fees.monthlyCents > 0)) {
    saveExpense({ businessId: id, allocations: null, description: `Mensalidade ${ch.name}`, kind: 'fixa', category: 'Taxas de canais', amountCents: ch.fees.monthlyCents, dueOn: today(), paidOn: null, recurrence: 'mensal', attachments: [], notes: 'Criada no cadastro do estabelecimento.' });
  }
  const idMap = {};
  for (const i of ingInputs) { const ing = saveIngredient({ businessId: id, name: i.name, unit: i.unit, priceCents: i.priceCents, supplierId: null }); idMap[i.tmpId] = ing.ingredient.id; }
  if (product) {
    saveProduct({ businessId: id, name: product.name, category: product.category || 'Geral', priceCents: product.priceCents, costMode: 'recipe', manualCostCents: null,
      recipe: { lines: product.lines.map((l) => ({ ingredientId: idMap[l.tmpId], qty: l.qty, unit: l.unit })), yieldQty: product.yieldQty, lossBp: product.lossBp, packagingCents: product.packagingCents } });
  }
  return b;
}
/** Atualiza motoboy e diárias. Vale daqui para frente: vendas já feitas guardam o valor da época. */
export function updateBusinessOps(id, ops) {
  const b = state.db.businesses.find((x) => x.id === id); const before = opsOf(b);
  b.ops = { configured: true, motoboyPerDeliveryCents: ops.motoboyPerDeliveryCents, staff: ops.staff.map((p) => ({ id: p.id ?? uid('st'), name: p.name, kind: p.kind ?? 'diarista', role: p.role ?? '', dailyCents: p.dailyCents ?? 0, daysPerWeek: p.daysPerWeek })) };
  const changes = [];
  if (before.motoboyPerDeliveryCents !== b.ops.motoboyPerDeliveryCents) changes.push({ field: 'Motoboy por entrega', from: formatBRL(before.motoboyPerDeliveryCents), to: formatBRL(b.ops.motoboyPerDeliveryCents) });
  const txt = (a) => a.map((p) => `${p.name ?? p.role} (${p.kind === 'motoboy' ? 'motoboy' : 'diarista'}) ${formatBRL(p.dailyCents)} × ${p.daysPerWeek} d/sem`).join('; ') || 'Ninguém';
  if (txt(before.staff) !== txt(b.ops.staff)) changes.push({ field: 'Diárias da equipe', from: txt(before.staff), to: txt(b.ops.staff) });
  log('business', id, id, 'editada', 'Equipe e entregas atualizadas (vale só daqui para frente).', changes);
}
export function updateBusiness(id, patch) { Object.assign(state.db.businesses.find((b) => b.id === id), patch); log('business', id, id, 'editada', 'Dados do estabelecimento atualizados.'); }
export function clearAll() { state.db = buildEmpty(today()); state.activeBusinessId = 'all'; try { localStorage.removeItem('custify.activeBusiness'); } catch { /* sem armazenamento */ } emit(); }
export function resetDemo() { state.db = buildDemo(today()); state.activeBusinessId = 'all'; emit(); }

export function addChannel({ businessId, name }) {
  const c = { id: uid('c'), businessId, key: `custom-${Date.now()}`, name, kind: 'direto', active: true, fees: { configured: false, commissionBp: 0, commissionBase: 'net', paymentBp: 0, fixedCents: 0, promoBp: 0, monthlyCents: 0, promoNote: '', notes: '' }, history: [] };
  state.db.channels.push(c); log('channel', c.id, businessId, 'criada', `Canal personalizado “${name}” criado.`); return c;
}
