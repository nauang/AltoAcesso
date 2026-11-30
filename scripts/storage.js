/* Camada central de constantes de domínio, sessão demonstrativa e persistência local
   via Web Storage API (localStorage e sessionStorage).
   Não depende de outros scripts; deve ser carregado primeiro para expor globais
   consumidos por main.js, forms.js e prescricao-pdf.js.
   Limitação do escopo 100% front-end: os dados existem apenas no navegador atual. */
'use strict';

const STORAGE_KEYS = {
  TOKEN: 'token',
  DEMO_ROLE: 'altoacesso-demo-role',
  DOCTOR_NAME: 'altoacesso-doctor-name',
  DOCTOR_CRM: 'altoacesso-doctor-crm',
  GUIDE_DISMISSED: 'altoacesso-guide-dismissed',
  REQUESTS: 'altoacesso-solicitacoes-v1',
  DOCUMENTS: 'altoacesso-documentos-v1',
  EXAMPLE_DECISIONS: 'altoacesso-decisoes-exemplo-v1',
  PRESCRIPTION_DRAFT: 'altoacesso-rascunho-prescricao-v1'
};

const ROLES = {
  PATIENT: 'patient',
  DOCTOR: 'doctor'
};

const REQUEST_STATUS = {
  ALL: 'Todos os Status',
  LOCAL_SAVED: 'Salva no navegador',
  IN_REVIEW: 'Em Análise',
  PENDING_DOC: 'Pendente de Documento',
  APPROVED: 'Aprovado',
  REJECTED: 'Recusado'
};

const DECISION_STATUSES = [
  REQUEST_STATUS.APPROVED,
  REQUEST_STATUS.PENDING_DOC,
  REQUEST_STATUS.REJECTED
];

const DEMO_JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MTIzLCJuYW1lIjoiRW5nLiBDb21wdXRhXHUwMGU3XHUwMGUzbyIsInJvbGUiOiJKV1QiLCJpYXQiOjE3NTk5ODEzMTcsImV4cCI6MTc1OTk4NDkxN30.b1KfcSFInRwYnvRA0Ae5jYuL59KZmCsufPgISNGq0X0';
const PATIENT_TEST_CPF = '987.654.321-11';

// Limite de 750 KB por anexo porque a codificação Base64 aumenta o tamanho em ~33%
// e a cota total do localStorage gira em torno de 5 MB por origem.
const MAX_DOCUMENT_BYTES = 750 * 1024;
const ALLOWED_DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const DOCUMENT_EXT_REGEX = /\.(pdf|png|jpe?g)$/i;
const DOCUMENT_DATA_URL_REGEX = /^data:(application\/pdf|image\/png|image\/jpeg);base64,/i;
const SIGNATURE_DATA_URL_REGEX = /^data:image\/(png|jpeg);base64,/i;
const REQUESTS_UPDATED_EVENT = 'altoacesso-requests-updated';

const DEMO_PATIENTS = [
  {
    name: 'Antônio Carlos Souza',
    cpf: '987.654.321-11',
    birth: '14/08/1957',
    med: 'Espironolactona 100mg',
    next: '28/03/2026'
  },
  {
    name: 'Maria das Dores Silva',
    cpf: '123.456.789-00',
    birth: '02/11/1962',
    med: 'Adalimumabe 40mg',
    next: '12/04/2026'
  },
  {
    name: 'Francisca Neves Lima',
    cpf: '456.789.123-22',
    birth: '19/05/1954',
    med: 'Rituximabe 500mg',
    next: '15/04/2026'
  },
  {
    name: 'José Ribamar Ferreira',
    cpf: '321.654.987-33',
    birth: '23/01/1949',
    med: 'Etanercepte 50mg',
    next: '19/04/2026'
  }
];

