/* Módulo autônomo de máscaras de entrada vinculadas ao atributo HTML data-mask.
   Não depende de outros scripts e atua diretamente nos eventos input e blur.
   Limitação: aplica apenas formatação sintática e não valida dígitos verificadores
   nem autenticidade de CPF, CEP ou CRM junto a bases externas. */
(function () {
  'use strict';

  // Detecta entradas compostas apenas por dígitos/separadores de CPF para decidir,
  // em campos híbridos (cpf-or-name e cpf-or-email), se aplica máscara de CPF ou preserva texto livre.
  const NUMERIC_MASK_PATTERN = /^[0-9.\-\s]*$/;
  const NUMERIC_ONLY_MASKS = ['cpf', 'cep', 'phone', 'digits'];
  const MIXED_CPF_MASKS = ['cpf-or-email', 'cpf-or-name'];

  function digits(value, limit) {
    return String(value || '').replace(/\D/g, '').slice(0, limit);
  }

  function cpf(value) {
    const rawDigits = digits(value, 11);
    return rawDigits.slice(0, 3) +
      (rawDigits.length > 3 ? '.' + rawDigits.slice(3, 6) : '') +
      (rawDigits.length > 6 ? '.' + rawDigits.slice(6, 9) : '') +
      (rawDigits.length > 9 ? '-' + rawDigits.slice(9, 11) : '');
  }

  function cep(value) {
    const rawDigits = digits(value, 8);
    return rawDigits.slice(0, 5) + (rawDigits.length > 5 ? '-' + rawDigits.slice(5) : '');
  }

  function phone(value) {
    const rawDigits = digits(value, 11);
    if (!rawDigits) return '';
    if (rawDigits.length < 3) {
      return '(' + rawDigits + (rawDigits.length === 2 ? ')' : '');
    }

    // Alterna entre 4 dígitos (telefone fixo, 10 dígitos) e 5 dígitos (celular, 11 dígitos).
    const prefixLength = rawDigits.length > 10 ? 5 : 4;
    const localNumber = rawDigits.slice(2);
    return '(' + rawDigits.slice(0, 2) + ') ' +
      localNumber.slice(0, prefixLength) +
      (localNumber.length > prefixLength ? '-' + localNumber.slice(prefixLength) : '');
  }

  /**
   * Formata progressivamente o campo CRM/UF aceitando três padrões digitados pelo médico:
   * prefixo explícito ("CRM-SP 12345"), sigla+número ("SP12345") ou apenas dígitos ("12345").
   * @param {string} value Conteúdo atual do campo.
   * @returns {string} Texto normalizado em maiúsculas no padrão CRM-UF NNNNNNNN quando aplicável.
   */
  function crm(value) {
    const clean = String(value || '').toUpperCase().replace(/[^A-Z0-9\- ]/g, '').trimStart();
    if (!clean) return '';

    // 1) Entrada iniciada por "CRM" seguido de separador: separa UF (até 2 letras) e número (até 8 dígitos).
    if (/^CRM(?:-| |$)/.test(clean)) {
      const rest = clean.slice(3).replace(/^[\s-]*/, '');
      const state = (rest.match(/^[A-Z]{0,2}/) || [''])[0];
      const number = digits(rest.slice(state.length), 8);
      return 'CRM' + (rest.length ? '-' : '') + state + (number ? ' ' + number : '');
    }

    // 2) Entrada iniciada pela UF seguida do número (ex.: "SP 12345"): adiciona o prefixo "CRM-".
    const stateMatch = clean.match(/^([A-Z]{2})[\s-]*([0-9]{1,8})$/);
    if (stateMatch) {
      return 'CRM-' + stateMatch[1] + ' ' + stateMatch[2];
    }

    // 3) Somente números: mantém apenas até 8 dígitos sem forçar UF inexistente.
    if (/^[0-9\s]+$/.test(clean)) {
      return digits(clean, 8);
    }

    return clean.slice(0, 20);
  }

  function cpfOrText(value) {
    const text = String(value || '');
    return NUMERIC_MASK_PATTERN.test(text) ? cpf(text) : text;
  }

  /**
   * Despacha o valor de entrada para o formatador associado ao valor de data-mask.
   * @param {string} mask Identificador da máscara declarada no HTML.
   * @param {string} value Valor atual do campo.
   * @returns {string} Valor formatado.
   */
  function format(mask, value) {
    switch (mask) {
      case 'cpf':
        return cpf(value);
      case 'cep':
        return cep(value);
      case 'phone':
        return phone(value);
      case 'digits':
        return digits(value, 8);
      case 'crm':
        return crm(value);
      case 'cpf-or-email':
      case 'cpf-or-name':
        return cpfOrText(value);
      default:
        return value;
    }
  }

  /**
   * Recalcula a posição do cursor após a inserção ou remoção de pontuação pela máscara,
   * mantendo o cursor imediatamente após o mesmo dígito que o usuário estava editando.
   * @param {HTMLInputElement} input Campo em edição.
   * @param {string} previousValue Texto antes da formatação.
   * @param {number} cursorPosition Índice original de selectionStart.
   * @param {string} formattedValue Texto após a formatação.
   */
  function setCursorByDigits(input, previousValue, cursorPosition, formattedValue) {
    if (cursorPosition === previousValue.length) {
      input.setSelectionRange(formattedValue.length, formattedValue.length);
      return;
    }

    // Conta quantos dígitos existiam à esquerda do cursor antes da máscara e avança
    // no texto formatado até reencontrar exatamente essa mesma quantidade de dígitos.
    const digitsBeforeCursor = (previousValue.slice(0, cursorPosition).match(/[0-9]/g) || []).length;
    if (!digitsBeforeCursor) {
      input.setSelectionRange(0, 0);
      return;
    }

    let nextPosition = 0;
    let countedDigits = 0;

    for (; nextPosition < formattedValue.length; nextPosition++) {
      if (/\d/.test(formattedValue[nextPosition])) {
        countedDigits++;
      }
      if (countedDigits >= digitsBeforeCursor) {
        nextPosition++;
        break;
      }
    }

    input.setSelectionRange(nextPosition, nextPosition);
  }

  document.querySelectorAll('input[data-mask]').forEach(function (input) {
    const mask = input.dataset.mask;
    input.value = format(mask, input.value);

    input.addEventListener('input', function () {
      const previousValue = input.value;
      const cursorPosition = input.selectionStart;
      const formattedValue = format(mask, previousValue);

      if (formattedValue === previousValue) return;
      input.value = formattedValue;
      if (cursorPosition === null) return;

      const preserveDigitCursor =
        NUMERIC_ONLY_MASKS.includes(mask) ||
        (MIXED_CPF_MASKS.includes(mask) && NUMERIC_MASK_PATTERN.test(previousValue));

      if (preserveDigitCursor) {
        setCursorByDigits(input, previousValue, cursorPosition, formattedValue);
      } else {
        input.setSelectionRange(formattedValue.length, formattedValue.length);
      }
    });

    input.addEventListener('blur', function () {
      input.value = format(mask, input.value);
    });
  });
})();