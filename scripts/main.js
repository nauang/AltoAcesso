/* Controlador compartilhado da aplicação: guarda de sessão simulada, alternância de perfil,
   delegação de eventos, filtros/CSV, renderização das telas de pedidos e sincronização entre abas.
   Depende dos globais de scripts/storage.js (carregado antes) e expõe helpers globais
   (get, setTextById, createElement, showMessage, enterDemo, profile) consumidos por scripts/forms.js.
   Limitação do escopo front-end: autenticação e notificações são locais ao navegador atual. */
'use strict';

const PUBLIC_PAGES = ['index.html', 'cadastro.html', 'recuperar.html'];
const ZOOM_LIMITS = { MIN: 80, MAX: 120, STEP: 10 };

const page = document.body ? document.body.dataset.page || '' : '';
const isIndex = page === 'index.html';
const siteBase = isIndex ? '' : '../';
let profile = sessionStorage.getItem(STORAGE_KEYS.DEMO_ROLE) === ROLES.DOCTOR
  ? ROLES.DOCTOR
  : ROLES.PATIENT;
let documentZoom = 100;

function get(id) {
  return document.getElementById(id);
}

function setTextById(id, text) {
  const element = get(id);
  if (element) {
    element.textContent = text;
  }
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function isPrivatePage() {
  return !PUBLIC_PAGES.includes(page);
}

/**
 * Exibe notificação não bloqueante na região global aria-live (#global-msg).
 * @param {string} text Mensagem exibida ao usuário.
 * @param {boolean} isError Aplica estilo visual de erro quando true.
 */
function showMessage(text, isError) {
  const box = get('global-msg');
  if (!box) return;
  box.textContent = text;
  box.classList.toggle('error', Boolean(isError));
  box.hidden = false;
}

function clearMessage() {
  const box = get('global-msg');
  if (box) {
    box.hidden = true;
  }
}

/**
 * Abre ou fecha o menu da conta mantendo #account-menu e aria-expanded sincronizados.
 * Usada tanto no clique quanto na tecla Escape para evitar estado ARIA dessincronizado.
 * @param {boolean} isOpen True para exibir o menu, false para ocultar.
 */
function setAccountMenuOpen(isOpen) {
  const menu = get('account-menu');
  const trigger = document.querySelector('[data-action="menu"]');
  if (!menu) return;
  menu.hidden = !isOpen;
  if (trigger) {
    trigger.setAttribute('aria-expanded', String(isOpen));
  }
}

/**
 * Aplica o contrato de visibilidade por perfil (data-show) e atualiza os dados do usuário no cabeçalho.
 */
function setRoleVisibility() {
  const isDoctor = profile === ROLES.DOCTOR;

  // Contrato HTML <-> JS: elementos com data-show="patient" aparecem só ao cidadão;
  // data-show="doctor" e data-show="professional" aparecem exclusivamente ao perfil médico.
  document.querySelectorAll('[data-show]').forEach(function (element) {
    const targetRole = element.dataset.show;
    element.hidden =
      (targetRole === ROLES.DOCTOR && !isDoctor) ||
      (targetRole === ROLES.PATIENT && isDoctor) ||
      (targetRole === 'professional' && !isDoctor);
  });

  const nameEl = get('account-name');
  const roleEl = get('account-role');
  const initialsEl = get('account-initials');

  if (nameEl) {
    nameEl.textContent = isDoctor ? 'Dr. Marcus Vinícius' : 'Antônio Carlos Souza';
  }
  if (roleEl) {
    roleEl.textContent = isDoctor ? 'Cardiologista' : 'Beneficiário';
  }
  if (initialsEl) {
    initialsEl.textContent = isDoctor ? 'DM' : 'AC';
  }
}

/**
 * Atualiza a barra superior (.gov-bar): exibe mensagem institucional em rotas públicas
 * e contador local de pendências (exemplos + solicitações salvas) em rotas autenticadas.
 */
function updateTopBar() {
  const publicText = document.querySelector('[data-bar-public]');
  const privateLink = document.querySelector('[data-bar-private]');
  if (!publicText && !privateLink) return;

  const logged = isPrivatePage() && hasValidDemoSession();
  if (publicText) {
    publicText.hidden = logged;
  }
  if (!privateLink) return;

  privateLink.hidden = !logged;
  if (!logged) return;

  const examples = EXAMPLE_REQUESTS.map(function (item) {
    return exampleRequestById(item.id);
  }).filter(Boolean);
  const requests = examples.concat(localRequests());

  const pendingItems = requests.filter(function (request) {
    if (profile === ROLES.PATIENT) {
      return request.cpf === PATIENT_TEST_CPF && request.status === REQUEST_STATUS.PENDING_DOC;
    }
    return (
      request.status === REQUEST_STATUS.IN_REVIEW ||
      request.status === REQUEST_STATUS.LOCAL_SAVED
    );
  });

  const count = pendingItems.length;
  const textEl = privateLink.querySelector('.gov-notification-text');
  const badgeEl = privateLink.querySelector('.gov-count-badge');

  if (textEl) {
    if (count === 0) {
      textEl.textContent = 'Nenhuma pendência';
    } else if (profile === ROLES.PATIENT) {
      textEl.textContent = count === 1 ? '1 correção pendente' : count + ' correções pendentes';
    } else {
      textEl.textContent = count === 1 ? '1 aguardando análise' : count + ' aguardando análise';
    }
  }

  if (badgeEl) {
    badgeEl.textContent = String(count);
    badgeEl.hidden = count === 0;
  }

  privateLink.classList.toggle('has-pending', count > 0);
  const ariaLabel = count === 0
    ? 'Abrir solicitações. Nenhuma pendência'
    : 'Abrir solicitações. ' +
      count +
      (profile === ROLES.PATIENT ? ' correções pendentes' : ' solicitações aguardando análise');
  privateLink.setAttribute('aria-label', ariaLabel);
}

/**
 * Inicia a sessão demonstrativa para o perfil selecionado e redireciona ao painel.
 * Efeito colateral: grava STORAGE_KEYS.DEMO_ROLE em sessionStorage, STORAGE_KEYS.TOKEN
 * em localStorage e altera window.location.href.
 * @param {'patient'|'doctor'} nextRole Perfil escolhido na tela de login.
 */
function enterDemo(nextRole) {
  if (![ROLES.PATIENT, ROLES.DOCTOR].includes(nextRole)) return;
  profile = nextRole;
  sessionStorage.setItem(STORAGE_KEYS.DEMO_ROLE, profile);
  localStorage.setItem(STORAGE_KEYS.TOKEN, DEMO_JWT);
  window.location.href = siteBase + 'pages/painel.html';
}

/**
 * Encerra a sessão demonstrativa removendo token e credenciais temporárias de sessão,
 * redirecionando o navegador de volta para index.html.
 */
function logout() {
  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  sessionStorage.removeItem(STORAGE_KEYS.DEMO_ROLE);
  sessionStorage.removeItem(STORAGE_KEYS.DOCTOR_NAME);
  sessionStorage.removeItem(STORAGE_KEYS.DOCTOR_CRM);
  window.location.href = siteBase + 'index.html';
}

/**
 * Inicializa a casca comum da página: aplica guarda de rota/perfil, alterna cabeçalho
 * público/privado e configura estados iniciais específicos de painel, renovação e documentos.
 * Efeito colateral: pode redirecionar via window.location.replace() quando sem sessão válida.
 */
function initShell() {
  if (isPrivatePage() && !hasValidDemoSession()) {
    window.location.replace('../index.html');
    return;
  }

  if (page === 'prescricao.html' && profile !== ROLES.DOCTOR) {
    window.location.replace('../pages/painel.html');
    return;
  }

  const logged = isPrivatePage();
  const publicBar = document.querySelector('[data-public]');
  const privateBar = document.querySelector('[data-private]');
  if (publicBar) {
    publicBar.hidden = logged;
  }
  if (privateBar) {
    privateBar.hidden = !logged;
  }

  setRoleVisibility();
  updateTopBar();

  if (page === 'painel.html') {
    const banner = get('guide-banner');
    if (banner) {
      const dismissed = localStorage.getItem(STORAGE_KEYS.GUIDE_DISMISSED) === 'true';
      banner.hidden = profile !== ROLES.PATIENT || dismissed;
    }
  }

  if (page === 'renovacao.html' && profile === ROLES.DOCTOR) {
    const summaryHolder = get('renewal-summary-holder');
    const submitButton = get('renewal-submit');
    if (summaryHolder) {
      summaryHolder.hidden = true;
    }
    if (submitButton) {
      submitButton.disabled = true;
    }
  }

  if (page === 'documentos.html' && profile === ROLES.PATIENT) {
    const auditorCard = document.querySelector('.auditor-card');
    if (auditorCard) {
      auditorCard.hidden = true;
    }
  }
}

/**
 * Ajusta o nível de ampliação do laudo dentro dos limites de ZOOM_LIMITS (80% a 120%).
 * @param {number} delta Incremento ou decremento percentual (+10 ou -10).
 */
function adjustDocumentZoom(delta) {
  const doc = get('medical-document');
  const indicator = get('zoom-indicator');
  if (!doc) return;

  // Atualiza data-zoom para acionar regras tipográficas em em dentro de .document-viewport
  // (em vez de transform: scale), impedindo rolagem horizontal da página em mobile e tablet.
  documentZoom = Math.max(ZOOM_LIMITS.MIN, Math.min(ZOOM_LIMITS.MAX, documentZoom + delta));
  doc.dataset.zoom = String(documentZoom);
  if (indicator) {
    indicator.textContent = documentZoom + '%';
  }
}

function handleDeleteLocalRequest(element) {
  if (!window.confirm('Excluir esta solicitação e seus documentos deste navegador?')) return;
  if (deleteLocalRequest(element.dataset.id)) {
    renderLocalRequests();
    renderLocalOrders();
    showMessage('Solicitação excluída.', false);
  } else {
    showMessage('Não foi possível excluir a solicitação.', true);
  }
}

function handleDeleteLocalDocument(element) {
  if (!window.confirm('Excluir este documento deste navegador?')) return;
  if (deleteLocalDocument(element.dataset.id)) {
    renderLocalDocuments(currentDecisionTarget().id);
    showMessage('Documento excluído.', false);
  } else {
    showMessage('Não foi possível excluir o documento.', true);
  }
}

function clearRequestDateFilters() {
  const startInput = get('request-date-start');
  const endInput = get('request-date-end');
  if (startInput) {
    startInput.value = '';
  }
  if (endInput) {
    endInput.value = '';
  }
  updateDateLimits();
  filterRequests();
}

// Tabela de despacho para delegação centralizada de cliques em [data-action]:
// evita anexar listeners individuais a elementos dinâmicos recriados em tempo de execução.
const ACTION_HANDLERS = {
  menu: function () {
    const menu = get('account-menu');
    if (menu) {
      setAccountMenuOpen(menu.hidden);
    }
  },
  logout: logout,
  guide: function () {
    showMessage('Utilize os cartões para acessar solicitações, renovações e prazos.', false);
  },
  'guide-dismiss': function () {
    localStorage.setItem(STORAGE_KEYS.GUIDE_DISMISSED, 'true');
    const banner = get('guide-banner');
    if (banner) {
      banner.hidden = true;
    }
  },
  'zoom-less': function () {
    adjustDocumentZoom(-ZOOM_LIMITS.STEP);
  },
  'zoom-more': function () {
    adjustDocumentZoom(ZOOM_LIMITS.STEP);
  },
  reminder: function (element) {
    element.textContent = 'Lembrete marcado';
    element.disabled = true;
    showMessage('Lembrete marcado nesta página. Nenhuma notificação foi programada.', false);
  },
  'delete-local-request': handleDeleteLocalRequest,
  'delete-local-document': handleDeleteLocalDocument,
  approve: function () {
    saveDecisionFromPage('approve');
  },
  correct: function () {
    saveDecisionFromPage('correct');
  },
  reject: function () {
    saveDecisionFromPage('reject');
  },
  history: function () {
    showMessage('Confira as datas de retirada mostradas neste cartão.', false);
  },
  csv: exportCSV,
  'request-filter': filterRequests,
  'clear-request-dates': clearRequestDateFilters
};

function eventAction(action, element) {
  const handler = ACTION_HANDLERS[action];
  if (handler) {
    handler(element);
  }
}

/**
 * Converte uma data ISO ou YYYY-MM-DD para chave lexicográfica YYYY-MM-DD,
 * permitindo comparações inclusivas de intervalo sem biblioteca externa.
 * @param {string} value Data de entrada.
 * @returns {string} Data formatada em YYYY-MM-DD ou string vazia se inválida.
 */
function requestDateKey(value) {
  if (typeof value !== 'string') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function updateDateLimits() {
  const startInput = get('request-date-start');
  const endInput = get('request-date-end');
  if (!startInput || !endInput) return;

  startInput.max = endInput.value || '';
  endInput.min = startInput.value || '';
}

/**
 * Filtra as linhas de #requests-tbody combinando perfil ativo, texto/CPF, status e período.
 * Bloqueia a exibição quando a data inicial é posterior à data final e atualiza o estado vazio.
 */
function filterRequests() {
  const queryEl = get('request-query');
  const statusEl = get('request-status');
  const startEl = get('request-date-start');
  const endEl = get('request-date-end');

  const query = (queryEl ? queryEl.value : '').toLowerCase().trim();
  const status = statusEl ? statusEl.value : REQUEST_STATUS.ALL;
  const start = startEl ? startEl.value : '';
  const end = endEl ? endEl.value : '';
  const invalidDates = Boolean(start && end && start > end);

  const errorEl = get('request-date-error');
  if (errorEl) {
    errorEl.hidden = !invalidDates;
  }

  let visibleCount = 0;
  document.querySelectorAll('#requests-tbody tr').forEach(function (row) {
    const inRole = profile !== ROLES.PATIENT || row.dataset.cpf === PATIENT_TEST_CPF;
    const inSearch =
      (row.dataset.name || '').includes(query) ||
      (row.dataset.cpf || '').includes(query);
    const inStatus = status === REQUEST_STATUS.ALL || row.dataset.status === status;
    const rowDate = row.dataset.date || '';
    const inDate =
      (!start || (rowDate && rowDate >= start)) &&
      (!end || (rowDate && rowDate <= end));

    row.hidden = Boolean(invalidDates || !(inRole && inSearch && inStatus && inDate));
    if (!row.hidden) {
      visibleCount++;
    }
  });

  const emptyState = get('requests-empty');
  if (emptyState) {
    emptyState.hidden = visibleCount > 0 || invalidDates;
  }
}

/**
 * Gera e dispara o download de solicitacoes.csv contendo apenas as linhas atualmente visíveis
 * na tabela após a aplicação dos filtros.
 */
function exportCSV() {
  const rows = [['Paciente', 'CPF', 'Data da Solicitação', 'Status']];

  document.querySelectorAll('#requests-tbody tr').forEach(function (row) {
    if (row.hidden) return;
    const nameEl = row.querySelector('[data-show="professional"]');
    const patientName = nameEl ? nameEl.textContent.trim() : '';
    const cpfValue = row.dataset.cpf || '';
    const formattedDate = formatLocalDate(row.dataset.date || '');
    const statusValue = row.dataset.status || '';
    rows.push([patientName, cpfValue, formattedDate, statusValue]);
  });

  // Prefixo BOM (\uFEFF) garante leitura correta de acentos UTF-8 no Excel em Windows,
  // e o separador ';' segue o padrão regional de planilhas em PT-BR.
  const csvContent = '\uFEFF' + rows.map(function (row) {
    return row.map(function (cell) {
      return '"' + String(cell).replace(/"/g, '""') + '"';
    }).join(';');
  }).join('\n');

  const downloadLink = document.createElement('a');
  downloadLink.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvContent);
  downloadLink.download = 'solicitacoes.csv';
  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();

  showMessage('Arquivo CSV gerado com os registros visíveis na tabela.', false);
}

function statusClass(status) {
  if (status === REQUEST_STATUS.APPROVED) return 'status-success';
  if (status === REQUEST_STATUS.REJECTED || status === REQUEST_STATUS.PENDING_DOC) {
    return 'status-danger';
  }
  if (status === REQUEST_STATUS.IN_REVIEW) return 'status-warning';
  return 'status-info';
}

function formatLocalDate(iso) {
  const dateKey = requestDateKey(iso);
  if (!dateKey) return '';
  const parts = dateKey.split('-');
  return parts[2] + '/' + parts[1] + '/' + parts[0];
}

/**
 * Sincroniza as 6 linhas estáticas de exemplo (tr[data-sample-id]) em solicitacoes.html
 * com as decisões mais recentes salvas no navegador e reaplica os filtros ativos.
 */
function renderExampleDecisions() {
  document.querySelectorAll('tr[data-sample-id]').forEach(function (row) {
    const request = exampleRequestById(row.dataset.sampleId);
    if (!request) return;

    row.dataset.status = request.status;
    row.dataset.date = requestDateKey(request.date);
    row.dataset.cpf = request.cpf;
    row.dataset.name = request.name.toLowerCase();

    const medicineEl = row.querySelector('[data-show="patient"]');
    if (medicineEl) {
      medicineEl.textContent = request.med;
    }

    const statusLabel = row.querySelector('.status');
    if (statusLabel) {
      statusLabel.className = 'status ' + statusClass(request.status);
      statusLabel.textContent = request.status;

      let noteEl = row.querySelector('.review-note');
      if (!noteEl) {
        noteEl = createElement('small', 'review-note');
        statusLabel.parentElement.appendChild(noteEl);
      }
      noteEl.textContent = request.review && request.review.reason ? request.review.reason : '';
      noteEl.hidden = !noteEl.textContent;
    }
  });

  if (page === 'solicitacoes.html') {
    filterRequests();
  }
}

/**
 * Reconstrói as linhas criadas localmente (tr[data-local-id]) no topo de #requests-tbody,
 * preservando os exemplos estáticos abaixo e reaplicando visibilidade por perfil e filtros.
 */
function renderLocalRequests() {
  const tbody = get('requests-tbody');
  if (!tbody) return;

  tbody.querySelectorAll('tr[data-local-id]').forEach(function (row) {
    row.remove();
  });

  localRequests().slice().reverse().forEach(function (request) {
    const tr = document.createElement('tr');
    tr.dataset.localId = request.id;
    tr.dataset.cpf = request.cpf;
    tr.dataset.name = request.name.toLowerCase();
    tr.dataset.status = request.status;
    tr.dataset.date = requestDateKey(request.date);

    const nameCell = document.createElement('td');
    const professionalName = createElement('strong', '', request.name);
    professionalName.dataset.show = 'professional';
    const patientMedicine = createElement('strong', '', request.med);
    patientMedicine.dataset.show = 'patient';
    nameCell.appendChild(professionalName);
    nameCell.appendChild(patientMedicine);
    tr.appendChild(nameCell);

    const cpfCell = createElement('td', '', request.cpf);
    cpfCell.dataset.show = 'professional';
    tr.appendChild(cpfCell);
    tr.appendChild(createElement('td', '', formatLocalDate(request.date)));

    const statusCell = document.createElement('td');
    statusCell.appendChild(createElement('span', 'status ' + statusClass(request.status), request.status));
    if (request.review && request.review.reason) {
      statusCell.appendChild(createElement('small', 'review-note', request.review.reason));
    }
    tr.appendChild(statusCell);

    const actionsCell = document.createElement('td');
    const openLink = createElement('a', 'button button-primary', 'Ver documentos');
    openLink.href = 'documentos.html?id=' + encodeURIComponent(request.id);
    actionsCell.appendChild(openLink);

    const removeButton = createElement('button', 'button button-ghost small-btn', 'Excluir');
    removeButton.type = 'button';
    removeButton.dataset.action = 'delete-local-request';
    removeButton.dataset.id = request.id;
    actionsCell.appendChild(removeButton);

    tr.appendChild(actionsCell);
    tbody.prepend(tr);
  });

  setRoleVisibility();
  filterRequests();
}

function orderDotClass(status, isLocal) {
  if (isLocal) return 'dot blue';
  if (status === REQUEST_STATUS.PENDING_DOC) return 'dot orange';
  if (status === REQUEST_STATUS.IN_REVIEW) return 'dot yellow';
  return 'dot blue';
}

/**
 * Monta um cartão .order compartilhado entre solicitações de exemplo e solicitações locais no painel.
 * @param {Object} request Registro da solicitação.
 * @param {Object} options Metadados visuais (sampleId, isLocal, subtitle, buttonVariant, buttonLabel, href).
 * @returns {HTMLDivElement} Elemento pronto para inserção no DOM.
 */
function createOrderCard(request, options) {
  const row = createElement('div', 'order');
  if (options.sampleId) {
    row.dataset.sampleId = options.sampleId;
  }

  row.appendChild(createElement('i', orderDotClass(request.status, options.isLocal)));

  const details = createElement('div');
  details.appendChild(createElement('strong', '', request.med));
  details.appendChild(createElement('small', '', options.subtitle));

  if (request.review && request.review.reason) {
    details.appendChild(createElement('small', 'review-note', request.review.reason));
  }
  row.appendChild(details);

  row.appendChild(createElement('span', 'status ' + statusClass(request.status), request.status));

  const actionLink = createElement('a', 'button ' + options.buttonVariant, options.buttonLabel);
  actionLink.href = options.href;
  row.appendChild(actionLink);

  return row;
}

/**
 * Renderiza os cartões de acompanhamento das solicitações de exemplo no painel,
 * restringindo a visualização do cidadão apenas ao próprio CPF (PATIENT_TEST_CPF).
 */
function renderExampleOrders() {
  const section = document.querySelector('.orders');
  if (!section) return;

  section.querySelectorAll('.order[data-sample-id]').forEach(function (row) {
    row.remove();
  });

  EXAMPLE_REQUESTS.forEach(function (example) {
    const request = exampleRequestById(example.id);
    if (!request) return;
    if (profile === ROLES.PATIENT && request.cpf !== PATIENT_TEST_CPF) return;

    const isPending = request.status === REQUEST_STATUS.PENDING_DOC;
    const doctorSuffix = profile === ROLES.DOCTOR ? ' • ' + request.name : '';
    const card = createOrderCard(request, {
      sampleId: request.id,
      isLocal: false,
      subtitle: 'Protocolo: ' + request.id + ' • ' + formatLocalDate(request.date) + doctorSuffix,
      buttonVariant: isPending ? 'button-warning' : 'button-ghost',
      buttonLabel: isPending ? 'Ver pendência' : 'Ver detalhes',
      href: 'documentos.html?sample=' + encodeURIComponent(request.id)
    });
    section.appendChild(card);
  });
}

/**
 * Renderiza os cartões das solicitações criadas no navegador dentro de #local-orders.
 */
function renderLocalOrders() {
  const box = get('local-orders');
  if (!box) return;

  box.replaceChildren();
  localRequests()
    .filter(function (request) {
      return profile === ROLES.DOCTOR || request.cpf === PATIENT_TEST_CPF;
    })
    .forEach(function (request) {
      const doctorSuffix = profile === ROLES.DOCTOR ? ' • ' + request.name : '';
      const card = createOrderCard(request, {
        isLocal: true,
        subtitle: request.id + ' • Salva em ' + formatLocalDate(request.date) + doctorSuffix,
        buttonVariant: 'button-ghost',
        buttonLabel: 'Ver documentos',
        href: 'documentos.html?id=' + encodeURIComponent(request.id)
      });
      box.appendChild(card);
    });
}

/**
 * Lista os anexos salvos para uma solicitação em #saved-documents-list,
 * oferecendo download, pré-visualização sob demanda (para imagens) e exclusão.
 * @param {string} requestId Identificador da solicitação em foco.
 */
function renderLocalDocuments(requestId) {
  const list = get('saved-documents-list');
  if (!list) return;

  list.replaceChildren();
  const savedDocuments = localDocuments().filter(function (doc) {
    return doc.requestId === requestId;
  });

  if (!savedDocuments.length) {
    list.appendChild(createElement('p', '', 'Nenhum documento anexado.'));
  }

  savedDocuments.forEach(function (doc) {
    if (!DOCUMENT_DATA_URL_REGEX.test(doc.data)) return;

    const row = createElement('div', 'stored-document-row');
    row.appendChild(createElement('strong', '', doc.name));
    row.appendChild(createElement('small', '', Math.ceil(doc.size / 1024) + ' KB'));

    const downloadLink = createElement('a', 'button button-secondary', 'Baixar');
    downloadLink.href = doc.data;
    downloadLink.download = doc.name;
    row.appendChild(downloadLink);

    if (doc.type.startsWith('image/')) {
      const image = createElement('img', 'stored-document-preview');
      image.src = doc.data;
      image.alt = doc.name;
      image.hidden = true;

      const previewButton = createElement('button', 'button button-ghost', 'Visualizar');
      previewButton.type = 'button';
      previewButton.addEventListener('click', function () {
        image.hidden = !image.hidden;
        previewButton.textContent = image.hidden ? 'Visualizar' : 'Ocultar';
      });

      row.appendChild(previewButton);
      row.appendChild(image);
    }

    const removeButton = createElement('button', 'button button-ghost', 'Excluir');
    removeButton.type = 'button';
    removeButton.dataset.action = 'delete-local-document';
    removeButton.dataset.id = doc.id;
    row.appendChild(removeButton);

    list.appendChild(row);
  });
}

/**
 * Resolve o alvo da rota documentos.html a partir da query string (?id= para local, ?sample= para exemplo).
 * Quando nenhum parâmetro é fornecido, assume EX-2 (pedido padrão do paciente de demonstração).
 * @returns {{ id: string, kind: 'local'|'sample' }} Identificador e origem do registro.
 */
function currentDecisionTarget() {
  const params = new URLSearchParams(location.search);
  const localId = params.get('id');
  const sampleId = params.get('sample');
  if (localId) {
    return { id: localId, kind: 'local' };
  }
  return { id: sampleId || 'EX-2', kind: 'sample' };
}

function currentRequest() {
  const target = currentDecisionTarget();
  return requestForDecision(target.id, target.kind);
}

/**
 * Preenche o cartão lateral de detalhes, o laudo de referência e o painel de auditoria
 * com os dados atuais da solicitação carregada em documentos.html.
 * @param {Object|null} request Registro resolvido da solicitação.
 */
function updateDecisionDetails(request) {
  if (!request) return;

  const fullName = request.name || '';
  const initials = fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(function (word) { return word[0] || ''; })
    .join('')
    .toUpperCase();

  setTextById('detail-patient-name', fullName);
  setTextById('detail-patient-initials', initials);
  setTextById('detail-patient-extra', 'CPF: ' + request.cpf);
  setTextById('detail-protocol', request.id);
  setTextById('detail-medication', request.med);
  setTextById('detail-unit', '—');
  setTextById('saved-request-status', request.status);

  const summaryText = 'Status: ' + request.status +
    (request.review && request.review.reason ? ' — ' + request.review.reason : '');
  setTextById('detail-status-summary', summaryText);

  setTextById('model-name', fullName);
  setTextById('model-cpf', request.cpf);
  setTextById('model-med', request.med);
  setTextById('model-sus', 'Não informado');
  setTextById('model-dose', 'Conforme orientação médica');
  setTextById('model-duration', 'Não informado');
  setTextById('decision-current-status', 'Status atual: ' + request.status);

  const reasonEl = get('review-reason');
  const dateEl = get('review-date');
  const hasReason = Boolean(request.review && request.review.reason);
  const hasReviewedAt = Boolean(request.review && request.review.reviewedAt);

  if (reasonEl) {
    reasonEl.hidden = !hasReason;
    reasonEl.textContent = hasReason ? 'Observação: ' + request.review.reason : '';
  }

  if (dateEl) {
    dateEl.hidden = !hasReviewedAt;
    dateEl.textContent = hasReviewedAt
      ? 'Última atualização: ' + formatLocalDate(request.review.reviewedAt)
      : '';
  }

  const feedbackEl = get('decision-result');
  if (feedbackEl) {
    feedbackEl.hidden = true;
  }
}

/**
 * Processa a decisão médica (aprovar, solicitar correção ou recusar) em documentos.html,
 * exigindo justificativa textual para correção e recusa antes de persistir no storage.
 * @param {'approve'|'correct'|'reject'} action Ação disparada pelos botões de auditoria.
 */
function saveDecisionFromPage(action) {
  if (page !== 'documentos.html' || profile !== ROLES.DOCTOR) return;

  const target = currentDecisionTarget();
  const request = currentRequest();
  if (!request) {
    showMessage('Solicitação não encontrada.', true);
    return;
  }

  const statusByAction = {
    approve: REQUEST_STATUS.APPROVED,
    correct: REQUEST_STATUS.PENDING_DOC,
    reject: REQUEST_STATUS.REJECTED
  };
  const nextStatus = statusByAction[action];
  if (!nextStatus) return;

  const reasonField = get('decision-text');
  const reason = (reasonField ? reasonField.value : '').trim();
  if ((action === 'correct' || action === 'reject') && !reason) {
    showMessage('Informe a justificativa antes de solicitar correção ou recusar.', true);
    if (reasonField) {
      reasonField.focus();
    }
    return;
  }

  if (!window.confirm('Confirmar a alteração para "' + nextStatus + '" nesta solicitação?')) {
    return;
  }

  const saved = saveRequestDecision(target.id, target.kind, nextStatus, reason);
  if (!saved) {
    showMessage('Não foi possível salvar a decisão no navegador.', true);
    return;
  }

  if (reasonField) {
    reasonField.value = '';
  }

  const updatedRequest = currentRequest();
  if (updatedRequest) {
    updateDecisionDetails(updatedRequest);
  }

  const feedbackEl = get('decision-result');
  if (feedbackEl) {
    feedbackEl.textContent = 'Solicitação atualizada: ' + nextStatus + '.';
    feedbackEl.hidden = false;
  }
  showMessage('Status salvo com sucesso.', false);
}

/**
 * Inicializa a página documentos.html: impede que o cidadão abra solicitações de outros CPFs,
 * alterna o visualizador para modo local quando ?id= está presente e vincula o envio complementar.
 */
function initLocalDocuments() {
  const panel = get('saved-request');
  if (!panel) return;

  const target = currentDecisionTarget();
  const request = currentRequest();
  if (!request) {
    showMessage('Solicitação não encontrada.', true);
    const auditorCard = document.querySelector('.auditor-card');
    if (auditorCard) {
      auditorCard.hidden = true;
    }
    return;
  }

  if (profile === ROLES.PATIENT && request.cpf !== PATIENT_TEST_CPF) {
    window.location.replace('solicitacoes.html');
    return;
  }

  updateDecisionDetails(request);

  if (target.kind === 'local') {
    document.body.classList.add('has-local-request');
    const originalDocument = get('medical-document');
    if (originalDocument) {
      originalDocument.hidden = true;
    }
    const zoomControls = document.querySelector('.document-heading > div');
    if (zoomControls) {
      zoomControls.hidden = true;
    }
  }

  panel.hidden = false;
  setTextById('saved-request-title', 'Solicitação ' + request.id);
  setTextById('saved-request-patient', request.name);
  setTextById('saved-request-medicine', request.med);
  setTextById('saved-request-date', formatLocalDate(request.date));
  renderLocalDocuments(request.id);

  const uploadForm = get('add-local-document');
  if (!uploadForm) return;

  uploadForm.addEventListener('submit', function (event) {
    event.preventDefault();
    const fileInput = get('add-document-file');
    const file = fileInput && fileInput.files ? fileInput.files[0] : null;

    readLocalFile(file, request.id, function (documentRecord, errorMessage) {
      const resultEl = get('saved-document-feedback');
      if (!resultEl) return;

      if (errorMessage) {
        resultEl.textContent = errorMessage;
        resultEl.classList.add('error');
        resultEl.hidden = false;
        return;
      }

      if (!saveLocalDocument(documentRecord)) {
        resultEl.textContent = 'Sem espaço no navegador para armazenar o documento.';
        resultEl.classList.add('error');
        resultEl.hidden = false;
        return;
      }

      let message = 'Documento salvo no navegador.';
      const latestRequest = currentRequest();
      if (latestRequest && latestRequest.status === REQUEST_STATUS.PENDING_DOC) {
        if (resubmitRequest(request.id, target.kind)) {
          message = 'Documento salvo. Solicitação retornou para Em Análise.';
          const refreshedRequest = currentRequest();
          if (refreshedRequest) {
            updateDecisionDetails(refreshedRequest);
          }
        }
      }

      resultEl.textContent = message;
      resultEl.classList.remove('error');
      resultEl.hidden = false;
      if (fileInput) {
        fileInput.value = '';
      }
      renderLocalDocuments(request.id);
    });
  });
}

/**
 * Re-renderiza barra superior e listas/detalhes da página ativa após mudanças no Web Storage,
 * mantendo médico e cidadão sincronizados no mesmo navegador sem back-end.
 */
function refreshRequestScreens() {
  updateTopBar();

  if (page === 'solicitacoes.html') {
    renderExampleDecisions();
    renderLocalRequests();
  }

  if (page === 'painel.html') {
    renderExampleOrders();
    renderLocalOrders();
  }

  if (page === 'documentos.html') {
    const request = currentRequest();
    if (request && (profile === ROLES.DOCTOR || request.cpf === PATIENT_TEST_CPF)) {
      updateDecisionDetails(request);
      renderLocalDocuments(request.id);
    }
  }
}

document.addEventListener('click', function (event) {
  const button = event.target.closest('[data-action]');
  if (button) {
    eventAction(button.dataset.action, button);
  }
});

// Ao fechar o menu via Escape, reutiliza setAccountMenuOpen(false) para restaurar aria-expanded="false".
document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape') {
    setAccountMenuOpen(false);
    clearMessage();
  }
});

