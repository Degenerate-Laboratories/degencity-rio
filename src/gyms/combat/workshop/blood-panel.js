import { BLOOD_CONTROLS, DEFAULT_BLOOD } from './blood-settings.js';

const decimals = new Intl.NumberFormat('en', { maximumSignificantDigits: 3 });
const multiplier = value => decimals.format(value) + '×';

export function initBloodPanel(game) {
  const card = document.getElementById('blood-card');
  const fields = document.getElementById('blood-fields');
  const template = document.getElementById('blood-field-template');
  const restore = document.getElementById('blood-defaults');
  const rows = [];
  for (const { key, label, min, max, description } of BLOOD_CONTROLS) {
    const row = template.content.firstElementChild.cloneNode(true);
    const input = row.querySelector('input');
    const value = row.querySelector('output');
    input.id = 'blood-' + key;
    // Twenty keyboard increments double the effect. Zero is exactly 1×.
    input.min = Math.log2(min);
    input.max = Math.log2(max);
    input.step = .05;
    const caption = row.querySelector('label');
    caption.htmlFor = input.id;
    caption.textContent = label;
    const hint = row.querySelector('p');
    hint.id = input.id + '-hint';
    hint.textContent = description;
    input.setAttribute('aria-describedby', hint.id);
    value.htmlFor.add(input.id);
    const [low, high] = row.querySelectorAll('.blood-range span');
    low.textContent = multiplier(min);
    high.textContent = multiplier(max);
    input.addEventListener('input', () => {
      game.changeSetting('blood', { ...game.settings.blood, [key]: 2 ** input.valueAsNumber });
    });
    fields.append(row);
    rows.push({ key, input, value });
  }
  function show(blood) {
    for (const { key, input, value } of rows) {
      input.value = Math.log2(blood[key]);
      input.setAttribute('aria-valuetext', decimals.format(blood[key]) + ' times the workshop default');
      value.value = multiplier(blood[key]);
    }
  }
  restore.addEventListener('click', () => game.changeSetting('blood', { ...DEFAULT_BLOOD }));
  card.addEventListener('keydown', event => {
    // Keep native slider keys active while suppressing the room's tool shortcuts.
    event.stopPropagation();
    if (event.key === 'Escape') {
      card.open = false;
      card.querySelector('summary').focus();
    }
  });
  game.events.on('blood-settings', show);
  show(game.settings.blood);
}