const EXAMPLE_REQUESTS = [
  {
    id: 'EX-1',
    name: 'Maria das Dores Silva',
    cpf: '123.456.789-00',
    med: 'Adalimumabe 40mg',
    date: '2026-03-24',
    status: REQUEST_STATUS.IN_REVIEW
  },
  {
    id: 'EX-2',
    name: 'Antônio Carlos Souza',
    cpf: '987.654.321-11',
    med: 'Espironolactona 100mg',
    date: '2026-03-22',
    status: REQUEST_STATUS.APPROVED
  },
  {
    id: 'EX-3',
    name: 'Francisca Neves Lima',
    cpf: '456.789.123-22',
    med: 'Rituximabe 500mg',
    date: '2026-03-20',
    status: REQUEST_STATUS.PENDING_DOC
  },
  {
    id: 'EX-4',
    name: 'José Ribamar Ferreira',
    cpf: '321.654.987-33',
    med: 'Etanercepte 50mg',
    date: '2026-03-19',
    status: REQUEST_STATUS.APPROVED
  },
  {
    id: 'EX-5',
    name: 'Geraldo Alencar Melo',
    cpf: '789.123.456-44',
    med: 'Metotrexato 25mg',
    date: '2026-03-18',
    status: REQUEST_STATUS.IN_REVIEW
  },
  {
    id: 'EX-6',
    name: 'Tereza Costa Mendes',
    cpf: '654.321.789-55',
    med: 'Insulina Glargina 100 UI/ml',
    date: '2026-03-15',
    status: REQUEST_STATUS.APPROVED
  }
];

/**
 * Lê e desserializa um valor JSON do localStorage com proteção contra dados corrompidos.
 * @param {string} key Chave em STORAGE_KEYS.
 * @param {*} fallback Valor retornado quando a chave não existe ou o JSON é inválido.
 * @returns {*} Objeto/lista desserializado ou o valor de fallback.
 */
function readStorageJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch (error) {
    console.warn('[AltoAcesso] Falha ao ler dados locais (' + key + '):', error);
    return fallback;
  }
}

/**
 * Serializa e grava um valor JSON no localStorage, capturando erros de cota ou restrição.
 * @param {string} key Chave em STORAGE_KEYS.
 * @param {*} value Dado serializável em JSON.
 * @returns {boolean} True quando a gravação foi concluída com sucesso.
 */
function writeStorageJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn('[AltoAcesso] Falha ao gravar dados locais (' + key + '):', error);
    return false;
  }
}

/**
 * Valida se há uma sessão demonstrativa ativa e estruturalmente íntegra.
 * Compartilhada por main.js e prescricao-pdf.js para manter o mesmo critério de acesso.
 * @returns {boolean} True quando o token de demonstração e o perfil em sessão são válidos.
 */
function hasValidDemoSession() {
  // Conferência estritamente didática/simulada: sem back-end, não há verificação criptográfica
  // de assinatura JWT nem controle real de permissões.
  const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
  const currentRole = sessionStorage.getItem(STORAGE_KEYS.DEMO_ROLE);
  const validRoles = [ROLES.PATIENT, ROLES.DOCTOR];

  if (token !== DEMO_JWT || !validRoles.includes(currentRole)) {
    return false;
  }

  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    JSON.parse(atob(parts[0].replace(/-/g, '+').replace(/_/g, '/')));
    JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return true;
  } catch (error) {
    console.warn('[AltoAcesso] Token demonstrativo inválido:', error);
    return false;
  }
}

function storedList(key) {
  const value = readStorageJson(key, []);
  return Array.isArray(value) ? value : [];
}

function localRequests() {
  return storedList(STORAGE_KEYS.REQUESTS);
}

function localDocuments() {
  return storedList(STORAGE_KEYS.DOCUMENTS);
}

// O evento nativo 'storage' só dispara em OUTRAS abas da mesma origem; este evento
// customizado garante que a própria aba atualize contadores e listas imediatamente.
function notifyRequestChange() {
  document.dispatchEvent(new Event(REQUESTS_UPDATED_EVENT));
}