initShell();

if (page === 'solicitacoes.html') {
  const queryInput = get('request-query');
  const statusSelect = get('request-status');
  const startInput = get('request-date-start');
  const endInput = get('request-date-end');

  if (queryInput) {
    queryInput.addEventListener('input', filterRequests);
  }
  if (statusSelect) {
    statusSelect.addEventListener('change', filterRequests);
  }

  function handleDateChange() {
    updateDateLimits();
    filterRequests();
  }

  [startInput, endInput].forEach(function (input) {
    if (!input) return;
    input.addEventListener('input', handleDateChange);
    input.addEventListener('change', handleDateChange);
  });

  updateDateLimits();
  filterRequests();
  renderExampleDecisions();
  renderLocalRequests();
}

if (page === 'painel.html') {
  renderExampleOrders();
  renderLocalOrders();
}

if (page === 'documentos.html') {
  initLocalDocuments();
}

// Sincronização multiaba sem back-end:
// - REQUESTS_UPDATED_EVENT: atualiza a aba atual imediatamente após escrita local;
// - storage: atualiza outras abas abertas quando as chaves monitoradas mudam;
// - pageshow (bfcache) e focus: revalidam o estado ao voltar pelo histórico ou alternar de aba.
document.addEventListener(REQUESTS_UPDATED_EVENT, refreshRequestScreens);

window.addEventListener('storage', function (event) {
  const watchedKeys = [
    STORAGE_KEYS.REQUESTS,
    STORAGE_KEYS.DOCUMENTS,
    STORAGE_KEYS.EXAMPLE_DECISIONS
  ];
  if (watchedKeys.includes(event.key) || event.key === null) {
    refreshRequestScreens();
  }
});

window.addEventListener('pageshow', function (event) {
  if (event.persisted) {
    refreshRequestScreens();
  }
});

window.addEventListener('focus', refreshRequestScreens);