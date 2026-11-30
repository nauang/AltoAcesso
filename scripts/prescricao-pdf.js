/* Controlador da tela isolada de pré-visualização e impressão A4 (pages/prescricao-pdf.html).
   Depende dos globais STORAGE_KEYS, ROLES, hasValidDemoSession() e loadPrescriptionDraft()
   expostos por scripts/storage.js (carregado antes no HTML).
   Limitação: gera apenas rascunho impresso via window.print(), sem validade jurídica ou ICP-Brasil. */
(function () {
  'use strict';

  const errorBox = document.getElementById('document-error');
  const printButton = document.getElementById('print-prescription');
  const article = document.getElementById('prescription-document');

  function showError(message) {
    if (errorBox) {
      errorBox.textContent = message;
      errorBox.hidden = false;
    }
    if (article) {
      article.hidden = true;
    }
    if (printButton) {
      printButton.disabled = true;
    }
  }

  // Reutiliza hasValidDemoSession() de storage.js (em vez de checar apenas existência de chave)
  // para aplicar exatamente a mesma regra de sessão médica usada em main.js.
  if (!hasValidDemoSession() || sessionStorage.getItem(STORAGE_KEYS.DEMO_ROLE) !== ROLES.DOCTOR) {
    showError('Entre com o perfil médico para acessar este documento.');
    return;
  }

  const draft = loadPrescriptionDraft();
  if (
    !draft ||
    !draft.patient ||
    !draft.medicine ||
    !draft.frequency ||
    !draft.signature ||
    !draft.signature.data
  ) {
    showError('Nenhum rascunho completo foi encontrado. Volte à prescrição e salve os dados.');
    return;
  }

  const savedDate = new Date(draft.savedAt);
  if (Number.isNaN(savedDate.getTime())) {
    showError('A data do rascunho está inválida. Salve novamente a prescrição.');
    return;
  }

  const doctorName =
    draft.doctorName ||
    sessionStorage.getItem(STORAGE_KEYS.DOCTOR_NAME) ||
    'Não informado';
  const doctorCrm =
    draft.doctorCrm ||
    sessionStorage.getItem(STORAGE_KEYS.DOCTOR_CRM) ||
    'Não informado';

  const fieldValues = {
    'pdf-saved-date': savedDate.toLocaleDateString('pt-BR'),
    // Converte o timestamp de gravação para base 36 para gerar um código curto e legível no cabeçalho.
    'pdf-draft-reference': 'AA-RASC-' + savedDate.getTime().toString(36).toUpperCase(),
    'pdf-patient': draft.patient,
    'pdf-cpf': draft.cpf,
    'pdf-medicine': draft.medicine,
    'pdf-frequency': draft.frequency,
    'pdf-duration': draft.duration,
    'pdf-doctor-name': doctorName,
    'pdf-doctor-crm': doctorCrm
  };

  Object.keys(fieldValues).forEach(function (id) {
    const fieldEl = document.getElementById(id);
    if (fieldEl) {
      fieldEl.textContent = String(fieldValues[id] || '—');
    }
  });

  const captionEl = document.getElementById('pdf-doctor-signature-name');
  if (captionEl) {
    captionEl.textContent = fieldValues['pdf-doctor-name'] + ' · ' + fieldValues['pdf-doctor-crm'];
  }

  const signatureImage = document.getElementById('pdf-signature');
  if (!signatureImage) {
    showError('Não foi possível carregar a assinatura do rascunho.');
    return;
  }

  // O botão de impressão só é habilitado após o evento load da imagem Base64 para evitar
  // que window.print() seja acionado antes da decodificação e gere um PDF sem a assinatura.
  signatureImage.addEventListener('load', function () {
    if (printButton) {
      printButton.disabled = false;
    }
  });

  signatureImage.addEventListener('error', function () {
    showError('Não foi possível carregar a assinatura do rascunho.');
  });

  if (article) {
    article.hidden = false;
  }
  signatureImage.src = draft.signature.data;

  // Define o título da aba com data AAAAMMDD para sugerir nome organizado ao salvar como PDF.
  const formattedYear = String(savedDate.getFullYear());
  const formattedMonth = String(savedDate.getMonth() + 1).padStart(2, '0');
  const formattedDay = String(savedDate.getDate()).padStart(2, '0');
  document.title = 'AltoAcesso_Rascunho_' + formattedYear + formattedMonth + formattedDay;

  if (printButton) {
    printButton.addEventListener('click', function () {
      if (signatureImage.complete && signatureImage.naturalWidth > 0) {
        window.print();
      } else {
        showError('A assinatura ainda não foi carregada. Volte ao rascunho e tente novamente.');
      }
    });
  }
})();