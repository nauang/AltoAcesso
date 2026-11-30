/* Controladores de formulários e fluxos específicos por tela: login, cadastro em etapas,
   recuperação de senha, rascunho de prescrição, renovação e busca de pacientes em alertas.
   Depende dos globais de scripts/storage.js (constantes, persistência e DEMO_PATIENTS) e
   scripts/main.js (get, setTextById, createElement, showMessage, enterDemo e profile).
   Limitação do escopo front-end: senhas, cadastros e recuperações não são enviados nem gravados. */
(function () {
  'use strict';

  // Limite de 300 KB para imagem de assinatura em Base64 dentro do rascunho no localStorage.
  const MAX_SIGNATURE_BYTES = 300 * 1024;
  const ALLOWED_SIGNATURE_TYPES = ['image/png', 'image/jpeg'];
  const SIGNATURE_EXT_REGEX = /\.(png|jpe?g)$/i;
  const SIGNATURE_DATA_URL_REGEX = /^data:image\/(png|jpeg);base64,/i;

  function setFeedback(id, message, isError) {
    const element = get(id);
    if (!element) return;
    element.textContent = message;
    element.classList.toggle('error', Boolean(isError));
    element.classList.add('inline-feedback');
    element.hidden = false;
  }

  /**
   * Valida todos os campos ativos de um contêiner via Constraint Validation API.
   * Integra-se ao combobox customizado .uf-picker redirecionando foco e erro visual ao trigger.
   * @param {HTMLElement} container Formulário ou painel da etapa atual.
   * @returns {boolean} True quando todos os campos passam em checkValidity().
   */
  function formFieldsValid(container) {
    const fields = container.querySelectorAll('input, select, textarea');
    for (const input of fields) {
      if (!input.checkValidity()) {
        input.classList.add('invalid');
        // O <select data-uf-select> fica visualmente oculto; transfere foco e estado ARIA
        // para o botão .uf-picker-trigger gerenciado por uf-picker.js.
        if (input.matches('select[data-uf-select]')) {
          const picker = input.closest('.uf-picker');
          const trigger = picker ? picker.querySelector('.uf-picker-trigger') : null;
          input.dataset.touched = 'true';
          if (trigger) {
            trigger.classList.add('invalid');
            trigger.setAttribute('aria-invalid', 'true');
            trigger.focus();
          }
        } else {
          input.reportValidity();
          input.focus();
        }
        return false;
      }
      input.classList.remove('invalid');
    }
    return true;
  }

  /**
   * Verifica formato (PNG/JPG por MIME e extensão) e tamanho máximo (300 KB) da assinatura.
   * @param {File} file Arquivo selecionado em #doctor-signature-file.
   * @returns {string} Mensagem de erro ou string vazia quando válido.
   */
  function validateSignatureFile(file) {
    const validFormat =
      ALLOWED_SIGNATURE_TYPES.includes(file.type) &&
      SIGNATURE_EXT_REGEX.test(file.name);
    if (!validFormat) {
      return 'Selecione uma imagem PNG ou JPG.';
    }
    if (!file.size || file.size > MAX_SIGNATURE_BYTES) {
      return 'A imagem deve ter até 300 KB.';
    }
    return '';
  }

  /**
   * Converte o arquivo de assinatura em Data URL Base64 validando o cabeçalho da imagem.
   * @param {File} file Arquivo previamente aprovado por validateSignatureFile().
   * @param {function({name: string, type: string, data: string}): void} onSuccess Callback de sucesso.
   * @param {function(string): void} onError Callback com mensagem de falha.
   */
  function readSignatureFile(file, onSuccess, onError) {
    const reader = new FileReader();
    reader.addEventListener('load', function () {
      if (typeof reader.result !== 'string' || !SIGNATURE_DATA_URL_REGEX.test(reader.result)) {
        onError('Não foi possível ler a imagem.');
        return;
      }
      onSuccess({ name: file.name, type: file.type, data: reader.result });
    });
    reader.addEventListener('error', function () {
      onError('Não foi possível abrir o arquivo.');
    });
    reader.readAsDataURL(file);
  }

  function renderSignaturePreview(signature) {
    const preview = get('signature-preview');
    const image = get('signature-image');
    const nameEl = get('signature-name');
    if (!preview || !image || !nameEl) return;

    preview.hidden = !signature;
    if (signature) {
      image.src = signature.data;
      nameEl.textContent = signature.name;
    } else {
      image.removeAttribute('src');
      nameEl.textContent = '';
    }
  }

  /**
   * Exibe o resumo do rascunho salvo (#prescription-saved) a partir do localStorage,
   * ocultando o bloco e limpando a assinatura quando não há rascunho armazenado.
   */
  function renderSavedPrescriptionDraft() {
    const saved = loadPrescriptionDraft();
    const panel = get('prescription-saved');
    const signatureImage = get('saved-signature-image');
    if (!panel) return;

    panel.hidden = !saved;
    if (!saved) {
      if (signatureImage) {
        signatureImage.removeAttribute('src');
      }
      return;
    }

    setTextById('saved-prescription-patient', saved.patient);
    setTextById('saved-prescription-cpf', saved.cpf);
    setTextById('saved-prescription-med', saved.medicine);
    setTextById('saved-prescription-frequency', saved.frequency);
    setTextById('saved-prescription-duration', saved.duration);
    setTextById('saved-prescription-date', new Date(saved.savedAt).toLocaleDateString('pt-BR'));
    setTextById('saved-prescription-doctor', saved.doctorName || 'Não informado');
    setTextById('saved-prescription-crm', saved.doctorCrm || 'Não informado');

    if (signatureImage) {
      signatureImage.src = saved.signature.data;
    }
  }

  /**
   * Configura o login por perfil em index.html (Cidadão via CPF ou Médico via número do CRM).
   * Efeito colateral: grava apenas o CRM em sessionStorage (quando médico) e inicia a sessão via enterDemo().
   */
  function initLogin() {
    const form = get('login-form');
    if (!form) return;

    let selectedRole = ROLES.PATIENT;
    const patientField = document.querySelector('[data-login-patient-fields]');
    const doctorField = document.querySelector('[data-doctor-fields]');
    const cpfInput = get('login-cpf');
    const crmInput = get('login-crm');
    const passwordInput = get('login-password');
    const submitButton = get('login-submit');
    const profileButtons = document.querySelectorAll('[data-profile]');

    function updateProfile() {
      const isDoctor = selectedRole === ROLES.DOCTOR;
      if (patientField) {
        patientField.hidden = isDoctor;
      }
      if (doctorField) {
        doctorField.hidden = !isDoctor;
      }

      if (cpfInput) {
        cpfInput.required = !isDoctor;
        // Campos ocultos recebem disabled = true para que checkValidity() ignore o campo do perfil inativo.
        cpfInput.disabled = isDoctor;
      }
      if (crmInput) {
        crmInput.required = isDoctor;
        crmInput.disabled = !isDoctor;
      }

      profileButtons.forEach(function (button) {
        const isSelected = button.dataset.profile === selectedRole;
        button.classList.toggle('selected', isSelected);
        button.setAttribute('aria-pressed', String(isSelected));
      });

      if (submitButton) {
        submitButton.textContent = 'Entrar como ' + (isDoctor ? 'Médico' : 'Cidadão');
      }
    }

    profileButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        selectedRole = button.dataset.profile;
        updateProfile();
      });
    });

    updateProfile();

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!formFieldsValid(form)) return;

      // Por privacidade e ausência de back-end seguro, a senha é validada apenas no envio
      // e limpa imediatamente sem ser armazenada em localStorage ou sessionStorage.
      if (passwordInput) {
        passwordInput.value = '';
      }

      sessionStorage.removeItem(STORAGE_KEYS.DOCTOR_NAME);
      if (selectedRole === ROLES.DOCTOR && crmInput) {
        sessionStorage.setItem(STORAGE_KEYS.DOCTOR_CRM, crmInput.value.trim());
      } else {
        sessionStorage.removeItem(STORAGE_KEYS.DOCTOR_CRM);
      }

      enterDemo(selectedRole);
    });
  }

  /**
   * Controla o fluxo de cadastro em 2 etapas (paciente) ou 3 etapas (médico) em pages/cadastro.html.
   */
  function initRegistration() {
    const chooseSection = get('choose-profile');
    const form = get('register-form');
    if (!form || !chooseSection) return;

    let role = ROLES.PATIENT;
    let step = 1;
    const stages = {
      1: 'Seus Dados Pessoais',
      2: 'Endereço & Contato',
      3: 'Identificação Profissional'
    };

    // Desabilita validação nativa do form inteiro para validar somente os campos da etapa visível.
    form.noValidate = true;

    function lastStepForRole() {
      return role === ROLES.DOCTOR ? 3 : 2;
    }

    function renderStep() {
      document.querySelectorAll('[data-step]').forEach(function (panel) {
        panel.hidden = Number(panel.dataset.step) !== step;
      });

      setTextById('register-title', stages[step]);

      document.querySelectorAll('.step').forEach(function (indicator) {
        const stepNumber = Number(indicator.id.replace('step-ind-', ''));
        indicator.classList.toggle('active', stepNumber === step);
        indicator.classList.toggle('done', stepNumber < step);
      });

      const nextButton = get('register-next');
      if (nextButton) {
        nextButton.textContent = step === lastStepForRole()
          ? 'Concluir Cadastro'
          : 'Prosseguir para Passo ' + (step + 1);
      }

      const feedbackEl = get('register-feedback');
      if (feedbackEl) {
        feedbackEl.hidden = true;
      }
    }

    document.querySelectorAll('[data-register-role]').forEach(function (button) {
      button.addEventListener('click', function () {
        role = button.dataset.registerRole;
        const chooseMain = chooseSection.closest('main');
        const registrationMain = get('registration-main');
        const doctorStepIndicator = get('step-ind-3');
        const doctorStepLine = document.querySelector('.step-line[data-show="doctor"]');

        if (chooseMain) {
          chooseMain.hidden = true;
        }
        if (registrationMain) {
          registrationMain.hidden = false;
        }
        if (doctorStepIndicator) {
          doctorStepIndicator.hidden = role !== ROLES.DOCTOR;
        }
        if (doctorStepLine) {
          doctorStepLine.hidden = role !== ROLES.DOCTOR;
        }

        step = 1;
        renderStep();
      });
    });

    const backButton = get('register-back');
    if (backButton) {
      backButton.addEventListener('click', function () {
        if (step > 1) {
          step--;
          renderStep();
          return;
        }

        const registrationMain = get('registration-main');
        const chooseMain = chooseSection.closest('main');
        if (registrationMain) {
          registrationMain.hidden = true;
        }
        if (chooseMain) {
          chooseMain.hidden = false;
        }
      });
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const panel = document.querySelector('[data-step="' + step + '"]');
      if (!panel) return;

      if (!formFieldsValid(panel)) {
        setFeedback('register-feedback', 'Preencha corretamente os campos obrigatórios.', true);
        return;
      }

      if (step < lastStepForRole()) {
        step++;
        renderStep();
        return;
      }

      // Cadastro demonstrativo: dados pessoais, senhas e credenciais médicas são descartados
      // no reset porque não existe back-end para autenticação ou conferência junto ao CRM.
      form.reset();
      form.hidden = true;

      const registrationMain = get('registration-main');
      const stepper = registrationMain ? registrationMain.querySelector('.stepper') : null;
      if (stepper) {
        stepper.hidden = true;
      }

      const successSection = get('registration-success');
      if (successSection) {
        successSection.hidden = false;
        const outcomeEl = successSection.querySelector('[data-register-outcome]');
        if (outcomeEl) {
          outcomeEl.textContent = 'Cadastro realizado com sucesso!';
        }
      }
    });
  }

  /**
   * Gerencia a interface demonstrativa de recuperação de senha em pages/recuperar.html.
   */
  function initRecovery() {
    const form = get('recover-form');
    if (!form) return;

    const radios = form.querySelectorAll('input[name="method"]');
    radios.forEach(function (radio) {
      radio.addEventListener('change', function () {
        radios.forEach(function (item) {
          const label = item.closest('label');
          if (label) {
            label.classList.toggle('selected', item.checked);
          }
        });
      });
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!formFieldsValid(form)) return;

      const checkedRadio = form.querySelector('[name="method"]:checked');
      const method = checkedRadio ? checkedRadio.value : 'sms';
      const channelLabel = method === 'sms' ? 'SMS' : 'e-mail';
      setTextById(
        'recovery-feedback',
        'Opção de recuperação por ' + channelLabel + ' selecionada. O envio de mensagens está indisponível.'
      );
    });
  }

  /**
   * Configura o rascunho de prescrição médica em pages/prescricao.html:
   * busca do paciente fictício, validação da imagem de assinatura (PNG/JPG até 300 KB),
   * gravação em STORAGE_KEYS.PRESCRIPTION_DRAFT e exclusão local.
   */
  function initPrescription() {
    const form = get('prescription-form');
    if (!form) return;

    const cpfInput = get('prescription-cpf');
    const searchButton = document.querySelector('[data-action="find-prescription-patient"]');
    const fileInput = get('doctor-signature-file');
    const submitButton = get('prescription-submit');
    const confirmCheckbox = get('prescription-confirm');
    const doctorNameInput = get('prescription-doctor-name');
    const doctorCrmInput = get('prescription-doctor-crm');
    const errorEl = get('signature-error');
    const resultEl = get('prescription-result');
    const patientFeedbackEl = get('prescription-patient');
    const defaultPatient = DEMO_PATIENTS[0];

    if (doctorNameInput) {
      doctorNameInput.value = sessionStorage.getItem(STORAGE_KEYS.DOCTOR_NAME) || 'Marcus Vinícius';
    }
    if (doctorCrmInput) {
      doctorCrmInput.value = sessionStorage.getItem(STORAGE_KEYS.DOCTOR_CRM) || 'CRM-SP 12345';
    }

    let found = false;
    let signature = null;

    function showFileError(message) {
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = !message;
      }
      if (fileInput) {
        fileInput.classList.toggle('invalid', Boolean(message));
      }
    }

    // Regra de negócio RN09: o botão de salvar só libera quando paciente localizado,
    // imagem de assinatura válida (<= 300 KB) e checkbox de revisão estiverem todos atendidos.
    function updateSubmitState() {
      if (submitButton) {
        submitButton.disabled = !found || !confirmCheckbox.checked || !signature;
      }
    }

    function clearSignature() {
      if (fileInput) {
        fileInput.value = '';
      }
      signature = null;
      showFileError('');
      renderSignaturePreview(null);
      updateSubmitState();
    }

    if (searchButton && cpfInput) {
      searchButton.addEventListener('click', function () {
        found = cpfInput.value.trim() === PATIENT_TEST_CPF;
        if (patientFeedbackEl) {
          patientFeedbackEl.textContent = found
            ? 'Paciente encontrado na listagem: ' + defaultPatient.name + '.'
            : 'Paciente não encontrado. Confira o CPF informado.';
          patientFeedbackEl.classList.toggle('error', !found);
        }
        updateSubmitState();
      });
    }

    if (cpfInput) {
      cpfInput.addEventListener('input', function () {
        found = false;
        if (patientFeedbackEl) {
          patientFeedbackEl.textContent = 'Clique em Buscar Registro para localizar o paciente.';
          patientFeedbackEl.classList.remove('error');
        }
        updateSubmitState();
      });
    }

    if (confirmCheckbox) {
      confirmCheckbox.addEventListener('change', updateSubmitState);
    }

    if (fileInput) {
      fileInput.addEventListener('change', function () {
        signature = null;
        renderSignaturePreview(null);
        updateSubmitState();
        showFileError('');

        const file = fileInput.files[0];
        if (!file) return;

        const validationError = validateSignatureFile(file);
        if (validationError) {
          fileInput.value = '';
          showFileError(validationError);
          return;
        }

        readSignatureFile(
          file,
          function (loadedSignature) {
            // Descarta leituras assíncronas antigas caso o usuário troque ou limpe o input antes do load.
            if (fileInput.files[0] !== file) return;
            signature = loadedSignature;
            showFileError('');
            renderSignaturePreview(signature);
            updateSubmitState();
          },
          function (readError) {
            showFileError(readError);
          }
        );
      });
    }

    const removeSignatureButton = get('signature-remove');
    if (removeSignatureButton) {
      removeSignatureButton.addEventListener('click', clearSignature);
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!found || !signature || !confirmCheckbox.checked || !formFieldsValid(form)) return;

      const draft = {
        patient: defaultPatient.name,
        cpf: cpfInput.value.trim(),
        medicine: get('prescription-med').value,
        frequency: get('prescription-frequency').value.trim(),
        duration: get('prescription-duration').value,
        doctorName: doctorNameInput.value.trim(),
        doctorCrm: doctorCrmInput.value.trim(),
        signature: signature,
        savedAt: new Date().toISOString()
      };

      const saved = savePrescriptionDraft(draft);
      if (resultEl) {
        resultEl.textContent = saved
          ? 'Rascunho salvo com a imagem da assinatura anexada.'
          : 'Não foi possível salvar o rascunho. Confira o espaço disponível no navegador.';
        resultEl.classList.toggle('error', !saved);
        resultEl.hidden = false;
      }

      if (saved) {
        renderSavedPrescriptionDraft();
      }
    });

    const deleteDraftButton = get('prescription-delete');
    if (deleteDraftButton) {
      deleteDraftButton.addEventListener('click', function () {
        if (deletePrescriptionDraft()) {
          renderSavedPrescriptionDraft();
          if (resultEl) {
            resultEl.textContent = 'Rascunho excluído deste navegador.';
            resultEl.classList.remove('error');
            resultEl.hidden = false;
          }
        } else if (resultEl) {
          resultEl.textContent = 'Não foi possível excluir o rascunho.';
          resultEl.classList.add('error');
          resultEl.hidden = false;
        }
      });
    }

    renderSavedPrescriptionDraft();
  }

  /**
   * Atualiza o resumo do paciente em pages/renovacao.html usando o contrato data-summary-field
   * (patient, cpf, birth, med, doctor, next), desacoplando o preenchimento da ordem visual do HTML.
   * @param {HTMLElement} holder Contêiner #renewal-summary-holder.
   * @param {Object} patient Registro selecionado de DEMO_PATIENTS.
   */
  function updateRenewalSummary(holder, patient) {
    const summaryFields = {
      patient: patient.name,
      cpf: patient.cpf,
      birth: patient.birth,
      med: patient.med,
      doctor: 'Dr. Marcus Vinícius',
      next: patient.next
    };

    Object.keys(summaryFields).forEach(function (fieldKey) {
      const fieldEl = holder.querySelector('[data-summary-field="' + fieldKey + '"]');
      if (fieldEl) {
        fieldEl.textContent = summaryFields[fieldKey];
      }
    });
  }

  /**
   * Configura o formulário de renovação de medicamento em pages/renovacao.html:
   * busca de paciente (perfil médico), exigência de código ou anexo e persistência local.
   */
  function initRenewal() {
    const form = get('renewal-form');
    if (!form) return;

    let selectedPatient = profile === ROLES.DOCTOR ? null : DEMO_PATIENTS[0];
    const finderButton = document.querySelector('[data-action="find-renewal"]');

    if (finderButton) {
      finderButton.addEventListener('click', function () {
        const queryInput = get('renewal-query');
        const query = (queryInput ? queryInput.value : '').toLowerCase().trim();
        selectedPatient = query
          ? DEMO_PATIENTS.find(function (patient) {
            return patient.name.toLowerCase().includes(query) || patient.cpf.includes(query);
          })
          : null;

        const holder = get('renewal-summary-holder');
        const notFoundEl = get('renewal-not-found');
        const submitButton = get('renewal-submit');

        if (holder) {
          holder.hidden = !selectedPatient;
        }
        if (notFoundEl) {
          notFoundEl.hidden = Boolean(selectedPatient);
        }
        if (submitButton) {
          submitButton.disabled = !selectedPatient;
        }

        if (selectedPatient && holder) {
          updateRenewalSummary(holder, selectedPatient);
        }
      });
    }

    const codeInput = get('doctor-code');
    if (codeInput) {
      codeInput.addEventListener('input', function () {
        this.value = this.value.toUpperCase();
      });
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!selectedPatient) {
        showMessage('Selecione um paciente antes de continuar.', true);
        return;
      }
      if (!formFieldsValid(form)) return;

      const uploadInput = get('renewal-document');
      const file = uploadInput && uploadInput.files.length ? uploadInput.files[0] : null;
      const enteredCode = codeInput ? codeInput.value.trim() : '';
      const sourceError = get('renewal-source-error');

      // Regra de negócio RN03: é obrigatório informar código do médico ou anexar documento válido.
      if (!enteredCode && !file) {
        if (sourceError) {
          sourceError.hidden = false;
        }
        if (codeInput) {
          codeInput.focus();
        }
        return;
      }

      if (sourceError) {
        sourceError.hidden = true;
      }

      if (file) {
        const invalidMessage = localFileError(file);
        if (invalidMessage) {
          showMessage(invalidMessage, true);
          return;
        }
      }

      const request = {
        id: newLocalId(),
        name: selectedPatient.name,
        cpf: selectedPatient.cpf,
        med: selectedPatient.med,
        date: new Date().toISOString(),
        status: REQUEST_STATUS.LOCAL_SAVED,
        kind: 'Renovação',
        hasCode: Boolean(enteredCode)
      };

      const submitButton = get('renewal-submit');
      if (submitButton) {
        submitButton.disabled = true;
      }

      saveLocalRequestAndDocument(request, file, function (success, message) {
        if (submitButton) {
          submitButton.disabled = false;
        }

        const resultEl = get('renewal-result');
        if (!resultEl) return;

        resultEl.textContent = message;
        resultEl.hidden = false;
        resultEl.classList.toggle('error', !success);

        if (success) {
          if (codeInput) {
            codeInput.value = '';
          }
          if (uploadInput) {
            uploadInput.value = '';
          }
          const confirmCheckbox = get('renewal-confirm');
          if (confirmCheckbox) {
            confirmCheckbox.checked = false;
          }

          const link = createElement('a', 'button button-secondary', 'Ver minhas solicitações');
          link.href = 'solicitacoes.html';
          resultEl.appendChild(document.createTextNode(' '));
          resultEl.appendChild(link);
        }
      });
    });
  }

  /**
   * Configura a filtragem dinâmica da lista de pacientes e a alternância entre tabela
   * e visão detalhada ([data-patient-detail]) para o perfil médico em pages/alertas.html.
   */
  function initAlerts() {
    const searchInput = get('patient-search');
    if (!searchInput) return;

    searchInput.addEventListener('input', function () {
      const query = searchInput.value.toLowerCase().trim();
      let visibleCount = 0;

      document.querySelectorAll('#patients-tbody tr').forEach(function (row) {
        const matches =
          (row.dataset.patientName || '').includes(query) ||
          (row.dataset.patientCpf || '').includes(query);
        row.hidden = !matches;
        if (matches) {
          visibleCount++;
        }
      });

      const emptyState = get('patients-empty');
      if (emptyState) {
        emptyState.hidden = visibleCount > 0;
      }
    });

    document.querySelectorAll('[data-action="view-patient"]').forEach(function (button) {
      button.addEventListener('click', function () {
        const listSection = get('patients-list');
        const detailSection = document.querySelector(
          '[data-patient-detail="' + button.dataset.patient + '"]'
        );
        if (listSection) {
          listSection.hidden = true;
        }
        if (detailSection) {
          detailSection.hidden = false;
        }
      });
    });

    document.querySelectorAll('[data-action="back-patients"]').forEach(function (button) {
      button.addEventListener('click', function () {
        document.querySelectorAll('[data-patient-detail]').forEach(function (section) {
          section.hidden = true;
        });
        const listSection = get('patients-list');
        if (listSection) {
          listSection.hidden = false;
        }
      });
    });
  }

  initLogin();
  initRegistration();
  initRecovery();
  initPrescription();
  initRenewal();
  initAlerts();
})();