function localRequestById(id) {
  return localRequests().find(function (request) {
    return request.id === id;
  });
}

/**
 * Insere uma nova solicitação no topo da lista local e notifica a aba atual.
 * Efeito colateral: grava em STORAGE_KEYS.REQUESTS e dispara REQUESTS_UPDATED_EVENT.
 * @param {Object} request Registro da solicitação criada no formulário de renovação.
 * @returns {boolean} True se gravado com sucesso.
 */
function saveLocalRequest(request) {
  const all = localRequests();
  all.unshift(request);
  if (!writeStorageJson(STORAGE_KEYS.REQUESTS, all)) {
    return false;
  }
  notifyRequestChange();
  return true;
}

/**
 * Grava um documento codificado em Base64 na lista local e notifica a aba atual.
 * Efeito colateral: grava em STORAGE_KEYS.DOCUMENTS e dispara REQUESTS_UPDATED_EVENT.
 * @param {Object} documentRecord Metadados e Data URL do anexo.
 * @returns {boolean} True se gravado com sucesso.
 */
function saveLocalDocument(documentRecord) {
  const all = localDocuments();
  all.unshift(documentRecord);
  if (!writeStorageJson(STORAGE_KEYS.DOCUMENTS, all)) {
    return false;
  }
  notifyRequestChange();
  return true;
}

/**
 * Remove um único anexo pelo identificador e notifica a aba atual.
 * Efeito colateral: atualiza STORAGE_KEYS.DOCUMENTS e dispara REQUESTS_UPDATED_EVENT.
 * @param {string} id Identificador único do documento salvo.
 * @returns {boolean} True se a remoção foi persistida.
 */
function deleteLocalDocument(id) {
  const remaining = localDocuments().filter(function (doc) {
    return doc.id !== id;
  });
  if (!writeStorageJson(STORAGE_KEYS.DOCUMENTS, remaining)) {
    return false;
  }
  notifyRequestChange();
  return true;
}

/**
 * Remove uma solicitação local e todos os anexos vinculados a ela de forma atômica.
 * Efeito colateral: atualiza STORAGE_KEYS.DOCUMENTS e STORAGE_KEYS.REQUESTS e dispara evento.
 * @param {string} id Identificador da solicitação local.
 * @returns {boolean} True se ambos os conjuntos foram atualizados sem falha.
 */
function deleteLocalRequest(id) {
  // Captura o estado bruto anterior para permitir rollback caso a segunda gravação falhe,
  // evitando documentos órfãos ou exclusão parcial no localStorage.
  const previousRequests = localStorage.getItem(STORAGE_KEYS.REQUESTS);
  const previousDocuments = localStorage.getItem(STORAGE_KEYS.DOCUMENTS);

  const remainingDocuments = localDocuments().filter(function (doc) {
    return doc.requestId !== id;
  });
  const remainingRequests = localRequests().filter(function (req) {
    return req.id !== id;
  });

  const savedDocuments = writeStorageJson(STORAGE_KEYS.DOCUMENTS, remainingDocuments);
  const savedRequests = savedDocuments && writeStorageJson(STORAGE_KEYS.REQUESTS, remainingRequests);

  if (!savedRequests) {
    try {
      if (previousRequests !== null) {
        localStorage.setItem(STORAGE_KEYS.REQUESTS, previousRequests);
      }
      if (previousDocuments !== null) {
        localStorage.setItem(STORAGE_KEYS.DOCUMENTS, previousDocuments);
      }
    } catch (restoreError) {
      console.warn('[AltoAcesso] Falha ao restaurar dados após erro de exclusão:', restoreError);
    }
    return false;
  }

  notifyRequestChange();
  return true;
}

function newLocalId() {
  const timestamp = Date.now().toString(36);
  const randomSuffix = Math.floor(Math.random() * 100000).toString(36);
  return 'LOCAL-' + timestamp + '-' + randomSuffix;
}

