// 组织树以完整路径定位；同一组长在不同年级组长名下的节点有各自的汇总范围。
const orgLevels = [
    { key: 'base', label: '基地' }, { key: 'subjectLeader', label: '学科负责人' },
    { key: 'gradeLeader', label: '年级组长' }, { key: 'groupLeader', label: '组长' },
    { key: 'teacherId', label: '辅导' },
];
const workspace = { selected: '', tab: 'overview', metric: 'attend', mode: 'children', nodes: new Map(), expanded: new Set(['']) };
function buildOrgNodes(units, path = [], labels = []) {
    const depth = path.length, id = path.join('/'), name = labels.at(-1) || '全部架构';
    const node = { id, name, path, labels, depth, children: [] };
    workspace.nodes.set(id, node);
    if (depth === orgLevels.length) return node;
    const groups = new Map();
    for (const u of units) {
        const value = u[orgLevels[depth].key];
        if (!groups.has(value)) groups.set(value, []);
        groups.get(value).push(u);
    }
    for (const [value, members] of groups) {
        const label = depth === orgLevels.length - 1 ? members[0].teacherName : value;
        node.children.push(buildOrgNodes(members, [...path, value], [...labels, label]));
    }
    node.children.sort((a,b) => a.name.localeCompare(b.name,'zh-CN'));
    return node;
}
function resetWorkspace() {
    HXUI.drawerCloseAll();
    workspace.selected = '';
    workspace.tab = 'overview';
    workspace.mode = 'children';
    workspace.expanded = new Set(['']);
    refreshWorkspaceTree();
    document.querySelector('#cw-role').innerHTML = HX_ROLE.roleSelectHtml('cw-role-select');
    renderOrgTree();
}
function refreshWorkspaceTree() {
    const filter = state.applied;
    const units = filter.year === '26' && filter.season === 'autumn'
        ? periodOrgUnits.filter(unit => filter.periods.includes(unit.period)) : [];
    workspace.nodes.clear();
    buildOrgNodes(HX_ROLE.scopeUnits(units, 'core'));
    if (!workspace.nodes.has(workspace.selected)) {
        workspace.selected = '';
        workspace.tab = 'overview';
        workspace.mode = 'children';
    }
    workspace.expanded = new Set([...workspace.expanded].filter(id => workspace.nodes.has(id)));
}
function currentOrgNode() { return workspace.nodes.get(workspace.selected); }
function renderOrgTree() {
    const tree = document.querySelector('#cw-tree');
    const query = document.querySelector('.cw-org-search input').value.trim().toLowerCase();
    const counts = new Map();
    for (const unit of scopedUnits()) {
        const path = orgLevels.map(level => unit[level.key]);
        for (let depth = 0; depth <= path.length; depth++) {
            const id = path.slice(0, depth).join('/');
            if (!counts.has(id)) counts.set(id, { teachers: new Set(), students: new Set() });
            counts.get(id).teachers.add(unit.teacherId);
            counts.get(id).students.add(unit.id);
        }
    }
    function branch(node) {
        const children = node.children.map(branch).filter(Boolean);
        if (query && !node.labels.concat(node.name).join(' ').toLowerCase().includes(query) && !children.length) return '';
        const open = !!query || workspace.expanded.has(node.id);
        const selected = workspace.selected === node.id;
        const total = counts.get(node.id);
        const role = node.depth === orgLevels.length ? '' : orgLevels[node.depth - 1]?.label;
        return `<div class="cw-tree-row ${selected ? 'selected' : ''}" style="--depth:${node.depth}">
            <div class="cw-tree-node">${children.length && (!query || !open) ? `<button class="cw-branch" data-org-toggle="${esc(node.id)}" aria-label="${open?'收起':'展开'}${node.name}" aria-expanded="${open}">${open?'▾':'▸'}</button>` : '<span class="cw-spacer"></span>'}
            <button class="cw-org" data-org="${esc(node.id)}" aria-current="${selected}"><span>${node.name}</span>${role ? `<small>${role}</small>` : ''}</button></div>
            <span class="cw-tree-count">${(total?.teachers.size ?? 0).toLocaleString()}</span><span class="cw-tree-count">${(total?.students.size ?? 0).toLocaleString()}</span></div>
            ${open ? children.join('') : ''}`;
    }
    tree.innerHTML = branch(workspace.nodes.get('')) || '<p class="cw-hierarchy">未找到匹配的组织或人员</p>';
}
document.querySelector('.cw-org-search input').addEventListener('input', renderOrgTree);
function placeWorkspacePeriod() {
    const slot = document.querySelector('.cw-period-slot');
    const trigger = document.querySelector('#fb-range-trigger');
    const popover = document.querySelector('#fb-range-pop');
    if (!trigger || !popover) return;
    const position = slot.getBoundingClientRect();
    const bar = document.querySelector('.cw-bar');
    const offset = position.left - bar.getBoundingClientRect().left;
    trigger.style.setProperty('--cw-period-left', `${offset + 52}px`);
    popover.style.setProperty('--cw-period-left', `${offset}px`);
}

