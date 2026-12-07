/** Authentication, routing, socket synchronization, accounts, and presence. */

// ---------------- Join flow ----------------
const roleDmButton = getRequiredButton('role-dm');
const rolePlayerButton = getRequiredButton('role-player');
const authLoginButton = getRequiredButton('auth-login');
const authRegisterButton = getRequiredButton('auth-register');
const dmPinField = getRequiredElement<HTMLElement>('#dm-pin-field');
const playerAuthFields = getRequiredElement<HTMLElement>('#player-auth-fields');
const nameField = getRequiredElement<HTMLElement>('#name-field');
const joinError = getRequiredElement<HTMLElement>('#join-error');
const confirmPasswordField = getRequiredElement<HTMLElement>('#confirm-password-field');
const passwordInput = getRequiredInput('password-input');
const authHelp = getRequiredElement<HTMLElement>('#auth-help');
const joinButton = getRequiredButton('join-btn');
const nameInput = getRequiredInput('name-input');
const usernameInput = getRequiredInput('username-input');
const confirmPasswordInput = getRequiredInput('confirm-password-input');
const dmPinInput = getRequiredInput('dm-pin-input');
const inviteCodeInput = getRequiredInput('invite-code-input');
const inviteCodeField = getRequiredElement<HTMLElement>('#invite-code-field');
const roomSwitcher = getRequiredElement<HTMLSelectElement>('#room-switcher');
const roomSwitcherWrap = getRequiredElement<HTMLElement>('#room-switcher-wrap');

roleDmButton.onclick = () => setRole('dm');
rolePlayerButton.onclick = () => setRole('player');
authLoginButton.onclick = () => setAuthMode('login');
authRegisterButton.onclick = () => setAuthMode('register');
function setRole(role: 'dm' | 'player') {
  myRole = role;
  roleDmButton.classList.toggle('active', role === 'dm');
  rolePlayerButton.classList.toggle('active', role === 'player');
  roleDmButton.setAttribute('aria-pressed', String(role === 'dm'));
  rolePlayerButton.setAttribute('aria-pressed', String(role === 'player'));
  dmPinField.classList.toggle('hidden', role !== 'dm');
  playerAuthFields.classList.toggle('hidden', role !== 'player');
  nameField.classList.toggle('hidden', role === 'player' && authMode === 'login');
  inviteCodeField.classList.toggle('hidden', role !== 'player');
  joinError.textContent = '';
}

function setAuthMode(mode: 'login' | 'register') {
  authMode = mode;
  authLoginButton.classList.toggle('active', mode === 'login');
  authRegisterButton.classList.toggle('active', mode === 'register');
  authLoginButton.setAttribute('aria-pressed', String(mode === 'login'));
  authRegisterButton.setAttribute('aria-pressed', String(mode === 'register'));
  nameField.classList.toggle('hidden', myRole === 'player' && mode === 'login');
  confirmPasswordField.classList.toggle('hidden', mode !== 'register');
  inviteCodeField.classList.toggle('hidden', myRole !== 'player');
  passwordInput.autocomplete = mode === 'register' ? 'new-password' : 'current-password';
  authHelp.textContent = mode === 'register'
    ? 'Create one account with a player invitation from your DM. This device will stay signed in for 30 days.'
    : 'Sign in from any device. Use a room invitation to join another room. This device will stay signed in for 30 days; if you forget your password, ask the DM to reset it.';
  joinError.textContent = '';
}

joinButton.onclick = async () => {
  myUsername = usernameInput.value.trim();
  const password = passwordInput.value;
  myName = nameInput.value.trim() || (myRole === 'dm' ? 'The DM' : myUsername);
  if (myRole === 'player' && authMode === 'register' && password !== confirmPasswordInput.value) {
    joinError.textContent = 'Those passwords do not match.';
    return;
  }
  joinButton.disabled = true;
  joinButton.textContent = 'Entering…';
  joinError.textContent = '';
  try {
    const response = await fetch('/api/auth/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: myRole,
        name: myName,
        username: myUsername,
        password,
        authMode,
        dmPin: dmPinInput.value,
        inviteCode: inviteCodeInput.value.trim(),
        roomId: selectedRoomId
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(result.message || 'Could not join the table.');
    if (result.roomId && String(result.roomId) !== selectedRoomId) {
      localStorage.setItem('humblewood.roomId', String(result.roomId));
      window.location.reload();
      return;
    }
    awaitingSessionResume = true;
    socket.disconnect();
    socket.connect();
  } catch (error) {
    awaitingSessionResume = false;
    joinButton.disabled = false;
    joinButton.textContent = 'Enter the Wood';
    joinError.textContent = error.message || 'Could not join the table.';
  }
};

dmPinInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') joinButton.click();
});
passwordInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') joinButton.click();
});
confirmPasswordInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') joinButton.click();
});

