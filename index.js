// Copyright (C) 2026 Tatsukini
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Tatsukini-Neon-Module-Groups — 把不同模块划进同一模块组，统一管理
// 「模块外观」与「位置与尺寸」。模块专属参数不归本插件管。

const STORAGE_KEY = 'groups.v1';
const APPEARANCE_KEYS = ['opacity', 'bgOpacity', 'chartOpacity', 'rotation', 'color', 'hidden'];

let appContext = null;
let storage = null;

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function loadState() {
  const raw = storage?.get(STORAGE_KEY, null);
  const state = raw && typeof raw === 'object' && Array.isArray(raw.groups)
    ? raw
    : { version: 1, groups: [], activeGroupId: null };
  state.groups = state.groups.filter((g) => g && typeof g.id === 'string');
  for (const group of state.groups) {
    group.members = Array.isArray(group.members) ? group.members.filter((id) => typeof id === 'string') : [];
    group.style = group.style && typeof group.style === 'object' ? group.style : null;
    group.size = group.size && typeof group.size === 'object' ? group.size : null;
  }
  return state;
}

function saveState(state) {
  storage?.set(STORAGE_KEY, state);
}

function activeGroup(state) {
  return state.groups.find((g) => g.id === state.activeGroupId) || null;
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else if (key === 'type') node.type = value;
    else node.setAttribute(key, value);
  }
  if (text) node.textContent = text;
  return node;
}

function captureStyle(mod) {
  const style = {};
  for (const key of APPEARANCE_KEYS) {
    if (mod[key] === undefined) continue;
    style[key] = key === 'hidden' ? mod[key] === true : mod[key];
  }
  return style;
}

/** 应用组内统一管理：只碰外观与几何，模块专属参数一律不碰。 */
function applyToMembers(state, group, env, patchFor) {
  const members = new Set(group.members);
  const targets = env.modules().filter((m) => members.has(m.id));
  if (!targets.length) {
    env.toast('组里还没有模块', 'error');
    return 0;
  }
  let changed = 0;
  for (const mod of targets) {
    const patch = patchFor(mod, targets);
    if (patch && Object.keys(patch).length) {
      if (env.updateModule(mod.id, patch)) changed += 1;
    }
  }
  saveState(state);
  return changed;
}

const STYLE = `
.mg-toolbar { display: flex; gap: 6px; align-items: center; margin-bottom: 8px; }
.mg-select { flex: 1 1 auto; min-width: 0; height: 24px; padding: 0 6px; font-size: 10px;
  background: rgba(255,255,255,.04); color: #e9dbe4; border: 1px solid rgba(255,255,255,.12); border-radius: 4px; }
.mg-btn { white-space: nowrap; }
.mg-btn[disabled] { opacity: .4; pointer-events: none; }
.mg-hint { margin: 6px 0 0; font-size: 9px; line-height: 1.6; color: #7e6a77; }
.mg-members { display: flex; flex-direction: column; gap: 3px; margin: 8px 0; }
.mg-member { display: flex; align-items: center; gap: 8px; padding: 4px 6px; border-radius: 4px;
  background: rgba(255,255,255,.03); font-size: 10px; color: #cbb9c4; }
.mg-member.active { background: rgba(255,79,139,.14); color: #fff; }
.mg-member-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mg-member-meta { flex: 0 0 auto; font: 8px var(--mono, monospace); color: #7e6a77; }
.mg-member-remove { flex: 0 0 auto; width: 18px; height: 18px; line-height: 1; border: none; border-radius: 3px;
  background: transparent; color: #8d7683; cursor: pointer; }
.mg-member-remove:hover { background: rgba(255,100,110,.2); color: #ff8793; }
.mg-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
`;