/**
 * Valida presença, tipo MIME/extensão e tamanho máximo de um arquivo de anexo.
 * @param {File|null} file Arquivo selecionado no input.
 * @returns {string} Mensagem de erro em português ou string vazia quando válido.
 */
function localFileError(file) {
  if (!file) {
    return 'Selecione um arquivo.';
  }
  if (!ALLOWED_DOCUMENT_TYPES.includes(file.type) || !DOCUMENT_EXT_REGEX.test(file.name)) {
    return 'Selecione um arquivo PDF, JPG ou PNG.';
  }
  if (!file.size || file.size > MAX_DOCUMENT_BYTES) {
    return 'O arquivo deve ter até 750 KB.';
  }
  return '';
}

/**
 * Valida e converte um arquivo para Data URL (Base64) pronta para persistência local.
 * @param {File|null} file Arquivo selecionado pelo usuário.
 * @param {string} requestId Identificador da solicitação à qual o anexo pertence.
 * @param {function(Object|null, string|null): void} done Callback chamado com (registro, erro).
 */
function readLocalFile(file, requestId, done) {
  const invalidMessage = localFileError(file);
  if (invalidMessage) {
    done(null, invalidMessage);
    return;
  }

  const reader = new FileReader();
  reader.addEventListener('load', function () {
    if (typeof reader.result !== 'string' || !DOCUMENT_DATA_URL_REGEX.test(reader.result)) {
      done(null, 'Não foi possível ler o arquivo selecionado.');
      return;
    }

    done({
      id: newLocalId(),
      requestId: requestId,
      name: file.name,
      type: file.type,
      size: file.size,
      data: reader.result,
      createdAt: new Date().toISOString()
    }, null);
  });

  reader.addEventListener('error', function () {
    done(null, 'O arquivo não pôde ser lido.');
  });

  reader.readAsDataURL(file);
}

/**
 * Persiste uma solicitação de renovação junto com seu anexo opcional.
 * Efeito colateral: grava o anexo antes da solicitação e desfaz o anexo se faltar cota
 * ao salvar a solicitação, preservando consistência entre as duas chaves.
 * @param {Object} request Registro da solicitação.
 * @param {File|null} file Anexo opcional selecionado no formulário.
 * @param {function(boolean, string): void} done Callback chamado com (sucesso, mensagem).
 */
function saveLocalRequestAndDocument(request, file, done) {
  function finish(documentRecord) {
    if (documentRecord && !saveLocalDocument(documentRecord)) {
      done(false, 'Não há espaço suficiente no navegador para armazenar o documento.');
      return;
    }

    if (!saveLocalRequest(request)) {
      if (documentRecord) {
        deleteLocalDocument(documentRecord.id);
      }
      done(false, 'Não foi possível salvar a solicitação. Verifique o espaço disponível.');
      return;
    }

    done(true, 'Solicitação salva com sucesso neste navegador.');
  }

  if (!file) {
    finish(null);
    return;
  }

  readLocalFile(file, request.id, function (documentRecord, errorMessage) {
    if (errorMessage) {
      done(false, errorMessage);
      return;
    }
    finish(documentRecord);
  });
}

