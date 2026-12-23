const DB_NAME = 'sao7-estoque-local';
const DB_VERSION = 1;
const folders = ['Todas as salas', 'Sala de mergulho', 'Sala de incêndio', 'Sala de SAPA', 'Sala de Motores', 'Escritório'];
const states = ['Bom', 'Regular', 'Ruim', 'Em manutenção', 'Inservível'];
const fields = [
  ['patrimonio', 'Patrimônio'],
  ['nome', 'Material'],
  ['sala', 'Sala'],
  ['quantidade', 'Quantidade'],
  ['serie', 'Número de série'],
  ['estado', 'Estado'],
  ['descricao', 'Descrição'],
  ['estoque_minimo', 'Estoque mínimo']
];

let db;
let items = [];
let activeFolder = folders[0];
let photoFile = null;
let previewUrl = null;
let cardPhotoUrls = [];

const $ = id => document.getElementById(id);
const show = (id, on = true) => $(id).classList.toggle('hidden', !on);

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      const materials = database.createObjectStore('materials', { keyPath: 'id' });
      materials.createIndex('patrimonio_key', 'patrimonio_key', { unique: true });
      const movements = database.createObjectStore('movements', { keyPath: 'id', autoIncrement: true });
      movements.createIndex('material_id', 'material_id');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir o banco local.'));
    request.onblocked = () => reject(new Error('Feche outras janelas do aplicativo e tente novamente.'));
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Falha ao acessar o banco local.'));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error || new Error('A operação local foi cancelada.'));
    transaction.onerror = () => reject(transaction.error || new Error('Falha ao gravar os dados locais.'));
  });
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function setStatus(text, error = false) {
  $('status').textContent = text;
  $('status').classList.toggle('error', error);
}

async function loadItems(message = 'Dados carregados do aparelho.') {
  const transaction = db.transaction('materials', 'readonly');
  const done = transactionDone(transaction);
  items = await requestResult(transaction.objectStore('materials').getAll());
  await done;
  items.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  render();
  setStatus(message);
}

function buildFolders() {
  $('folders').innerHTML = folders.map(folder =>
    `<button class="folder ${folder === activeFolder ? 'active' : ''}" data-folder="${escapeHtml(folder)}">${escapeHtml(folder)}</button>`
  ).join('');
  $('folders').querySelectorAll('[data-folder]').forEach(button => {
    button.onclick = () => {
      activeFolder = button.dataset.folder;
      buildFolders();
      render();
    };
  });
}

function render() {
  for (const url of cardPhotoUrls) URL.revokeObjectURL(url);
  cardPhotoUrls = [];
  const query = $('search').value.trim().toLocaleLowerCase('pt-BR');
  const filtered = items.filter(item =>
    (activeFolder === folders[0] || item.sala === activeFolder) &&
    (!query || `${item.patrimonio} ${item.nome}`.toLocaleLowerCase('pt-BR').includes(query))
  );
  $('total').textContent = items.length;
  $('units').textContent = items.reduce((total, item) => total + Number(item.quantidade || 0), 0);
  $('patrimonies').textContent = items.filter(item => item.patrimonio).length;
  $('low').textContent = items.filter(item => Number(item.quantidade) <= Number(item.estoque_minimo || 0)).length;

  if (!filtered.length) {
    $('items').innerHTML = '<div class="empty">Nenhum material nesta pasta.<br>Cadastre ou importe um arquivo CSV.</div>';
    return;
  }

  $('items').innerHTML = filtered.map(item => {
    const photo = item.foto instanceof Blob ? URL.createObjectURL(item.foto) : '';
    if (photo) cardPhotoUrls.push(photo);
    return `<article class="item">${photo
      ? `<img src="${photo}" alt="${escapeHtml(item.nome)}">`
      : '<div style="height:120px;display:grid;place-items:center;background:#edf2ee;font-size:42px">📦</div>'}
      <div class="itembody"><h3>${escapeHtml(item.nome)}</h3>
      <div class="tag">Patrimônio: ${escapeHtml(item.patrimonio)}</div>
      <div class="tag">Qtd.: ${Number(item.quantidade)}</div>
      <div class="tag">${escapeHtml(item.sala)}</div>
      <div class="small muted">Estado: ${escapeHtml(item.estado || 'Não informado')}</div>
      ${item.serie ? `<div class="small muted">Série: ${escapeHtml(item.serie)}</div>` : ''}
      ${item.descricao ? `<p class="small">${escapeHtml(item.descricao)}</p>` : ''}
      <div class="actions"><button data-edit="${escapeHtml(item.id)}">Editar</button>
      <button class="secondary" data-move="${escapeHtml(item.id)}">Entrada/saída</button>
      <button class="danger" data-del="${escapeHtml(item.id)}">Excluir</button></div></div></article>`;
  }).join('');

  $('items').querySelectorAll('[data-edit]').forEach(button => button.onclick = () => openItem(items.find(item => item.id === button.dataset.edit)));
  $('items').querySelectorAll('[data-move]').forEach(button => button.onclick = () => openMove(button.dataset.move));
  $('items').querySelectorAll('[data-del]').forEach(button => button.onclick = () => deleteItem(button.dataset.del));
}

