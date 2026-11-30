/* Componente acessível de combobox rolável para seleção de Estado e UF do CRM.
   Não depende de outros scripts; integra-se a forms.js preservando o <select data-uf-select>
   oculto no DOM para que checkValidity(), reset e o valor do campo funcionem nativamente.
   Carregado exclusivamente em pages/cadastro.html. */
(function () {
  'use strict';

  const NAV_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
  const PICKER_LAYOUT = {
    VIEWPORT_MARGIN: 12,
    MIN_SPACE_BELOW: 190,
    MAX_MENU_HEIGHT: 260,
    MIN_MENU_HEIGHT: 65,
    HEIGHT_BUFFER: 8,
    MIN_MENU_WIDTH: 240,
    MIN_VIEWPORT_WIDTH: 180,
    HORIZONTAL_PADDING: 20,
    EDGE_OFFSET: 10,
    TOP_EDGE_OFFSET: 8,
    TRIGGER_GAP: 6
  };

  const widgets = [];

  function close(widget) {
    widget.menu.hidden = true;
    widget.trigger.setAttribute('aria-expanded', 'false');
  }

  function closeAll(exceptWidget) {
    widgets.forEach(function (widget) {
      if (widget !== exceptWidget) {
        close(widget);
      }
    });
  }

  function closeWidgetsOutside(target) {
    widgets.forEach(function (widget) {
      if (!widget.menu.contains(target) && !widget.trigger.contains(target)) {
        close(widget);
      }
    });
  }

  function getItems(widget) {
    return Array.from(widget.menu.querySelectorAll('.uf-picker-option'));
  }

  /**
   * Calcula o próximo índice válido da lista de opções para teclas de navegação ARIA.
   * @param {string} key Tecla pressionada (ArrowDown, ArrowUp, Home ou End).
   * @param {number} currentIndex Índice atual ou -1 quando nenhuma opção está selecionada.
   * @param {number} total Quantidade total de opções da lista.
   * @param {boolean} allowUnselectedFallback Quando true, trata índice -1 no trigger iniciando em 0.
   * @returns {number} Índice delimitado ao intervalo [0, total - 1].
   */
  function resolveOptionIndex(key, currentIndex, total, allowUnselectedFallback) {
    if (key === 'Home') return 0;
    if (key === 'End') return total - 1;

    const delta = key === 'ArrowDown' ? 1 : -1;
    const baseIndex = (allowUnselectedFallback && currentIndex < 0)
      ? (key === 'ArrowDown' ? -1 : 1)
      : currentIndex;

    return Math.max(0, Math.min(total - 1, baseIndex + delta));
  }

  function focusOptionByKey(widget, key, currentIndex, allowUnselectedFallback) {
    const items = getItems(widget);
    if (!items.length) return;

    const nextIndex = resolveOptionIndex(key, currentIndex, items.length, allowUnselectedFallback);
    items[nextIndex].focus();
    items[nextIndex].scrollIntoView({ block: 'nearest' });
  }

  /**
   * Sincroniza texto exibido, estado de validação e atributos ARIA do botão com o <select> nativo.
   * @param {Object} widget Instância do combobox { select, trigger, menu, name }.
   */
  function refresh(widget) {
    const current = Array.from(widget.select.options).find(function (option) {
      return option.value === widget.select.value;
    });
    const label = current ? current.textContent : widget.select.options[0].textContent;
    const isValid = widget.select.checkValidity();

    widget.trigger.querySelector('.uf-picker-value').textContent = label;
    widget.trigger.setAttribute('aria-label', widget.name + ': ' + label);
    widget.trigger.classList.toggle('invalid', !isValid && widget.select.dataset.touched === 'true');

    if (isValid) {
      widget.trigger.removeAttribute('aria-invalid');
    }

    getItems(widget).forEach(function (item) {
      item.setAttribute('aria-selected', String(item.dataset.value === widget.select.value));
    });
  }

  /**
   * Abre a lista rolável em posicionamento fixed e calcula sua geometria dentro da viewport.
   * Inverte a abertura para cima do trigger quando há pouco espaço abaixo e mais espaço acima.
   * @param {Object} widget Instância do combobox.
   */
  function open(widget) {
    closeAll(widget);
    widget.menu.hidden = false;
    widget.trigger.setAttribute('aria-expanded', 'true');

    // Mede o espaço livre acima e abaixo do trigger em coordenadas da viewport para impedir
    // que a lista de 27 UFs estoure a janela ou fique cortada em telas móveis.
    const bounds = widget.trigger.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight;
    const availableBelow = viewportHeight - bounds.bottom - PICKER_LAYOUT.VIEWPORT_MARGIN;
    const availableAbove = bounds.top - PICKER_LAYOUT.VIEWPORT_MARGIN;
    const placeAbove = availableBelow < PICKER_LAYOUT.MIN_SPACE_BELOW && availableAbove > availableBelow;
    const availableHeight = placeAbove ? availableAbove : availableBelow;

    const height = Math.min(
      PICKER_LAYOUT.MAX_MENU_HEIGHT,
      Math.max(PICKER_LAYOUT.MIN_MENU_HEIGHT, availableHeight - PICKER_LAYOUT.HEIGHT_BUFFER)
    );
    const maxAllowedWidth = Math.max(
      PICKER_LAYOUT.MIN_VIEWPORT_WIDTH,
      viewportWidth - PICKER_LAYOUT.HORIZONTAL_PADDING
    );
    const width = Math.min(Math.max(bounds.width, PICKER_LAYOUT.MIN_MENU_WIDTH), maxAllowedWidth);
    const left = Math.max(
      PICKER_LAYOUT.EDGE_OFFSET,
      Math.min(bounds.left, viewportWidth - width - PICKER_LAYOUT.EDGE_OFFSET)
    );
    const top = placeAbove
      ? Math.max(PICKER_LAYOUT.TOP_EDGE_OFFSET, bounds.top - height - PICKER_LAYOUT.TRIGGER_GAP)
      : bounds.bottom + PICKER_LAYOUT.TRIGGER_GAP;

    widget.menu.style.width = width + 'px';
    widget.menu.style.maxHeight = height + 'px';
    widget.menu.style.left = left + 'px';
    widget.menu.style.top = top + 'px';

    const selectedItem = getItems(widget).find(function (item) {
      return item.dataset.value === widget.select.value;
    });
    if (selectedItem) {
      selectedItem.scrollIntoView({ block: 'nearest' });
    }
  }

  /**
   * Aplica o valor escolhido ao <select> nativo, dispara input/change e devolve o foco ao trigger.
   * @param {Object} widget Instância do combobox.
   * @param {string} value Sigla da UF selecionada.
   */
  function choose(widget, value) {
    widget.select.value = value;
    widget.select.dataset.touched = 'true';
    widget.select.dispatchEvent(new Event('input', { bubbles: true }));
    widget.select.dispatchEvent(new Event('change', { bubbles: true }));
    refresh(widget);
    close(widget);
    widget.trigger.focus();
  }

  document.querySelectorAll('select[data-uf-select]').forEach(function (select) {
    const picker = select.closest('.uf-picker');
    const trigger = picker ? picker.querySelector('.uf-picker-trigger') : null;
    const menu = picker ? picker.querySelector('.uf-picker-list') : null;
    if (!picker || !trigger || !menu) return;

    // Contrato de marcação em cadastro.html: o rótulo acessível do combobox é lido do <span>
    // irmão dentro do contêiner .field, enquanto o <select> permanece oculto para validação nativa.
    const labelSpan = picker.parentElement ? picker.parentElement.querySelector('span') : null;
    const name = labelSpan ? labelSpan.textContent.trim() : 'UF';
    const widget = { select: select, trigger: trigger, menu: menu, name: name };
    widgets.push(widget);

    Array.from(select.options).forEach(function (option) {
      if (!option.value) return;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'uf-picker-option';
      item.setAttribute('role', 'option');
      item.tabIndex = -1;
      item.dataset.value = option.value;
      item.textContent = option.textContent;
      item.addEventListener('click', function () {
        choose(widget, item.dataset.value);
      });
      menu.appendChild(item);
    });

    trigger.addEventListener('click', function () {
      if (menu.hidden) {
        open(widget);
      } else {
        close(widget);
      }
    });

    trigger.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        close(widget);
        return;
      }
      if (!NAV_KEYS.includes(event.key)) return;

      event.preventDefault();
      if (menu.hidden) {
        open(widget);
      }
      const items = getItems(widget);
      const selectedIndex = items.findIndex(function (item) {
        return item.dataset.value === select.value;
      });
      focusOptionByKey(widget, event.key, selectedIndex, true);
    });

    menu.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(widget);
        trigger.focus();
        return;
      }
      if (event.key === 'Tab') {
        close(widget);
        return;
      }
      if (!NAV_KEYS.includes(event.key)) return;

      event.preventDefault();
      const activeIndex = getItems(widget).indexOf(document.activeElement);
      focusOptionByKey(widget, event.key, activeIndex, false);
    });

    select.addEventListener('change', function () {
      refresh(widget);
    });

    const form = select.closest('form');
    if (form) {
      form.addEventListener('reset', function () {
        // O evento reset dispara antes de o navegador restaurar select.value; o setTimeout(..., 0)
        // adia o refresh para o próximo ciclo da fila de tarefas já com o estado reiniciado.
        setTimeout(function () {
          refresh(widget);
          close(widget);
        }, 0);
      });
    }

    refresh(widget);
  });

  document.addEventListener('pointerdown', function (event) {
    closeWidgetsOutside(event.target);
  });

  document.addEventListener('focusin', function (event) {
    closeWidgetsOutside(event.target);
  });

  window.addEventListener('resize', function () {
    closeAll();
  });

  // Usa fase de captura (true) porque eventos scroll em contêineres internos não fazem bubble;
  // assim qualquer rolagem da página fecha menus fixed desalinhados, ignorando rolagem do próprio menu.
  window.addEventListener('scroll', function (event) {
    const isScrollingInsideMenu = widgets.some(function (widget) {
      return widget.menu === event.target;
    });
    if (isScrollingInsideMenu) return;
    closeAll();
  }, true);
})();