function exampleDecisions() {
  const value = readStorageJson(STORAGE_KEYS.EXAMPLE_DECISIONS, {});
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/**
 * Retorna uma solicitação de exemplo mesclada com a última decisão salva localmente.
 * @param {string} id Protocolo de exemplo (EX-1 a EX-6).
 * @returns {Object|null} Cópia mesclada do registro ou null se inexistente.
 */
function exampleRequestById(id) {
  const original = EXAMPLE_REQUESTS.find(function (request) {
    return request.id === id;
  });
  if (!original) return null;

  const decision = exampleDecisions()[id];
  return Object.assign({}, original, decision || {});
}

function requestForDecision(id, kind) {
  return kind === 'sample' ? exampleRequestById(id) : localRequestById(id);
}

/**
 * Persiste o novo status e o registro de revisão tanto para exemplos quanto para pedidos locais.
 * Efeito colateral: grava em STORAGE_KEYS.EXAMPLE_DECISIONS ou STORAGE_KEYS.REQUESTS
 * e dispara REQUESTS_UPDATED_EVENT.
 * @param {string} id Identificador do pedido.
 * @param {'sample'|'local'} kind Origem do registro.
 * @param {string} status Novo status de REQUEST_STATUS.
 * @param {string} reason Justificativa ou observação da transição.
 * @returns {boolean} True quando persistido com sucesso.
 */
function persistRequestReview(id, kind, status, reason) {
  const review = {
    status: status,
    reason: reason,
    reviewedAt: new Date().toISOString()
  };

  if (kind === 'sample') {
    const updated = exampleDecisions();
    updated[id] = { status: status, review: review };
    if (!writeStorageJson(STORAGE_KEYS.EXAMPLE_DECISIONS, updated)) {
      return false;
    }
  } else {
    const all = localRequests();
    const index = all.findIndex(function (entry) {
      return entry.id === id;
    });
    if (index < 0) return false;

    all[index].status = status;
    all[index].review = review;
    if (!writeStorageJson(STORAGE_KEYS.REQUESTS, all)) {
      return false;
    }
  }

  notifyRequestChange();
  return true;
}

/**
 * Registra uma decisão médica (aprovação, solicitação de correção ou recusa).
 * @param {string} id Identificador do pedido.
 * @param {'sample'|'local'} kind Origem do registro.
 * @param {string} status Um dos valores permitidos em DECISION_STATUSES.
 * @param {string} reason Justificativa informada pelo médico.
 * @returns {boolean} True se a decisão foi validada e gravada.
 */
function saveRequestDecision(id, kind, status, reason) {
  if (!DECISION_STATUSES.includes(status)) return false;
  if (!requestForDecision(id, kind)) return false;
  return persistRequestReview(id, kind, status, reason);
}

/**
 * Transiciona uma solicitação "Pendente de Documento" de volta para "Em Análise"
 * quando o cidadão envia um novo anexo complementar.
 * @param {string} id Identificador do pedido.
 * @param {'sample'|'local'} kind Origem do registro.
 * @returns {boolean} True se o status foi atualizado.
 */
function resubmitRequest(id, kind) {
  const request = requestForDecision(id, kind);
  if (!request || request.status !== REQUEST_STATUS.PENDING_DOC) {
    return false;
  }
  return persistRequestReview(
    id,
    kind,
    REQUEST_STATUS.IN_REVIEW,
    'Documento complementar recebido.'
  );
}

/**
 * Recupera o rascunho de prescrição salvo no navegador somente se a imagem da assinatura
 * possuir Data URL PNG ou JPEG válida.
 * @returns {Object|null} Rascunho validado ou null se ausente/inválido.
 */
function loadPrescriptionDraft() {
  const draft = readStorageJson(STORAGE_KEYS.PRESCRIPTION_DRAFT, null);
  if (!draft || !draft.signature || typeof draft.signature.data !== 'string') {
    return null;
  }
  // Valida o prefixo data:image/(png|jpeg);base64 antes de atribuir a img.src,
  // impedindo carregamento de esquemas inesperados armazenados manualmente.
  if (!SIGNATURE_DATA_URL_REGEX.test(draft.signature.data)) {
    return null;
  }
  return draft;
}

function savePrescriptionDraft(draft) {
  return writeStorageJson(STORAGE_KEYS.PRESCRIPTION_DRAFT, draft);
}

function deletePrescriptionDraft() {
  try {
    localStorage.removeItem(STORAGE_KEYS.PRESCRIPTION_DRAFT);
    return true;
  } catch (error) {
    console.warn('[AltoAcesso] Falha ao remover rascunho de prescrição:', error);
    return false;
  }
}