function normalizePatrimony(value) {
  return String(value || '').trim().toLocaleLowerCase('pt-BR');
}

function csvCell(value) {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function createCsv(rows) {
  return '\uFEFF' + [
    fields.map(([, label]) => csvCell(label)).join(';'),
    ...rows.map(row => fields.map(([key]) => csvCell(row[key])).join(';'))
  ].join('\r\n');
}

async function saveCsv(csv, filename) {
  if (window.Capacitor?.getPlatform?.() === 'android' && typeof window.Capacitor.nativePromise === 'function') {
    return window.Capacitor.nativePromise('CsvExport', 'saveCsv', { csv, filename });
  }
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { saved: true };
}

function normalizeHeader(value) {
  return String(value).trim().toLocaleLowerCase('pt-BR')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const count = delimiter => [...firstLine].filter(char => char === delimiter).length;
  return count(';') >= count(',') ? ';' : ',';
}

function parseCsv(text, delimiter) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') {
      value += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && char === delimiter) {
      row.push(value);
      value = '';
    } else if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(value);
      if (row.some(cell => cell.trim())) rows.push(row);
      row = [];
      value = '';
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error('O arquivo CSV contém aspas sem fechamento.');
  row.push(value);
  if (row.some(cell => cell.trim())) rows.push(row);
  return rows;
}

function importField(header) {
  const aliases = {
    patrimonio: 'patrimonio', numero_patrimonio: 'patrimonio', numero_de_patrimonio: 'patrimonio',
    nome: 'nome', nome_material: 'nome', nome_do_material: 'nome', material: 'nome', item: 'nome',
    sala: 'sala', pasta: 'sala',
    quantidade: 'quantidade', qtd: 'quantidade',
    serie: 'serie', numero_de_serie: 'serie',
    estado: 'estado', estado_de_conservacao: 'estado',
    descricao: 'descricao', observacao: 'descricao',
    estoque_minimo: 'estoque_minimo'
  };
  return aliases[normalizeHeader(header)] || null;
}

function parseImport(text) {
  const cleanText = text.replace(/^\uFEFF/, '');
  const parsed = parseCsv(cleanText, detectDelimiter(cleanText));
  if (parsed.length < 2) throw new Error('O CSV não contém linhas de materiais.');
  const headers = parsed[0].map(importField);
  for (const required of ['patrimonio', 'nome', 'sala', 'quantidade']) {
    if (!headers.includes(required)) throw new Error(`Coluna obrigatória ausente: ${required}.`);
  }
  const seen = new Set();
  return parsed.slice(1).map((cells, index) => {
    const row = Object.fromEntries(headers.map((key, column) => key ? [key, cells[column] || ''] : null).filter(Boolean));
    const patrimonio = String(row.patrimonio || '').trim();
    const nome = String(row.nome || '').trim();
    const sala = String(row.sala || '').trim();
    const quantityText = String(row.quantidade || '').trim();
    const quantity = Number(quantityText);
    const minimum = row.estoque_minimo === undefined || row.estoque_minimo === '' ? 0 : Number(row.estoque_minimo);
    const rowNumber = index + 2;
    if (!patrimonio || !nome) throw new Error(`Linha ${rowNumber}: patrimônio e material são obrigatórios.`);
    if (!folders.slice(1).includes(sala)) throw new Error(`Linha ${rowNumber}: sala inválida (${sala}).`);
    if (!quantityText || !Number.isSafeInteger(quantity) || quantity < 0) throw new Error(`Linha ${rowNumber}: quantidade inválida.`);
    if (!Number.isSafeInteger(minimum) || minimum < 0) throw new Error(`Linha ${rowNumber}: estoque mínimo inválido.`);
    const estado = String(row.estado || '').trim();
    if (estado && !states.includes(estado)) throw new Error(`Linha ${rowNumber}: estado inválido (${estado}).`);
    const key = normalizePatrimony(patrimonio);
    if (seen.has(key)) throw new Error(`Patrimônio duplicado no arquivo: ${patrimonio}.`);
    seen.add(key);
    return {
      patrimonio,
      patrimonio_key: key,
      nome,
      sala,
      quantidade: quantity,
      serie: String(row.serie || '').trim() || null,
      estado: estado || 'Bom',
      descricao: String(row.descricao || '').trim() || null,
      estoque_minimo: minimum
    };
  });
}

