// 이북 테마 · 비 오는 창 (실리태번 확장)
// 평소엔 종이 한 장처럼 본문만 보이고, 화면을 탭하면 위 메뉴줄과 아래 진행 바·입력창이 떠요.
import { extension_settings, getContext } from '../../../extensions.js';
import { saveSettingsDebounced, eventSource, event_types } from '../../../../script.js';

const KEY = 'ebookRain';
const settings = () => {
    const s = (extension_settings[KEY] ||= {});
    if (s.enabled === undefined) s.enabled = true;
    if (!['none', 'line', 'short', 'star', 'dot'].includes(s.div)) s.div = 'line';
    if (!['all', 'turn'].includes(s.at)) s.at = 'all';
    if (s.num === undefined) s.num = true;
    if (s.mute === undefined) s.mute = true;
    return s;
};
const DIVS = [['none', '없음'], ['line', 'A · 가는 실선'], ['short', 'B · 짧은 가운데 선'], ['star', 'C · ＊ ＊ ＊ (장면 전환)'], ['dot', 'D · 여백 + 점']];
const ATS = [['all', '모든 메시지 사이'], ['turn', '내 말 ↔ 캐릭터 말이 바뀔 때만']];

const IGNORE = 'a, button, input, textarea, select, label, summary, details, img, video, audio, .mes_button, .mes_buttons, .extraMesButtons, .swipe_left, .swipe_right, .swipeRightBlock, .mes_edit_buttons, .edit_textarea, .menu_button, .mes_reasoning_details, .custom-drawer';

let head = null;
let foot = null;
let bar = null;
let raf = 0;

function title() {
    try {
        const c = getContext();
        if (c.groupId) return (c.groups || []).find((g) => g.id === c.groupId)?.name || '';
        return c.name2 || '';
    } catch {
        return '';
    }
}

/** 쪽수: 지금 보이는 화면 높이를 한 쪽으로 쳐요 */
function pages() {
    const chat = document.getElementById('chat');
    if (!chat) return { cur: 0, total: 0, pct: 0 };
    const h = Math.max(1, chat.clientHeight);
    const total = Math.max(1, Math.ceil(chat.scrollHeight / h));
    const max = Math.max(1, chat.scrollHeight - h);
    const pct = Math.min(1, Math.max(0, chat.scrollTop / max));
    const cur = Math.min(total, Math.floor(chat.scrollTop / h) + 1);
    return { cur: chat.scrollTop >= max - 2 ? total : cur, total, pct: chat.scrollTop >= max - 2 ? 1 : pct };
}

function paint() {
    raf = 0;
    if (!document.body.classList.contains('ebk')) return;
    const { cur, total, pct } = pages();
    if (head) head.textContent = title();
    if (foot) foot.textContent = total ? `${cur} / ${total}` : '';
    if (bar) {
        bar.querySelector('[data-c]').textContent = String(cur || '');
        bar.querySelector('[data-t]').textContent = String(total || '');
        bar.querySelector('b').style.width = `${Math.round(pct * 1000) / 10}%`;
    }
}
const schedule = () => {
    if (!raf) raf = requestAnimationFrame(paint);
};

function setUi(on) {
    document.body.classList.toggle('ebk-ui', !!on);
    schedule();
}

function onChatClick(ev) {
    if (!document.body.classList.contains('ebk')) return;
    const t = ev.target;
    if (!(t instanceof Element) || t.closest(IGNORE)) return;
    if (String(window.getSelection?.() || '').trim()) return; // 글을 고르는 중엔 그대로
    if (document.querySelector('#chat .edit_textarea')) return setUi(true); // 메시지 고치는 중엔 메뉴를 열어 둬요
    setUi(!document.body.classList.contains('ebk-ui'));
}

function mount() {
    const sheld = document.getElementById('sheld');
    const form = document.getElementById('form_sheld');
    const chat = document.getElementById('chat');
    if (!sheld || !form || !chat) return false;
    if (!head) {
        head = document.createElement('div');
        head.id = 'ebk-head';
        foot = document.createElement('div');
        foot.id = 'ebk-foot';
        sheld.append(head, foot);
        bar = document.createElement('div');
        bar.id = 'ebk-bar';
        bar.innerHTML = '<span data-c></span><i title="눌러서 그 위치로"><b></b></i><span data-t></span>';
        form.prepend(bar);
        bar.querySelector('i').addEventListener('click', (ev) => {
            const r = ev.currentTarget.getBoundingClientRect();
            const p = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
            chat.scrollTop = p * (chat.scrollHeight - chat.clientHeight);
            schedule();
        });
        chat.addEventListener('click', onChatClick);
        chat.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule, { passive: true });
        // 입력창에 글을 쓰는 동안엔 메뉴를 닫지 않아요
        document.getElementById('send_textarea')?.addEventListener('focus', () => setUi(true));
    }
    return true;
}