function chooseOrg(id) {
    workspace.selected = id;
    workspace.expanded.add(id);
    workspace.tab = 'overview';
    workspace.mode = workspace.nodes.get(id).depth === 4 ? 'teacher' : 'children';
    renderOrgTree();
    if (matchMedia('(max-width: 900px)').matches) setOrgPanel(false);
    render();
    window.scrollTo(0,0);
}
document.querySelector('#cw-tree').onclick = event => {
    const toggle = event.target.closest('[data-org-toggle]'), button = event.target.closest('[data-org]');
    if (toggle) {
        const id = decodeURIComponent(toggle.dataset.orgToggle);
        if (workspace.expanded.has(id)) workspace.expanded.delete(id); else workspace.expanded.add(id);
        renderOrgTree();
    } else if (button) chooseOrg(decodeURIComponent(button.dataset.org));
};
function setOrgPanel(open) {
    document.querySelector('.cw-shell').classList.toggle('org-closed', !open);
    document.querySelector('.cw-tree-toggle').setAttribute('aria-expanded', String(open));
}
const narrowOrg = matchMedia('(max-width: 900px)');
setOrgPanel(!narrowOrg.matches);
narrowOrg.addEventListener('change', event => setOrgPanel(!event.matches));
document.querySelector('.cw-tree-toggle').onclick = () => setOrgPanel(true);
document.querySelector('.cw-org-collapse').onclick = () => {
    setOrgPanel(false);
    document.querySelector('.cw-tree-toggle').focus();
};
window.addEventListener('resize', placeWorkspacePeriod);
function renderWorkspaceHeading(node) {
    const host = document.querySelector('#cw-heading');
    host.innerHTML = `<div class="cw-head"><div><h1>班课看板</h1>
        <p>${node.depth ? node.labels.join(' › ') : HX_ROLE.hasProfile() && HX_ROLE.getScope('core')==='mine' ? '全部架构 · 我的权限范围' : '全部架构'} · ${lectureScopeText(matrixAggOpt())}</p></div>${HX_ROLE.scopeSwitchHtml('core')}</div>
        ${node.depth ? '' : `<div class="cw-tabs">${[['overview','总览'],['perspective','组织透视']].map(([id,label])=>`<button data-org-tab="${id}" aria-pressed="${workspace.tab===id}">${label}</button>`).join('')}</div>`}`;
    host.onclick = event => {
        const button = event.target.closest('[data-org-tab]');
        if (button) { workspace.tab = button.dataset.orgTab; render(); }
    };
}
function renderOrgSummary(node, units, opt) {
    const key = workspace.metric, leaf = node.depth === orgLevels.length;
    const mode = leaf ? 'teacher' : workspace.mode;
    const rows = [];
    if (mode === 'children') {
        const dim = orgLevels[node.depth].key;
        const grouped = new Map();
        for (const u of units) {
            if (!grouped.has(u[dim])) grouped.set(u[dim], []);
            grouped.get(u[dim]).push(u);
        }
        for (const child of node.children) {
            const members = grouped.get(child.path.at(-1));
            if (members) rows.push({name:child.name,units:members,agg:HXD.agg(members,opt),labels:child.labels});
        }
    } else rows.push(...personRows(units,mode,key,opt,units));
    const people = mode !== 'children';
    const host = document.querySelector('#main');
    host.innerHTML = `${HXUI.filterBarV9Html(state,FB_CFG)}
        <section class="cw-card"><h2>当前范围汇总</h2>${drawerMetricCardsHtml(HXD.agg(units,opt),key)}</section>
        <section class="cw-card"><div class="cw-list-head"><h2>${leaf?'个人表现':'组织对比'}</h2>${leaf?'':`<div class="hx-seg">${[['children','组织下一层'],['group','按组长'],['teacher','按辅导']].map(([id,title])=>`<button data-compare="${id}" class="${mode===id?'active':''}">${title}</button>`).join('')}</div>`}</div>
        <div class="cw-scroll"><table class="cw-table"><thead><tr><th>${people?'人员 / 比较范围':orgLevels[node.depth]?.label}</th>${people?'<th>全国排名 / 辅助排名</th>':''}${ALL_KEYS.map(k=>`<th class="${key===k?'cw-focus':''}">${M[k].name}</th>`).join('')}</tr></thead>
        <tbody>${rows.map((row,i)=>`<tr data-compare-row="${i}"><td><button type="button">${row.name}</button>${people?`<small>${row.contextLabel}</small>`:''}</td>${people?`<td>${tableRankHtml(row)}${row.risk?`<span class="hx-risk-badge">${riskLabel(key)}</span>`:''}</td>`:''}${ALL_KEYS.map(k=>`<td class="${key===k?'cw-focus':''}">${fmtM(k,M[k].num(row.agg))}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="10">当前筛选范围暂无数据</td></tr>'}</tbody></table></div></section>
        ${node.depth?'<div id="matrix"></div>':''}`;
    host.querySelectorAll('[data-drawer-metric]').forEach(b=>b.onclick=()=>{workspace.metric=b.dataset.drawerMetric;render();});
    host.querySelectorAll('[data-compare]').forEach(b=>b.onclick=()=>{workspace.mode=b.dataset.compare;render();});
    host.querySelectorAll('[data-compare-row]').forEach(b=>b.onclick=()=>{
        const row=rows[Number(b.dataset.compareRow)];
        if (people) openPersonDrawer(row,mode,key,opt,units,node.labels.join(' / ')||'组织透视');
        else openScopeDrawer({name:row.name,path:row.labels,units:row.units,children:[]},key,{opt,source:node.depth?'节点汇总':'组织透视'});
    });
    if (node.depth) renderCourseMatrix(units,opt);
    HXUI.bindFilterBarV9(state,FB_CFG);
    placeWorkspacePeriod();
}
resetWorkspace();
render();

// 桌面收起为图标栏，窄屏从顶栏打开；两个入口共享展开状态。
function initWorkspaceMenu() {
    const shell = document.querySelector('.cw-shell');
    const menu = document.querySelector('#cw-menu');
    const toggles = document.querySelectorAll('.cw-menu-switch');
    const narrow = matchMedia('(max-width: 900px)');
    let desktopOpen = window.innerWidth >= 1100;
    try {
        const saved = localStorage.getItem('hx-class-workspace-menu');
        if (saved !== null) desktopOpen = saved === 'open';
    } catch {}
    function show(open) {
        shell.classList.toggle('menu-compact', !open);
        const label = open ? '收起功能菜单' : '展开功能菜单';
        for (const button of toggles) {
            button.setAttribute('aria-expanded', String(open));
            button.setAttribute('aria-label', label);
            button.title = label;
        }
    }
    function closeMobile() {
        show(false);
        if (menu.contains(document.activeElement)) toggles[0].focus();
    }
    for (const button of toggles) {
        button.addEventListener('click', () => {
            const open = shell.classList.contains('menu-compact');
            if (narrow.matches && !open) return closeMobile();
            show(open);
            if (!narrow.matches) {
                desktopOpen = open;
                try { localStorage.setItem('hx-class-workspace-menu', open ? 'open' : 'closed'); } catch {}
            }
        });
    }
    document.addEventListener('pointerdown', event => {
        if (narrow.matches && !shell.classList.contains('menu-compact') && !event.target.closest('#cw-menu,.cw-menu-switch')) closeMobile();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && narrow.matches && !shell.classList.contains('menu-compact')) closeMobile();
    });
    const syncViewport = () => show(!narrow.matches && desktopOpen);
    narrow.addEventListener('change', syncViewport);
    syncViewport();
}
initWorkspaceMenu();