async function importCsv(file) {
  const records = parseImport(await file.text());
  const existingByKey = new Map(items.map(item => [item.patrimonio_key, item]));
  const replacements = records.filter(record => existingByKey.has(record.patrimonio_key)).length;
  const added = records.length - replacements;
  const message = `${records.length} linha(s): ${added} novo(s), ${replacements} atualização(ões) pelo patrimônio. Continuar?`;
  if (!confirm(message)) return;

  const now = new Date().toISOString();
  const prepared = records.map(record => {
    const existing = existingByKey.get(record.patrimonio_key);
    return {
      ...existing,
      ...record,
      id: existing?.id || crypto.randomUUID(),
      foto: existing?.foto || null,
      created_at: existing?.created_at || now,
      updated_at: now
    };
  });
  const transaction = db.transaction('materials', 'readwrite');
  const done = transactionDone(transaction);
  const store = transaction.objectStore('materials');
  prepared.forEach(record => store.put(record));
  await done;
  await loadItems(`Importação concluída: ${added} novo(s), ${replacements} atualizado(s).`);
}

function openItem(item = null) {
  $('itemForm').reset();
  $('itemId').value = item?.id || '';
  $('modalTitle').textContent = item ? 'Editar material' : 'Cadastrar material';
  $('patrimonio').value = item?.patrimonio || '';
  $('nome').value = item?.nome || '';
  $('sala').value = item?.sala || folders[1];
  $('quantidade').value = item?.quantidade ?? 1;
  $('serie').value = item?.serie || '';
  $('estado').value = item?.estado || states[0];
  $('estoqueMinimo').value = item?.estoque_minimo ?? 0;
  $('descricao').value = item?.descricao || '';
  photoFile = null;
  $('foto').value = '';
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = item?.foto instanceof Blob ? URL.createObjectURL(item.foto) : null;
  $('preview').src = previewUrl || '';
  show('preview', !!previewUrl);
  show('modal');
}

async function deleteItem(id) {
  const item = items.find(row => row.id === id);
  if (!confirm(`Excluir "${item?.nome}" (patrimônio ${item?.patrimonio})? Esta ação não poderá ser desfeita.`)) return;
  const transaction = db.transaction(['materials', 'movements'], 'readwrite');
  const done = transactionDone(transaction);
  transaction.objectStore('materials').delete(id);
  const movementStore = transaction.objectStore('movements');
  const cursorRequest = movementStore.index('material_id').openCursor(IDBKeyRange.only(id));
  cursorRequest.onsuccess = () => {
    const cursor = cursorRequest.result;
    if (cursor) {
      cursor.delete();
      cursor.continue();
    }
  };
  await done;
  await loadItems('Material excluído do aparelho.');
}

function openMove(id) {
  const item = items.find(row => row.id === id);
  $('moveId').value = id;
  $('moveName').textContent = `${item.nome} · Patrimônio ${item.patrimonio} · Saldo atual: ${item.quantidade}`;
  $('moveQty').value = 1;
  $('moveNote').value = '';
  show('moveModal');
}