socket.on('identify:result', result => {
  joinButton.disabled = false;
  joinButton.textContent = 'Enter the Wood';
  if (!result.ok) {
    joinError.textContent = result.message || 'Could not join the table.';
    return;
  }
  awaitingSessionResume = false;
  myRole = result.role;
  if (result.roomId && String(result.roomId) !== selectedRoomId) {
    localStorage.setItem('humblewood.roomId', String(result.roomId));
    window.location.reload();
    return;
  }
  myName = result.name;
  myUsername = result.username || '';
  if (myRole === 'player') authMode = 'login';
  joined = true;
  passwordInput.value = '';
  confirmPasswordInput.value = '';
  dmPinInput.value = '';
  inviteCodeInput.value = '';
  getRequiredElement<HTMLElement>('#join-screen').style.display = 'none';
  getRequiredElement<HTMLElement>('#app').style.display = 'flex';
  document.body.setAttribute('data-role', myRole);
  getRequiredElement<HTMLElement>('#my-role-pill').textContent = myRole === 'dm' ? 'Dungeon Master' : `Player · ${myName}`;
  if (myRole !== 'dm') {
    dmPrivateRollsEnabled = false;
    privateRollLog = [];
    if (router.current === 'library') router.navigate('map');
  }
  renderDmPrivateRollMode();
  if (myRole === 'dm') socket.emit('accounts:list');
  void refreshRoomSwitcher(result.roomId);
});

async function refreshRoomSwitcher(activeRoomId?: number | null) {
  try {
    const response = await fetch('/api/rooms', { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) return;
    const result = await response.json();
    if (!Array.isArray(result.rooms)) return;
    roomSwitcher.innerHTML = '';
    result.rooms.forEach((room: { id: number | null; name: string }) => {
      const option = document.createElement('option');
      option.value = room.id == null ? '' : String(room.id);
      option.textContent = room.name;
      roomSwitcher.appendChild(option);
    });
    const selected = activeRoomId ?? result.activeRoomId ?? selectedRoomId;
    roomSwitcher.value = selected == null ? '' : String(selected);
    roomSwitcherWrap.classList.toggle('hidden', result.rooms.length < 2 && myRole !== 'dm');
  } catch (error) {
    console.warn('Room list could not be loaded:', error.message);
  }
}

roomSwitcher.addEventListener('change', async () => {
  const nextRoomId = roomSwitcher.value;
  if (!nextRoomId || nextRoomId === selectedRoomId) return;
  roomSwitcher.disabled = true;
  try {
    const response = await fetch('/api/rooms/active', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: Number(nextRoomId) })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(result.message || 'That room could not be selected.');
    localStorage.setItem('humblewood.roomId', nextRoomId);
    window.location.reload();
  } catch (error) {
    roomSwitcher.disabled = false;
    showToast(error.message || 'That room could not be selected.');
    void refreshRoomSwitcher();
  }
});

getRequiredButton('create-room-btn').onclick = async () => {
  const name = window.prompt('What should this room be called?')?.trim();
  if (!name) return;
  const button = getRequiredButton('create-room-btn');
  button.disabled = true;
  try {
    const response = await fetch('/api/rooms', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(result.message || 'That room could not be created.');
    const activeResponse = await fetch('/api/rooms/active', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: result.room.id })
    });
    const activeResult = await activeResponse.json().catch(() => ({}));
    if (!activeResponse.ok || !activeResult.ok) throw new Error(activeResult.message || 'The new room was created but could not be opened.');
    localStorage.setItem('humblewood.roomId', String(result.room.id));
    window.location.reload();
  } catch (error) {
    button.disabled = false;
    showToast(error.message || 'That room could not be created.');
    void refreshRoomSwitcher();
  }
};

socket.on('connect', () => {
  socket.emit('session:resume');
});
socket.on('session:result', result => {
  if (result.ok || !awaitingSessionResume) return;
  awaitingSessionResume = false;
  joinButton.disabled = false;
  joinButton.textContent = 'Enter the Wood';
  joinError.textContent = 'Your login succeeded, but the saved session could not be restored. Please try again.';
});

// ---------------- Frontend routes ----------------
const router = window.HumblewoodRouter.createRouter({
  routes: {
    map: { path: '/map', title: 'Map' },
    characters: { path: '/characters', title: 'Characters' },
    almanac: { path: '/almanac', title: 'Humble Almanac' },
    jukebox: { path: '/jukebox', title: 'Jukebox' },
    library: { path: '/library', title: 'DM Library' },
    dice: { path: '/dice', title: 'Dice' }
  },
  onRoute: renderRoute
});