function renderPanel(env) {
  const state = loadState();
  const container = env.container;
  container.innerHTML = '';
  const styleNode = document.createElement('style');
  styleNode.dataset.mgStyle = '1';
  styleNode.textContent = STYLE;
  container.appendChild(styleNode);
  const selected = env.selected();
  const modules = env.modules();

  const toolbar = el('div', { class: 'mg-toolbar' });
  const select = el('select', { class: 'mg-select' });
  for (const group of state.groups) {
    const option = el('option', { value: group.id }, `${group.name} · ${group.members.length}`);
    if (group.id === state.activeGroupId) option.selected = true;
    select.appendChild(option);
  }
  if (!state.groups.length) {
    const option = el('option', { value: '' }, '还没有模块组');
    select.appendChild(option);
  }
  select.addEventListener('change', () => {
    state.activeGroupId = select.value || null;
    saveState(state);
    env.refresh();
  });
  toolbar.appendChild(select);
  toolbar.appendChild(el('button', { type: 'button', class: 'mini-action mg-btn', 'data-mg': 'new' }, '新建组'));
  toolbar.appendChild(el('button', { type: 'button', class: 'mini-action mg-btn', 'data-mg': 'rename' }, '重命名'));
  toolbar.appendChild(el('button', { type: 'button', class: 'mini-action mg-btn', 'data-mg': 'delete' }, '删除组'));
  container.appendChild(toolbar);

  const group = activeGroup(state);
  if (!group) {
    container.appendChild(el('p', { class: 'mg-hint' }, '新建一个组，然后把模块逐个加进来。组内统一管理「模块外观」与「位置与尺寸」，模块专属参数不受影响。'));
    bindToolbar(container, env, state, null);
    return;
  }

  const count = group.members.length;
  const list = el('div', { class: 'mg-members' });
  const byId = new Map(modules.map((m) => [m.id, m]));
  for (const id of group.members) {
    const mod = byId.get(id);
    const row = el('div', { class: 'mg-member' + (id === selected ? ' active' : '') });
    row.appendChild(el('span', { class: 'mg-member-name' }, mod ? (mod.title || mod.type) : '（模块已删除）'));
    row.appendChild(el('span', { class: 'mg-member-meta' }, mod ? `${mod.w}×${mod.h} · ${Math.round(mod.x)},${Math.round(mod.y)}` : '—'));
    const remove = el('button', { type: 'button', class: 'mg-member-remove', 'data-mg-remove': id }, '×');
    row.appendChild(remove);
    list.appendChild(row);
  }
  if (!count) list.appendChild(el('p', { class: 'mg-hint' }, '组里还没有模块。选中一个模块后点「加入当前模块」。'));
  container.appendChild(list);

  const actions = el('div', { class: 'mg-actions' });
  const addBtn = el('button', { type: 'button', class: 'mini-action mg-btn', 'data-mg': 'add' }, '加入当前模块');
  if (!selected) addBtn.setAttribute('disabled', 'disabled');
  actions.appendChild(addBtn);
  actions.appendChild(el('button', { type: 'button', class: 'mini-action mg-btn', 'data-mg': 'capture' }, '采集当前模块样式'));
  actions.appendChild(el('button', { type: 'button', class: 'mini-action mg-btn', 'data-mg': 'style' }, '统一外观'));
  actions.appendChild(el('button', { type: 'button', class: 'mini-action mg-btn', 'data-mg': 'size' }, '统一尺寸'));
  actions.appendChild(el('button', { type: 'button', class: 'mini-action mg-btn', 'data-mg': 'align-left' }, '左对齐'));
  actions.appendChild(el('button', { type: 'button', class: 'mini-action mg-btn', 'data-mg': 'align-top' }, '顶对齐'));
  actions.appendChild(el('button', { type: 'button', class: 'mini-action mg-btn', 'data-mg': 'space-h' }, '水平等距'));
  container.appendChild(actions);

  const style = group.style;
  container.appendChild(el('p', { class: 'mg-hint' }, style
    ? `已采集样式：透明度 ${Math.round((style.opacity ?? 1) * 100)}% · 窗口 ${Math.round((style.bgOpacity ?? 1) * 100)}% · 图表 ${Math.round((style.chartOpacity ?? 1) * 100)}% · 旋转 ${Math.round(style.rotation || 0)}°`
    : '还没采集样式。点「采集当前模块样式」后，就能把这份外观套到组内所有模块。'));

  bindToolbar(container, env, state, group);
  container.onclick = (event) => {
    const remove = event.target.closest('[data-mg-remove]');
    if (!remove) return;
    group.members = group.members.filter((id) => id !== remove.dataset.mgRemove);
    saveState(state);
    env.refresh();
  };
}

function bindToolbar(container, env, state, group) {
  container.querySelectorAll('[data-mg]').forEach((btn) => {
    btn.addEventListener('click', () => runAction(btn.dataset.mg, env, state, group));
  });
}