async function saveMovement(event) {
  event.preventDefault();
  const id = $('moveId').value;
  const quantity = Number($('moveQty').value);
  const type = $('moveType').value;
  const item = items.find(row => row.id === id);
  if (!item || !Number.isSafeInteger(quantity) || quantity <= 0) {
    setStatus('Informe uma quantidade válida.', true);
    return;
  }
  if (type === 'saida' && quantity > Number(item.quantidade)) {
    setStatus('A saída é maior que o saldo disponível.', true);
    return;
  }
  const updated = {
    ...item,
    quantidade: type === 'entrada' ? item.quantidade + quantity : item.quantidade - quantity,
    updated_at: new Date().toISOString()
  };
  const transaction = db.transaction(['materials', 'movements'], 'readwrite');
  const done = transactionDone(transaction);
  transaction.objectStore('materials').put(updated);
  transaction.objectStore('movements').add({
    material_id: id,
    tipo: type,
    quantidade: quantity,
    observacao: $('moveNote').value.trim() || null,
    created_at: updated.updated_at
  });
  await done;
  show('moveModal', false);
  await loadItems('Movimentação salva neste aparelho.');
}

$('newItem').onclick = () => openItem();
$('search').oninput = render;
$('importButton').onclick = () => $('importFile').click();
$('importFile').onchange = async event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  try {
    await importCsv(file);
  } catch (error) {
    setStatus(`Falha na importação: ${error.message}`, true);
  }
};
$('exportData').onclick = async event => {
  event.preventDefault();
  const link = event.currentTarget;
  link.setAttribute('aria-busy', 'true');
  try {
    const csv = createCsv(items);
    const filename = `materiais-${new Date().toISOString().slice(0, 10)}.csv`;
    const result = await saveCsv(csv, filename);
    setStatus(result?.cancelled ? 'Exportação cancelada.' : `${items.length} material(is) exportado(s).`);
  } catch (error) {
    setStatus(`Falha na exportação: ${error.message}`, true);
  } finally {
    link.removeAttribute('aria-busy');
  }
};
$('templateButton').onclick = async () => {
  const template = '\uFEFF' + fields.map(([, label]) => csvCell(label)).join(';') + '\r\n';
  try {
    await saveCsv(template, 'modelo-importacao-materiais.csv');
    setStatus('Modelo CSV pronto para preenchimento.');
  } catch (error) {
    setStatus(`Falha ao salvar o modelo: ${error.message}`, true);
  }
};
$('closeModal').onclick = $('cancelForm').onclick = () => show('modal', false);
$('closeMove').onclick = () => show('moveModal', false);
$('moveForm').onsubmit = saveMovement;
$('foto').onchange = event => {
  photoFile = event.target.files?.[0] || null;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = photoFile ? URL.createObjectURL(photoFile) : null;
  $('preview').src = previewUrl || '';
  show('preview', !!previewUrl);
};
$('itemForm').onsubmit = async event => {
  event.preventDefault();
  $('saveItem').disabled = true;
  try {
    const id = $('itemId').value || crypto.randomUUID();
    const old = items.find(item => item.id === id);
    const patrimonio = $('patrimonio').value.trim();
    const record = {
      id,
      patrimonio,
      patrimonio_key: normalizePatrimony(patrimonio),
      nome: $('nome').value.trim(),
      sala: $('sala').value,
      quantidade: Number($('quantidade').value),
      serie: $('serie').value.trim() || null,
      estado: $('estado').value,
      descricao: $('descricao').value.trim() || null,
      estoque_minimo: Number($('estoqueMinimo').value),
      foto: photoFile || old?.foto || null,
      created_at: old?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    if (!Number.isSafeInteger(record.quantidade) || record.quantidade < 0 ||
        !Number.isSafeInteger(record.estoque_minimo) || record.estoque_minimo < 0) {
      throw new Error('Quantidade e estoque mínimo precisam ser números inteiros não negativos.');
    }
    const transaction = db.transaction('materials', 'readwrite');
    const done = transactionDone(transaction);
    transaction.objectStore('materials').put(record);
    await done;
    show('modal', false);
    await loadItems('Material salvo neste aparelho.');
  } catch (error) {
    setStatus(error.name === 'ConstraintError'
      ? 'Já existe um material com esse número de patrimônio.'
      : `Não foi possível salvar: ${error.message}`, true);
  } finally {
    $('saveItem').disabled = false;
  }
};

async function start() {
  try {
    db = await openDatabase();
    buildFolders();
    await loadItems('Banco local pronto. Os dados não são compartilhados.');
  } catch (error) {
    setStatus(`Não foi possível abrir o armazenamento local: ${error.message}`, true);
  }
}

start();