window.HumblewoodAlmanac.mount(window.HumblewoodAlmanacData);

getRequiredButton('topbar-roll-btn').onclick = () => switchView('dice');
getRequiredButton('topbar-logout-btn').onclick = async () => {
  const button = getRequiredButton('topbar-logout-btn');
  button.disabled = true;
  button.textContent = 'Logging out…';
  try {
    await fetch('/api/auth/session', { method: 'DELETE', credentials: 'same-origin' });
    window.location.reload();
  } catch {
    button.disabled = false;
    button.textContent = 'Log out';
    showToast('Could not log out. Please check your connection and try again.');
  }
};

function updateMainNavIndicator(viewName: string) {
  const nav = document.querySelector('nav.tabs') as HTMLElement | null;
  const indicator = nav?.querySelector('.main-nav-indicator') as HTMLElement | null;
  const activeButton = nav?.querySelector(`[data-view="${viewName}"]`) as HTMLElement | null;
  if (!nav || !indicator || !activeButton) return;

  const navRect = nav.getBoundingClientRect();
  const buttonRect = activeButton.getBoundingClientRect();
  indicator.style.width = `${buttonRect.width}px`;
  indicator.style.transform = `translateX(${buttonRect.left - navRect.left - 20}px)`;
}

function renderRoute(viewName: string, route: HumblewoodRoute) {
  if (viewName === 'library' && myRole !== 'dm') {
    router.navigate('map');
    return;
  }
  document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.view === viewName));
  document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach(btn => {
    if (btn.dataset.view === viewName) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  document.querySelectorAll('.view').forEach(view => view.classList.toggle('active', view.id === 'view-' + viewName));
  document.title = `${route.title} · The Humblewood Table`;
  window.requestAnimationFrame(() => updateMainNavIndicator(viewName));
  if (viewName === 'dice') refreshCharacterRoller();
}

function switchView(viewName: string) {
  router.navigate(viewName);
}

router.start();
window.addEventListener('resize', () => {
  const active = document.querySelector('nav.tabs .tab-btn.active');
  if (active) updateMainNavIndicator(active.getAttribute('data-view') || 'map');
});

// ---------------- Socket state sync ----------------
socket.on('state:full', (s) => {
  state = s;
  if (shopPurchaseCharacterName && !state.characters?.[shopPurchaseCharacterName]?.canManage) {
    shopPurchaseCharacterName = '';
  }
  onlineUsers = Array.isArray(s.onlineUsers) ? s.onlineUsers : [];
  renderMap();
  renderDoodleCorner();
  renderTokenTray();
  renderNpcRoster();
  renderSavedScenes();
  renderPlayerSidebar();
  renderDmSidebarSummary();
  renderCharacters();
  renderJukebox();
  renderLibrary();
  renderDmNotifications();
  renderOnlineUsers();
  renderSharedHandout();
  renderRollLog();
  renderInitiative();
  refreshCharacterRoller();
  if (activeCombatTarget) renderCombatManager();
});

socket.on('scene:update', (scene) => {
  if (!state) return;
  state.scene = scene;
  renderMap();
  renderDoodleCorner();
  renderTokenTray();
  renderSavedScenes();
  renderDmSidebarSummary();
});
socket.on('scene:doodle:add', (path) => { if (state) { state.scene.doodlePaths.push(path); drawDoodlePath(path); } });
socket.on('scene:doodle:clear', () => { if (state) { state.scene.doodlePaths = []; clearDoodleCanvas(); } });
socket.on('scene:doodle:redrawAll', (paths) => { if (state) { state.scene.doodlePaths = paths || []; redrawAllDoodles(); } });
socket.on('scene:fog:update', ({ enabled, shapes }) => {
  if (!state) return;
  state.scene.fogEnabled = !!enabled;
  state.scene.fogShapes = Array.isArray(shapes) ? shapes : [];
  updateMapPermissionControls();
  renderFog();
});
socket.on('scene:dirty', ({ dirty }) => {
  if (!state) return;
  state.sceneDirty = !!dirty;
  renderSavedScenes();
});

socket.on('token:add', (t) => {
  state.tokens.push(t);
  renderTokenTray();
  renderMapTokens();
  renderNpcRoster();
  renderDmSidebarSummary();
  renderCharacters();
});
socket.on('token:move', ({ id, x, y }) => {
  const t = state.tokens.find(t => t.id === id);
  if (t) { t.x = x; t.y = y; }
  const el = document.querySelector(`.token-on-map[data-id="${id}"]`);
  if (el) { el.style.left = x + 'px'; el.style.top = y + 'px'; }
});
socket.on('token:update', (updated) => {
  const idx = state.tokens.findIndex(t => t.id === updated.id);
  if (idx === -1) state.tokens.push(updated);
  else state.tokens[idx] = { ...state.tokens[idx], ...updated };
  renderMapTokens(); renderTokenTray();
  renderNpcRoster();
  renderDmSidebarSummary();
  if (activeCombatTarget?.type === 'npc' && activeCombatTarget.id === updated.id) renderCombatManager();
});
socket.on('token:remove', ({ id }) => {
  state.tokens = state.tokens.filter(t => t.id !== id);
  if (activeCombatTarget?.type === 'npc' && activeCombatTarget.id === id) closeCombatManager();
  renderMapTokens(); renderTokenTray();
  renderNpcRoster();
  renderDmSidebarSummary();
  renderCharacters();
});

socket.on('npcs:update', npcs => {
  state.npcs = npcs || {};
  renderNpcRoster();
  renderDmSidebarSummary();
  renderCharacters();
  refreshCharacterRoller();
  if (activeCombatTarget?.type === 'npc') renderCombatManager();
});
socket.on('library:update', library => {
  if (!state) return;
  state.library = library || { folders: [], files: [], broadcast: null };
  renderLibrary();
  renderSharedHandout();
});
socket.on('library:broadcast', broadcast => {
  if (!state) return;
  state.library = state.library || { folders: [], files: [], broadcast: null };
  state.library.broadcast = broadcast || null;
  renderSharedHandout();
  if (broadcast) showToast(`Shared “${broadcast.name}” with the table.`);
});
socket.on('notifications:update', notifications => {
  if (!state || myRole !== 'dm') return;
  const previousIds = new Set((state.notifications || []).map(notification => notification.id));
  state.notifications = Array.isArray(notifications) ? notifications : [];
  const hasNew = state.notifications.some(notification => !previousIds.has(notification.id));
  if (hasNew) dmNotificationsOpen = true;
  renderDmNotifications();
  if (hasNew) showToast('New private table notification.');
});
socket.on('safety:submitted', ({ cooldown } = {}) => {
  const button = getRequiredButton('player-safety-btn');
  button.disabled = true;
  button.textContent = cooldown ? 'Break request sent' : 'Break requested';
  clearTimeout(safetyButtonTimer);
  safetyButtonTimer = setTimeout(() => {
    button.disabled = false;
    button.textContent = '⏸ Need a break';
  }, 30000);
  showToast('The DM has been notified privately. Please take the space you need.');
});
socket.on('question:submitted', () => {
  questionSubmitting = false;
  const button = getRequiredButton('player-question-submit');
  button.disabled = false;
  button.textContent = 'Send question';
  getRequiredElement<HTMLTextAreaElement>('#player-question-input').value = '';
  getRequiredInput('player-question-anonymous').checked = false;
  closePlayerQuestion();
  showToast('Your question was sent privately to the DM.');
});
socket.on('scenes:update', scenes => { state.savedScenes = scenes || []; renderSavedScenes(); });
socket.on('scene:active', ({ name }) => { state.activeSceneName = name || null; renderSavedScenes(); renderDmSidebarSummary(); });
socket.on('scene:saved', ({ name }) => showToast(`Saved scene “${name}”.`));
socket.on('scene:loaded', ({ name }) => showToast(`Loaded scene “${name}”.`));
socket.on('scene:deleted', ({ name }) => showToast(`Deleted saved scene “${name}”.`));
socket.on('npc:saved', ({ id, name }) => {
  resetNpcEditor();
  if (editingNpcSheetId === id || (editingNpcSheetId === '__new__' && state.npcs?.[id])) {
    editingNpcSheetId = null;
    getElementById('sheet-editor').classList.add('hidden');
  }
  showToast(`Saved ${name}.`);
});
socket.on('npc:deleted', ({ id, name }) => {
  if (editingNpcId === id) resetNpcEditor();
  if (editingNpcSheetId === id) {
    editingNpcSheetId = null;
    getElementById('sheet-editor').classList.add('hidden');
  }
  showToast(`Deleted ${name}.`);
});

socket.on('jukebox:update', (j) => { state.jukebox = j; renderJukebox(); });
socket.on('character:update', (sheet) => {
  state.characters[sheet.name] = sheet;
  renderCharacters();
  renderPlayerSidebar();
  renderInitiative();
  refreshCharacterRoller();
  if (activeCombatTarget?.type === 'character' && activeCombatTarget.id === sheet.name) renderCombatManager();
});
socket.on('shop:stock:update', shopStock => {
  if (!state) return;
  state.shopStock = shopStock || {};
  postShopContext();
});
socket.on('shop:purchase:result', result => {
  postShopMessage({ type: 'humblewood:shop-purchase-result', ...result });
  showToast(result.message || (result.ok ? 'Purchase complete.' : 'Purchase could not be completed.'));
});
socket.on('character:remove', ({ name }) => {
  delete state.characters[name];
  if (activeCombatTarget?.type === 'character' && activeCombatTarget.id === name) closeCombatManager();
  renderCharacters();
  renderPlayerSidebar();
  renderInitiative();
  refreshCharacterRoller();
});
socket.on('character:denied', ({ name }) => showToast(`You cannot edit ${name || 'that character'}.`));
socket.on('action:denied', ({ message }) => showToast(message || 'That action is not allowed.'));
socket.on('token:exists', token => {
  showToast(`${token.label} is already on the map.`);
  switchView('map');
});
socket.on('concentration:required', ({ name, damage, dc }) => {
  pendingConcentrationChecks.set(name, { damage, dc });
  showToast(`${name} must make a DC ${dc} Constitution save for concentration.`);
  if (activeCombatTarget?.type === 'character' && activeCombatTarget.id === name) renderCombatManager();
});
socket.on('accounts:update', renderPlayerAccounts);
socket.on('account:passwordReset', ({ username }) => {
  getRequiredInput('reset-account-password').value = '';
  showToast(`Password reset for ${username}.`);
});
socket.on('room:invite:created', ({ code, expiresAt }) => {
  getRequiredInput('player-invite-code').value = code;
  const expires = new Date(expiresAt).toLocaleDateString();
  getRequiredElement<HTMLElement>('#player-invite-status').textContent = `One-use invite created. Expires ${expires}. Share it with the player; it is only shown here once.`;
});

interface PlayerAccount {
  username: string;
  displayName: string;
  createdAt: number;
}

function renderPlayerAccounts(accounts: PlayerAccount[]) {
  const list = getRequiredElement<HTMLElement>('#account-list');
  list.innerHTML = '';
  if (!accounts.length) {
    list.innerHTML = '<p class="empty-roll-options">No player accounts have been created yet.</p>';
    return;
  }
  accounts.forEach((account) => {
    const row = document.createElement('div');
    row.className = 'account-list-item';
    row.innerHTML = `<strong>${escapeHtml(account.displayName)}</strong><span>@${escapeHtml(account.username)}</span>`;
    row.onclick = () => { getRequiredInput('reset-account-username').value = account.username; };
    list.appendChild(row);
  });
}

getRequiredButton('refresh-accounts-btn').onclick = () => socket.emit('accounts:list');
getRequiredButton('create-player-invite-btn').onclick = () => {
  getRequiredInput('player-invite-code').value = '';
  getRequiredElement<HTMLElement>('#player-invite-status').textContent = 'Creating invite…';
  socket.emit('room:invite:create');
};
getRequiredButton('copy-player-invite-btn').onclick = async () => {
  const code = getRequiredInput('player-invite-code').value;
  if (!code) return showToast('Create an invite first.');
  try {
    await navigator.clipboard.writeText(code);
    showToast('Invite code copied.');
  } catch {
    showToast('Could not copy the invite code. Select and copy it manually.');
  }
};
getRequiredButton('reset-account-password-btn').onclick = () => {
  const username = getRequiredInput('reset-account-username').value.trim();
  const password = getRequiredInput('reset-account-password').value;
  if (!username) return showToast('Choose a player account first.');
  if (password.length < 8) return showToast('The new password needs at least 8 characters.');
  socket.emit('account:resetPassword', { username, password });
};
socket.on('initiative:update', (initiative) => {
  state.initiative = initiative;
  renderInitiative();
  renderMapTokens();
});

socket.on('presence', ({ role, name, connected }) => {
  const el = getRequiredElement<HTMLElement>('#presence-list');
  // lightweight ephemeral presence note
  el.textContent = `${name} ${connected ? 'joined' : 'left'} the wood`;
  setTimeout(() => { if (el.textContent.includes(name)) el.textContent = ''; }, 4000);
});

socket.on('presence:list', users => {
  onlineUsers = Array.isArray(users) ? users : [];
  renderOnlineUsers();
});

socket.on('pointer:move', renderSharedPointer);
socket.on('pointer:hide', ({ id }) => removeSharedPointer(id));
socket.on('pointer:ping', renderSharedPing);