function runAction(action, env, state, group) {
  const selected = env.selected();
  const modules = env.modules();
  const selectedMod = modules.find((m) => m.id === selected) || null;

  if (action === 'new') {
    const name = `组 ${state.groups.length + 1}`;
    const next = { id: uid('group'), name, members: [], style: null, size: null };
    state.groups.push(next);
    state.activeGroupId = next.id;
    saveState(state);
    env.toast(`已新建「${name}」`, 'success');
    env.refresh();
    return;
  }
  if (!group) return;

  if (action === 'rename') {
    const name = window.prompt('模块组名称', group.name);
    if (name && name.trim()) {
      group.name = name.trim().slice(0, 24);
      saveState(state);
      env.refresh();
    }
    return;
  }
  if (action === 'delete') {
    state.groups = state.groups.filter((g) => g.id !== group.id);
    state.activeGroupId = state.groups[0]?.id || null;
    saveState(state);
    env.toast('模块组已删除', 'info');
    env.refresh();
    return;
  }
  if (action === 'add') {
    if (!selectedMod) return;
    if (group.members.includes(selectedMod.id)) {
      env.toast('这个模块已经在组里了', 'info');
      return;
    }
    group.members.push(selectedMod.id);
    saveState(state);
    env.refresh();
    return;
  }
  if (action === 'capture') {
    if (!selectedMod) {
      env.toast('先选中一个模块再采集样式', 'error');
      return;
    }
    group.style = captureStyle(selectedMod);
    group.size = { w: selectedMod.w, h: selectedMod.h };
    saveState(state);
    env.toast('已采集当前模块的外观与尺寸', 'success');
    env.refresh();
    return;
  }
  if (action === 'style') {
    if (!group.style) {
      env.toast('先采集一份样式', 'error');
      return;
    }
    const n = applyToMembers(state, group, env, () => ({ ...group.style }));
    env.toast(`已把外观套到 ${n} 个模块`, 'success');
    env.refresh();
    return;
  }
  if (action === 'size') {
    if (!group.size) {
      env.toast('先采集一份尺寸', 'error');
      return;
    }
    const n = applyToMembers(state, group, env, () => ({ w: group.size.w, h: group.size.h }));
    env.toast(`已把尺寸套到 ${n} 个模块`, 'success');
    env.refresh();
    return;
  }
  if (action === 'align-left' || action === 'align-top') {
    const members = new Set(group.members);
    const targets = modules.filter((m) => members.has(m.id));
    if (!targets.length) {
      env.toast('组里还没有模块', 'error');
      return;
    }
    const axis = action === 'align-left' ? 'x' : 'y';
    const base = Math.min(...targets.map((m) => m[axis]));
    const n = applyToMembers(state, group, env, (mod) => ({ [axis]: base }));
    env.toast(`已${action === 'align-left' ? '左' : '顶'}对齐 ${n} 个模块`, 'success');
    env.refresh();
    return;
  }
  if (action === 'space-h') {
    const members = new Set(group.members);
    const targets = modules.filter((m) => members.has(m.id)).sort((a, b) => a.x - b.x);
    if (targets.length < 3) {
      env.toast('至少要有 3 个模块才谈得上等距', 'info');
      return;
    }
    const first = targets[0];
    const last = targets[targets.length - 1];
    const totalWidth = targets.reduce((sum, m) => sum + m.w, 0);
    const span = (last.x + last.w) - first.x;
    const gap = (span - totalWidth) / (targets.length - 1);
    let cursor = first.x;
    const patches = new Map();
    for (const mod of targets) {
      patches.set(mod.id, { x: Math.round(cursor) });
      cursor += mod.w + gap;
    }
    const n = applyToMembers(state, group, env, (mod) => patches.get(mod.id) || null);
    env.toast(`已让 ${n} 个模块水平等距`, 'success');
    env.refresh();
  }
}

export async function activate(context) {
  appContext = context;
  storage = context.storage;
  context.registerInspectorSection({
    id: 'groups',
    label: '模块组管理',
    code: 'MODULE GROUPS',
    mount(env) {
      renderPanel(env);
    },
  });
}

export async function deactivate() {
  appContext = null;
  storage = null;
}