/* 실리 테마에 넣어 둔 사용자 CSS(장식·이름표 등)를 이북 화면이 켜져 있는 동안만 꺼요. 끄면 그대로 돌아와요.
   실리는 테마를 바꿀 때 같은 <style id="custom-style">의 내용만 갈아 끼워서, media 속성으로 꺼 두면 계속 유지돼요. */
function muteThemeCss(mute) {
    const el = document.getElementById('custom-style');
    if (!el) return;
    if (mute) {
        if (el.dataset.ebkMuted !== '1') {
            el.dataset.ebkMedia = el.getAttribute('media') ?? '';
            el.dataset.ebkMuted = '1';
        }
        el.setAttribute('media', 'not all');
    } else if (el.dataset.ebkMuted === '1') {
        const m = el.dataset.ebkMedia;
        if (m) el.setAttribute('media', m);
        else el.removeAttribute('media');
        delete el.dataset.ebkMuted;
        delete el.dataset.ebkMedia;
    }
}

function apply() {
    const st = settings();
    const on = st.enabled !== false;
    muteThemeCss(on && st.mute);
    document.body.classList.toggle('ebk', on);
    if (on && st.num) document.body.dataset.ebkNum = '1';
    else delete document.body.dataset.ebkNum;
    if (on && st.div !== 'none') {
        document.body.dataset.ebkDiv = st.div;
        document.body.dataset.ebkAt = st.at;
    } else {
        delete document.body.dataset.ebkDiv;
        delete document.body.dataset.ebkAt;
    }
    if (!on) document.body.classList.remove('ebk-ui');
    if (on) mount();
    schedule();
}

function settingsPanel() {
    const host = document.getElementById('extensions_settings');
    if (!host || document.getElementById('ebk-settings')) return;
    const box = document.createElement('div');
    box.id = 'ebk-settings';
    box.innerHTML = `<div class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header"><b>이북 테마 · 비 오는 창</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
        <div class="inline-drawer-content">
            <label class="checkbox_label"><input type="checkbox" id="ebk-enabled"><span>켜기 — 평소엔 종이처럼 본문만, 화면을 탭하면 메뉴·입력창이 떠요</span></label>
            <label for="ebk-div" style="display:block;margin-top:8px">메시지 구분선</label>
            <select id="ebk-div" class="text_pole">${DIVS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
            <label for="ebk-at" style="display:block;margin-top:6px">구분선 넣는 곳</label>
            <select id="ebk-at" class="text_pole">${ATS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
            <label class="checkbox_label" style="margin-top:8px"><input type="checkbox" id="ebk-mute"><span>지금 실리 테마의 사용자 CSS(장식·이름표 등) 잠시 끄기 — 이북 화면이 켜져 있을 때만</span></label>
            <label class="checkbox_label" style="margin-top:8px"><input type="checkbox" id="ebk-num"><span>메시지 번호 보이기 (각 메시지 맨 아래 가운데에 작게)</span></label>
            <small style="display:block;margin-top:6px;opacity:.75">겉모양은 테마 「이북 · 비 오는 창」을 같이 고르면 시안 그대로예요.</small>
        </div></div>`;
    host.append(box);
    const cb = box.querySelector('#ebk-enabled');
    cb.checked = settings().enabled !== false;
    cb.addEventListener('change', () => {
        settings().enabled = cb.checked;
        saveSettingsDebounced();
        apply();
    });
    const mute = box.querySelector('#ebk-mute');
    mute.checked = !!settings().mute;
    mute.addEventListener('change', () => {
        settings().mute = mute.checked;
        saveSettingsDebounced();
        apply();
    });
    const num = box.querySelector('#ebk-num');
    num.checked = !!settings().num;
    num.addEventListener('change', () => {
        settings().num = num.checked;
        saveSettingsDebounced();
        apply();
    });
    for (const [id, k] of [['#ebk-div', 'div'], ['#ebk-at', 'at']]) {
        const el = box.querySelector(id);
        el.value = settings()[k];
        el.addEventListener('change', () => {
            settings()[k] = el.value;
            saveSettingsDebounced();
            apply();
        });
    }
}

jQuery(() => {
    settings();
    settingsPanel();
    apply();
    // 실리가 사용자 CSS를 나중에 만들 수도 있어서, 준비가 끝나면 한 번 더
    if (event_types.APP_READY) eventSource.on(event_types.APP_READY, apply);
    if (event_types.SETTINGS_UPDATED) eventSource.on(event_types.SETTINGS_UPDATED, () => muteThemeCss(settings().enabled !== false && settings().mute));
    eventSource.on(event_types.CHAT_CHANGED, () => {
        setUi(false);
        schedule();
    });
    // 보낸 뒤엔 다시 읽기 화면으로
    eventSource.on(event_types.MESSAGE_SENT, () => {
        document.getElementById('send_textarea')?.blur();
        setUi(false);
    });
    for (const e of [event_types.MESSAGE_RECEIVED, event_types.MESSAGE_SWIPED, event_types.MORE_MESSAGES_LOADED, event_types.CHARACTER_MESSAGE_RENDERED]) {
        if (e) eventSource.on(e, schedule);
    }
    console.log('[이북 테마] loaded');
});
