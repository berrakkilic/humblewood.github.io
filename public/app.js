// GENERATED FILE — edit frontend/app/**/*.ts, then run npm run build:frontend.
(() => {
  const savedRoomId = localStorage.getItem("humblewood.roomId");
  const selectedRoomId = savedRoomId || (window.HUMBLEWOOD_DEFAULT_ROOM_ID ? String(window.HUMBLEWOOD_DEFAULT_ROOM_ID) : null);
  const socket = selectedRoomId ? io(`/room/${encodeURIComponent(selectedRoomId)}`, { autoConnect: false }) : io({ autoConnect: false });
  const {
    clampScale,
    fitStageInViewport,
    gridMeasurement,
    positionStagePoint,
    snapCoordinateToCell,
    zoomAroundPoint
  } = window.HumblewoodMapGeometry;
  const combatState = window.HumblewoodCombatState;
  const characterRules = window.HumblewoodCharacterRules;
  const creationPresets = window.HumblewoodCreationPresets;
  const HUMBLEWOOD_FEAT_PRESETS = (window.HumblewoodAlmanacData || []).find((category) => category.id === "feats")?.entries || [];
  let myRole = "dm";
  let myName = "";
  let myUsername = "";
  let authMode = "login";
  let joined = false;
  let awaitingSessionResume = false;
  let state = null;
  let onlineUsers = [];
  let dmPrivateRollsEnabled = false;
  let privateRollLog = [];
  let pendingDiceRollMode = "normal";
  let selectedTool = "move";
  let draggingToken = null;
  let draggingTokenTouchId = null;
  let dragOffset = { x: 0, y: 0 };
  let mapScale = 1;
  let mapPan = { x: 0, y: 0 };
  let panStart = null;
  let gridMoveStart = null;
  let touchGesture = null;
  let spacePanPressed = false;
  let lastFittedMapUrl = null;
  let editingOriginalName = null;
  let editingInventory = [];
  let editingFeatureUses = [];
  let inventoryExpandedContainers = /* @__PURE__ */ new Set();
  let inventoryDraggingId = "";
  let inventoryEditingId = "";
  let editingAttacks = [];
  let editingAttackId = null;
  let editingReactions = [];
  let editingReactionId = null;
  let editingSpells = [];
  let editingSpellId = null;
  let editingPortraitUrl = null;
  let pendingPortraitFile = null;
  let editingCanEdit = true;
  let initiativeManuallyEdited = false;
  let editingBaseLevel = 1;
  let pendingLevelUp = null;
  let suppressLevelUpPrompt = false;
  let acMethodManuallySelected = false;
  let toastTimer = null;
  let activeCombatTarget = null;
  let pendingSpellPreparation = null;
  let editingNpcId = null;
  let editingNpcSheetId = null;
  let rulerStartPoint = null;
  let rulerAnchorPoint = null;
  let mapAreaDrag = null;
  let lastPointerSentAt = 0;
  let draggedInitiativeId = null;
  let libraryCurrentFolderId = "all";
  let sharedHandoutRenderKey = "";
  let dismissedSharedHandoutKey = "";
  let sharedHandoutTimer = null;
  let sharedHandoutContentRequest = 0;
  let shopPurchaseCharacterName = "";
  let npcSearchQuery = "";
  let npcRaceFilter = "all";
  let npcClassFilter = "all";
  let dmNotificationsOpen = false;
  let safetyButtonTimer = null;
  let questionSubmitting = false;
  const pendingConcentrationChecks = /* @__PURE__ */ new Map();
  const pointerFadeTimers = /* @__PURE__ */ new Map();
  const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
  const ABILITY_LABELS = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
  const SKILL_ABILITIES = {
    acrobatics: "dex",
    animal: "wis",
    arcana: "int",
    athletics: "str",
    deception: "cha",
    history: "int",
    insight: "wis",
    intimidation: "cha",
    investigation: "int",
    medicine: "wis",
    nature: "int",
    perception: "wis",
    performance: "cha",
    persuasion: "cha",
    religion: "int",
    sleight: "dex",
    stealth: "dex",
    survival: "wis"
  };
  const SKILL_LABELS = {
    acrobatics: "Acrobatics",
    animal: "Animal Handling",
    arcana: "Arcana",
    athletics: "Athletics",
    deception: "Deception",
    history: "History",
    insight: "Insight",
    intimidation: "Intimidation",
    investigation: "Investigation",
    medicine: "Medicine",
    nature: "Nature",
    perception: "Perception",
    performance: "Performance",
    persuasion: "Persuasion",
    religion: "Religion",
    sleight: "Sleight of Hand",
    stealth: "Stealth",
    survival: "Survival"
  };
  const CONDITIONS = [
    "Blinded",
    "Charmed",
    "Deafened",
    "Frightened",
    "Grappled",
    "Incapacitated",
    "Invisible",
    "Paralyzed",
    "Petrified",
    "Poisoned",
    "Prone",
    "Restrained",
    "Stunned",
    "Unconscious"
  ];
  function createDialogController(dialog, options = {}) {
    if (!dialog) throw new Error("A dialog element is required.");
    let lastFocused = null;
    let fallbackOpen = false;
    function finalizeClose(reason = "dismiss") {
      fallbackOpen = false;
      dialog.classList.add("hidden");
      dialog.setAttribute("aria-hidden", "true");
      if (typeof options.onDismiss === "function") options.onDismiss(reason, dialog.returnValue || "");
      if (options.restoreFocus !== false && lastFocused?.focus) {
        try {
          lastFocused.focus({ preventScroll: true });
        } catch {
          lastFocused.focus();
        }
      }
    }
    function open() {
      if (dialog.open || fallbackOpen) return;
      lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.classList.remove("hidden");
      dialog.setAttribute("aria-hidden", "false");
      if (typeof dialog.showModal === "function") dialog.showModal();
      else {
        fallbackOpen = true;
        dialog.setAttribute("open", "");
      }
      queueMicrotask(() => {
        const firstFocusable = dialog.querySelector(
          '[autofocus], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (firstFocusable instanceof HTMLElement) firstFocusable.focus({ preventScroll: true });
      });
      if (typeof options.onOpen === "function") options.onOpen();
    }
    function close(reason = "dismiss") {
      dialog.returnValue = reason;
      if (typeof dialog.close === "function" && dialog.open) dialog.close(reason);
      else if (fallbackOpen || dialog.hasAttribute("open")) {
        dialog.removeAttribute("open");
        finalizeClose(reason);
      }
    }
    dialog.addEventListener("click", (event) => {
      const closeButton = event.target instanceof Element ? event.target.closest("[data-dialog-close]") : null;
      if (closeButton instanceof HTMLElement && dialog.contains(closeButton)) {
        close(closeButton.dataset.dialogClose || "close");
        return;
      }
      if (options.closeOnBackdrop !== false && event.target === dialog) close("backdrop");
    });
    dialog.addEventListener("cancel", (event) => {
      if (options.closeOnEscape === false) event.preventDefault();
      else dialog.returnValue = "escape";
    });
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Tab" || !fallbackOpen) return;
      const focusable = Array.from(dialog.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      )).filter((element) => !element.hidden);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    dialog.addEventListener("close", () => finalizeClose(dialog.returnValue || "dismiss"));
    return {
      element: dialog,
      open,
      close,
      isOpen: () => !!dialog.open || fallbackOpen
    };
  }
  function createPopoverController(popover, options = {}) {
    if (!popover) throw new Error("A popover element is required.");
    const nativePopover = typeof popover.showPopover === "function";
    let suppressOutsideClick = false;
    if (nativePopover && !popover.hasAttribute("popover")) popover.setAttribute("popover", options.mode || "auto");
    function show() {
      if (nativePopover) {
        if (!popover.matches(":popover-open")) popover.showPopover();
      } else {
        suppressOutsideClick = true;
        popover.hidden = false;
        popover.setAttribute("aria-hidden", "false");
        popover.classList.add("popover-fallback-open");
        queueMicrotask(() => {
          suppressOutsideClick = false;
        });
      }
    }
    function hide() {
      if (nativePopover) {
        if (popover.matches(":popover-open")) popover.hidePopover();
      } else {
        popover.hidden = true;
        popover.setAttribute("aria-hidden", "true");
        popover.classList.remove("popover-fallback-open");
      }
    }
    function toggle() {
      if (nativePopover) popover.togglePopover();
      else if (popover.hidden) show();
      else hide();
    }
    popover.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest("[data-popover-close]")) hide();
    });
    if (!nativePopover) {
      popover.hidden = true;
      popover.setAttribute("aria-hidden", "true");
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !popover.hidden) hide();
      });
      if (options.closeOnOutsideClick !== false) {
        document.addEventListener("click", (event) => {
          if (!suppressOutsideClick && !popover.hidden && event.target instanceof Node && !popover.contains(event.target)) hide();
        });
      }
    }
    return { element: popover, show, hide, toggle, isOpen: () => nativePopover ? popover.matches(":popover-open") : !popover.hidden };
  }
  window.HumblewoodOverlays = {
    createDialogController,
    createPopoverController
  };
  const roleDmButton = getRequiredButton("role-dm");
  const rolePlayerButton = getRequiredButton("role-player");
  const authLoginButton = getRequiredButton("auth-login");
  const authRegisterButton = getRequiredButton("auth-register");
  const dmPinField = getRequiredElement("#dm-pin-field");
  const playerAuthFields = getRequiredElement("#player-auth-fields");
  const nameField = getRequiredElement("#name-field");
  const joinError = getRequiredElement("#join-error");
  const confirmPasswordField = getRequiredElement("#confirm-password-field");
  const passwordInput = getRequiredInput("password-input");
  const authHelp = getRequiredElement("#auth-help");
  const joinButton = getRequiredButton("join-btn");
  const nameInput = getRequiredInput("name-input");
  const usernameInput = getRequiredInput("username-input");
  const confirmPasswordInput = getRequiredInput("confirm-password-input");
  const dmPinInput = getRequiredInput("dm-pin-input");
  const inviteCodeInput = getRequiredInput("invite-code-input");
  const inviteCodeField = getRequiredElement("#invite-code-field");
  const roomSwitcher = getRequiredElement("#room-switcher");
  const roomSwitcherWrap = getRequiredElement("#room-switcher-wrap");
  roleDmButton.onclick = () => setRole("dm");
  rolePlayerButton.onclick = () => setRole("player");
  authLoginButton.onclick = () => setAuthMode("login");
  authRegisterButton.onclick = () => setAuthMode("register");
  function setRole(role) {
    myRole = role;
    roleDmButton.classList.toggle("active", role === "dm");
    rolePlayerButton.classList.toggle("active", role === "player");
    roleDmButton.setAttribute("aria-pressed", String(role === "dm"));
    rolePlayerButton.setAttribute("aria-pressed", String(role === "player"));
    dmPinField.classList.toggle("hidden", role !== "dm");
    playerAuthFields.classList.toggle("hidden", role !== "player");
    nameField.classList.toggle("hidden", role === "player" && authMode === "login");
    inviteCodeField.classList.toggle("hidden", role !== "player");
    joinError.textContent = "";
  }
  function setAuthMode(mode) {
    authMode = mode;
    authLoginButton.classList.toggle("active", mode === "login");
    authRegisterButton.classList.toggle("active", mode === "register");
    authLoginButton.setAttribute("aria-pressed", String(mode === "login"));
    authRegisterButton.setAttribute("aria-pressed", String(mode === "register"));
    nameField.classList.toggle("hidden", myRole === "player" && mode === "login");
    confirmPasswordField.classList.toggle("hidden", mode !== "register");
    inviteCodeField.classList.toggle("hidden", myRole !== "player");
    passwordInput.autocomplete = mode === "register" ? "new-password" : "current-password";
    authHelp.textContent = mode === "register" ? "Create one account with a player invitation from your DM. This device will stay signed in for 30 days." : "Sign in from any device. Use a room invitation to join another room. This device will stay signed in for 30 days; if you forget your password, ask the DM to reset it.";
    joinError.textContent = "";
  }
  joinButton.onclick = async () => {
    myUsername = usernameInput.value.trim();
    const password = passwordInput.value;
    myName = nameInput.value.trim() || (myRole === "dm" ? "The DM" : myUsername);
    if (myRole === "player" && authMode === "register" && password !== confirmPasswordInput.value) {
      joinError.textContent = "Those passwords do not match.";
      return;
    }
    joinButton.disabled = true;
    joinButton.textContent = "Entering\u2026";
    joinError.textContent = "";
    try {
      const response = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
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
      if (!response.ok || !result.ok) throw new Error(result.message || "Could not join the table.");
      if (result.roomId && String(result.roomId) !== selectedRoomId) {
        localStorage.setItem("humblewood.roomId", String(result.roomId));
        window.location.reload();
        return;
      }
      awaitingSessionResume = true;
      socket.disconnect();
      socket.connect();
    } catch (error) {
      awaitingSessionResume = false;
      joinButton.disabled = false;
      joinButton.textContent = "Enter the Wood";
      joinError.textContent = error.message || "Could not join the table.";
    }
  };
  dmPinInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") joinButton.click();
  });
  passwordInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") joinButton.click();
  });
  confirmPasswordInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") joinButton.click();
  });
  socket.on("identify:result", (result) => {
    joinButton.disabled = false;
    joinButton.textContent = "Enter the Wood";
    if (!result.ok) {
      joinError.textContent = result.message || "Could not join the table.";
      return;
    }
    awaitingSessionResume = false;
    myRole = result.role;
    if (result.roomId && String(result.roomId) !== selectedRoomId) {
      localStorage.setItem("humblewood.roomId", String(result.roomId));
      window.location.reload();
      return;
    }
    myName = result.name;
    myUsername = result.username || "";
    if (myRole === "player") authMode = "login";
    joined = true;
    passwordInput.value = "";
    confirmPasswordInput.value = "";
    dmPinInput.value = "";
    inviteCodeInput.value = "";
    getRequiredElement("#join-screen").style.display = "none";
    getRequiredElement("#app").style.display = "flex";
    document.body.setAttribute("data-role", myRole);
    getRequiredElement("#my-role-pill").textContent = myRole === "dm" ? "Dungeon Master" : `Player \xB7 ${myName}`;
    if (myRole !== "dm") {
      dmPrivateRollsEnabled = false;
      privateRollLog = [];
      if (router.current === "library") router.navigate("map");
    }
    renderDmPrivateRollMode();
    if (myRole === "dm") socket.emit("accounts:list");
    void refreshRoomSwitcher(result.roomId);
  });
  async function refreshRoomSwitcher(activeRoomId) {
    try {
      const response = await fetch("/api/rooms", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json();
      if (!Array.isArray(result.rooms)) return;
      roomSwitcher.innerHTML = "";
      result.rooms.forEach((room) => {
        const option = document.createElement("option");
        option.value = room.id == null ? "" : String(room.id);
        option.textContent = room.name;
        roomSwitcher.appendChild(option);
      });
      const selected = activeRoomId ?? result.activeRoomId ?? selectedRoomId;
      roomSwitcher.value = selected == null ? "" : String(selected);
      roomSwitcherWrap.classList.toggle("hidden", result.rooms.length < 2 && myRole !== "dm");
    } catch (error) {
      console.warn("Room list could not be loaded:", error.message);
    }
  }
  roomSwitcher.addEventListener("change", async () => {
    const nextRoomId = roomSwitcher.value;
    if (!nextRoomId || nextRoomId === selectedRoomId) return;
    roomSwitcher.disabled = true;
    try {
      const response = await fetch("/api/rooms/active", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: Number(nextRoomId) })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.message || "That room could not be selected.");
      localStorage.setItem("humblewood.roomId", nextRoomId);
      window.location.reload();
    } catch (error) {
      roomSwitcher.disabled = false;
      showToast(error.message || "That room could not be selected.");
      void refreshRoomSwitcher();
    }
  });
  getRequiredButton("create-room-btn").onclick = async () => {
    const name = window.prompt("What should this room be called?")?.trim();
    if (!name) return;
    const button = getRequiredButton("create-room-btn");
    button.disabled = true;
    try {
      const response = await fetch("/api/rooms", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.message || "That room could not be created.");
      const activeResponse = await fetch("/api/rooms/active", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: result.room.id })
      });
      const activeResult = await activeResponse.json().catch(() => ({}));
      if (!activeResponse.ok || !activeResult.ok) throw new Error(activeResult.message || "The new room was created but could not be opened.");
      localStorage.setItem("humblewood.roomId", String(result.room.id));
      window.location.reload();
    } catch (error) {
      button.disabled = false;
      showToast(error.message || "That room could not be created.");
      void refreshRoomSwitcher();
    }
  };
  socket.on("connect", () => {
    socket.emit("session:resume");
  });
  socket.on("session:result", (result) => {
    if (result.ok || !awaitingSessionResume) return;
    awaitingSessionResume = false;
    joinButton.disabled = false;
    joinButton.textContent = "Enter the Wood";
    joinError.textContent = "Your login succeeded, but the saved session could not be restored. Please try again.";
  });
  const router = window.HumblewoodRouter.createRouter({
    routes: {
      map: { path: "/map", title: "Map" },
      characters: { path: "/characters", title: "Characters" },
      almanac: { path: "/almanac", title: "Humble Almanac" },
      jukebox: { path: "/jukebox", title: "Jukebox" },
      library: { path: "/library", title: "DM Library" },
      dice: { path: "/dice", title: "Dice" }
    },
    onRoute: renderRoute
  });
  window.HumblewoodAlmanac.mount(window.HumblewoodAlmanacData);
  getRequiredButton("topbar-roll-btn").onclick = () => switchView("dice");
  getRequiredButton("topbar-logout-btn").onclick = async () => {
    const button = getRequiredButton("topbar-logout-btn");
    button.disabled = true;
    button.textContent = "Logging out\u2026";
    try {
      await fetch("/api/auth/session", { method: "DELETE", credentials: "same-origin" });
      window.location.reload();
    } catch {
      button.disabled = false;
      button.textContent = "Log out";
      showToast("Could not log out. Please check your connection and try again.");
    }
  };
  function updateMainNavIndicator(viewName) {
    const nav = document.querySelector("nav.tabs");
    const indicator = nav?.querySelector(".main-nav-indicator");
    const activeButton = nav?.querySelector(`[data-view="${viewName}"]`);
    if (!nav || !indicator || !activeButton) return;
    const navRect = nav.getBoundingClientRect();
    const buttonRect = activeButton.getBoundingClientRect();
    indicator.style.width = `${buttonRect.width}px`;
    indicator.style.transform = `translateX(${buttonRect.left - navRect.left - 20}px)`;
  }
  function renderRoute(viewName, route) {
    if (viewName === "library" && myRole !== "dm") {
      router.navigate("map");
      return;
    }
    document.querySelectorAll(".tab-btn").forEach((btn) => btn.classList.toggle("active", btn.dataset.view === viewName));
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      if (btn.dataset.view === viewName) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === "view-" + viewName));
    document.title = `${route.title} \xB7 The Humblewood Table`;
    window.requestAnimationFrame(() => updateMainNavIndicator(viewName));
    if (viewName === "dice") refreshCharacterRoller();
  }
  function switchView(viewName) {
    router.navigate(viewName);
  }
  router.start();
  window.addEventListener("resize", () => {
    const active = document.querySelector("nav.tabs .tab-btn.active");
    if (active) updateMainNavIndicator(active.getAttribute("data-view") || "map");
  });
  socket.on("state:full", (s) => {
    state = s;
    if (shopPurchaseCharacterName && !state.characters?.[shopPurchaseCharacterName]?.canManage) {
      shopPurchaseCharacterName = "";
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
  socket.on("scene:update", (scene) => {
    if (!state) return;
    state.scene = scene;
    renderMap();
    renderDoodleCorner();
    renderTokenTray();
    renderSavedScenes();
    renderDmSidebarSummary();
  });
  socket.on("scene:doodle:add", (path) => {
    if (state) {
      state.scene.doodlePaths.push(path);
      drawDoodlePath(path);
    }
  });
  socket.on("scene:doodle:clear", () => {
    if (state) {
      state.scene.doodlePaths = [];
      clearDoodleCanvas();
    }
  });
  socket.on("scene:doodle:redrawAll", (paths) => {
    if (state) {
      state.scene.doodlePaths = paths || [];
      redrawAllDoodles();
    }
  });
  socket.on("scene:fog:update", ({ enabled, shapes }) => {
    if (!state) return;
    state.scene.fogEnabled = !!enabled;
    state.scene.fogShapes = Array.isArray(shapes) ? shapes : [];
    updateMapPermissionControls();
    renderFog();
  });
  socket.on("scene:dirty", ({ dirty }) => {
    if (!state) return;
    state.sceneDirty = !!dirty;
    renderSavedScenes();
  });
  socket.on("token:add", (t) => {
    state.tokens.push(t);
    renderTokenTray();
    renderMapTokens();
    renderNpcRoster();
    renderDmSidebarSummary();
    renderCharacters();
  });
  socket.on("token:move", ({ id, x, y }) => {
    const t = state.tokens.find((t2) => t2.id === id);
    if (t) {
      t.x = x;
      t.y = y;
    }
    const el = document.querySelector(`.token-on-map[data-id="${id}"]`);
    if (el) {
      el.style.left = x + "px";
      el.style.top = y + "px";
    }
  });
  socket.on("token:update", (updated) => {
    const idx = state.tokens.findIndex((t) => t.id === updated.id);
    if (idx === -1) state.tokens.push(updated);
    else state.tokens[idx] = { ...state.tokens[idx], ...updated };
    renderMapTokens();
    renderTokenTray();
    renderNpcRoster();
    renderDmSidebarSummary();
    if (activeCombatTarget?.type === "npc" && activeCombatTarget.id === updated.id) renderCombatManager();
  });
  socket.on("token:remove", ({ id }) => {
    state.tokens = state.tokens.filter((t) => t.id !== id);
    if (activeCombatTarget?.type === "npc" && activeCombatTarget.id === id) closeCombatManager();
    renderMapTokens();
    renderTokenTray();
    renderNpcRoster();
    renderDmSidebarSummary();
    renderCharacters();
  });
  socket.on("npcs:update", (npcs) => {
    state.npcs = npcs || {};
    renderNpcRoster();
    renderDmSidebarSummary();
    renderCharacters();
    refreshCharacterRoller();
    if (activeCombatTarget?.type === "npc") renderCombatManager();
  });
  socket.on("library:update", (library) => {
    if (!state) return;
    state.library = library || { folders: [], files: [], broadcast: null };
    renderLibrary();
    renderSharedHandout();
  });
  socket.on("library:broadcast", (broadcast) => {
    if (!state) return;
    state.library = state.library || { folders: [], files: [], broadcast: null };
    state.library.broadcast = broadcast || null;
    renderSharedHandout();
    if (broadcast) showToast(`Shared \u201C${broadcast.name}\u201D with the table.`);
  });
  socket.on("notifications:update", (notifications) => {
    if (!state || myRole !== "dm") return;
    const previousIds = new Set((state.notifications || []).map((notification) => notification.id));
    state.notifications = Array.isArray(notifications) ? notifications : [];
    const hasNew = state.notifications.some((notification) => !previousIds.has(notification.id));
    if (hasNew) dmNotificationsOpen = true;
    renderDmNotifications();
    if (hasNew) showToast("New private table notification.");
  });
  socket.on("safety:submitted", ({ cooldown } = {}) => {
    const button = getRequiredButton("player-safety-btn");
    button.disabled = true;
    button.textContent = cooldown ? "Break request sent" : "Break requested";
    clearTimeout(safetyButtonTimer);
    safetyButtonTimer = setTimeout(() => {
      button.disabled = false;
      button.textContent = "\u23F8 Need a break";
    }, 3e4);
    showToast("The DM has been notified privately. Please take the space you need.");
  });
  socket.on("question:submitted", () => {
    questionSubmitting = false;
    const button = getRequiredButton("player-question-submit");
    button.disabled = false;
    button.textContent = "Send question";
    getRequiredElement("#player-question-input").value = "";
    getRequiredInput("player-question-anonymous").checked = false;
    closePlayerQuestion();
    showToast("Your question was sent privately to the DM.");
  });
  socket.on("scenes:update", (scenes) => {
    state.savedScenes = scenes || [];
    renderSavedScenes();
  });
  socket.on("scene:active", ({ name }) => {
    state.activeSceneName = name || null;
    renderSavedScenes();
    renderDmSidebarSummary();
  });
  socket.on("scene:saved", ({ name }) => showToast(`Saved scene \u201C${name}\u201D.`));
  socket.on("scene:loaded", ({ name }) => showToast(`Loaded scene \u201C${name}\u201D.`));
  socket.on("scene:deleted", ({ name }) => showToast(`Deleted saved scene \u201C${name}\u201D.`));
  socket.on("npc:saved", ({ id, name }) => {
    resetNpcEditor();
    if (editingNpcSheetId === id || editingNpcSheetId === "__new__" && state.npcs?.[id]) {
      editingNpcSheetId = null;
      getElementById("sheet-editor").classList.add("hidden");
    }
    showToast(`Saved ${name}.`);
  });
  socket.on("npc:deleted", ({ id, name }) => {
    if (editingNpcId === id) resetNpcEditor();
    if (editingNpcSheetId === id) {
      editingNpcSheetId = null;
      getElementById("sheet-editor").classList.add("hidden");
    }
    showToast(`Deleted ${name}.`);
  });
  socket.on("jukebox:update", (j) => {
    state.jukebox = j;
    renderJukebox();
  });
  socket.on("character:update", (sheet) => {
    state.characters[sheet.name] = sheet;
    renderCharacters();
    renderPlayerSidebar();
    renderInitiative();
    refreshCharacterRoller();
    if (activeCombatTarget?.type === "character" && activeCombatTarget.id === sheet.name) renderCombatManager();
  });
  socket.on("shop:stock:update", (shopStock) => {
    if (!state) return;
    state.shopStock = shopStock || {};
    postShopContext();
  });
  socket.on("shop:purchase:result", (result) => {
    postShopMessage({ type: "humblewood:shop-purchase-result", ...result });
    showToast(result.message || (result.ok ? "Purchase complete." : "Purchase could not be completed."));
  });
  socket.on("character:remove", ({ name }) => {
    delete state.characters[name];
    if (activeCombatTarget?.type === "character" && activeCombatTarget.id === name) closeCombatManager();
    renderCharacters();
    renderPlayerSidebar();
    renderInitiative();
    refreshCharacterRoller();
  });
  socket.on("character:denied", ({ name }) => showToast(`You cannot edit ${name || "that character"}.`));
  socket.on("action:denied", ({ message }) => showToast(message || "That action is not allowed."));
  socket.on("token:exists", (token) => {
    showToast(`${token.label} is already on the map.`);
    switchView("map");
  });
  socket.on("concentration:required", ({ name, damage, dc }) => {
    pendingConcentrationChecks.set(name, { damage, dc });
    showToast(`${name} must make a DC ${dc} Constitution save for concentration.`);
    if (activeCombatTarget?.type === "character" && activeCombatTarget.id === name) renderCombatManager();
  });
  socket.on("accounts:update", renderPlayerAccounts);
  socket.on("account:passwordReset", ({ username }) => {
    getRequiredInput("reset-account-password").value = "";
    showToast(`Password reset for ${username}.`);
  });
  socket.on("room:invite:created", ({ code, expiresAt }) => {
    getRequiredInput("player-invite-code").value = code;
    const expires = new Date(expiresAt).toLocaleDateString();
    getRequiredElement("#player-invite-status").textContent = `One-use invite created. Expires ${expires}. Share it with the player; it is only shown here once.`;
  });
  function renderPlayerAccounts(accounts) {
    const list = getRequiredElement("#account-list");
    list.innerHTML = "";
    if (!accounts.length) {
      list.innerHTML = '<p class="empty-roll-options">No player accounts have been created yet.</p>';
      return;
    }
    accounts.forEach((account) => {
      const row = document.createElement("div");
      row.className = "account-list-item";
      row.innerHTML = `<strong>${escapeHtml(account.displayName)}</strong><span>@${escapeHtml(account.username)}</span>`;
      row.onclick = () => {
        getRequiredInput("reset-account-username").value = account.username;
      };
      list.appendChild(row);
    });
  }
  getRequiredButton("refresh-accounts-btn").onclick = () => socket.emit("accounts:list");
  getRequiredButton("create-player-invite-btn").onclick = () => {
    getRequiredInput("player-invite-code").value = "";
    getRequiredElement("#player-invite-status").textContent = "Creating invite\u2026";
    socket.emit("room:invite:create");
  };
  getRequiredButton("copy-player-invite-btn").onclick = async () => {
    const code = getRequiredInput("player-invite-code").value;
    if (!code) return showToast("Create an invite first.");
    try {
      await navigator.clipboard.writeText(code);
      showToast("Invite code copied.");
    } catch {
      showToast("Could not copy the invite code. Select and copy it manually.");
    }
  };
  getRequiredButton("reset-account-password-btn").onclick = () => {
    const username = getRequiredInput("reset-account-username").value.trim();
    const password = getRequiredInput("reset-account-password").value;
    if (!username) return showToast("Choose a player account first.");
    if (password.length < 8) return showToast("The new password needs at least 8 characters.");
    socket.emit("account:resetPassword", { username, password });
  };
  socket.on("initiative:update", (initiative) => {
    state.initiative = initiative;
    renderInitiative();
    renderMapTokens();
  });
  socket.on("presence", ({ role, name, connected }) => {
    const el = getRequiredElement("#presence-list");
    el.textContent = `${name} ${connected ? "joined" : "left"} the wood`;
    setTimeout(() => {
      if (el.textContent.includes(name)) el.textContent = "";
    }, 4e3);
  });
  socket.on("presence:list", (users) => {
    onlineUsers = Array.isArray(users) ? users : [];
    renderOnlineUsers();
  });
  socket.on("pointer:move", renderSharedPointer);
  socket.on("pointer:hide", ({ id }) => removeSharedPointer(id));
  socket.on("pointer:ping", renderSharedPing);
  let mapRenderReady = false;
  const mapUpload = getRequiredInput("map-upload");
  mapUpload.onchange = async () => {
    const file = mapUpload.files?.[0];
    if (!file) return;
    const url = await uploadFile(file);
    socket.emit("scene:setMap", { mapUrl: url, mapName: file.name });
  };
  function renderMap() {
    const img = getRequiredElement("#map-image");
    const stage = getRequiredElement("#map-stage");
    const empty = getRequiredElement("#empty-map");
    const grid = getRequiredElement("#grid-overlay");
    const gridSize = Math.max(10, Number(state.scene.gridSize) || 50);
    const gridOffsetX = Number(state.scene.gridOffsetX) || 0;
    const gridOffsetY = Number(state.scene.gridOffsetY) || 0;
    const gridColor = /^#[0-9a-f]{6}$/i.test(String(state.scene.gridColor || "")) ? state.scene.gridColor : "#3a2e25";
    grid.style.backgroundSize = `${gridSize}px ${gridSize}px`;
    grid.style.backgroundPosition = `${gridOffsetX}px ${gridOffsetY}px`;
    grid.style.setProperty("--grid-color", gridColor);
    grid.classList.toggle("visible", !!state.scene.gridVisible);
    getRequiredInput("grid-toggle").checked = !!state.scene.gridVisible;
    getRequiredInput("grid-size").value = String(gridSize);
    getRequiredInput("grid-color").value = gridColor;
    getRequiredInput("snap-toggle").checked = state.scene.snapToGrid !== false;
    getRequiredInput("fit-token-toggle").checked = state.scene.fitTokensToGrid !== false;
    const sceneTime = state.scene.timeOfDay;
    const timeOfDay = sceneTime === "afternoon" || sceneTime === "night" ? sceneTime : "morning";
    getRequiredSelect("time-of-day-select").value = timeOfDay;
    const timeDetails = {
      morning: { label: "Morning", icon: "\u2600\uFE0F" },
      afternoon: { label: "Afternoon", icon: "\u{1F324}\uFE0F" },
      night: { label: "Night", icon: "\u{1F319}" }
    }[timeOfDay];
    const timeIndicator = getRequiredElement("#map-time-indicator");
    timeIndicator.dataset.timeOfDay = timeOfDay;
    timeIndicator.setAttribute("aria-label", timeDetails.label);
    getRequiredElement("#map-time-icon").textContent = timeDetails.icon;
    getRequiredElement("#map-time-label").textContent = timeDetails.label;
    if (!Array.isArray(state.scene.doodlePaths)) state.scene.doodlePaths = [];
    if (!Array.isArray(state.scene.fogShapes)) state.scene.fogShapes = [];
    updateMapPermissionControls();
    applyMapTransform();
    mapRenderReady = false;
    img.style.display = "none";
    img.style.visibility = "hidden";
    const safeMapUrl = safeImageUrl(state.scene.mapUrl);
    stage.classList.toggle("map-loading", myRole === "player" && !!safeMapUrl && !!state.scene.fogEnabled);
    renderMapTokens();
    if (safeMapUrl) {
      const sizeMapStage = () => {
        if (safeImageUrl(state?.scene?.mapUrl) !== requestedMapUrl) return;
        const stage2 = getRequiredElement("#map-stage");
        stage2.style.width = img.naturalWidth + "px";
        stage2.style.height = img.naturalHeight + "px";
        img.style.width = img.naturalWidth + "px";
        img.style.height = img.naturalHeight + "px";
        const canvas = getRequiredElement("#doodle-canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const fogCanvas = getRequiredElement("#fog-canvas");
        fogCanvas.width = img.naturalWidth;
        fogCanvas.height = img.naturalHeight;
        redrawAllDoodles();
        renderFog();
        mapRenderReady = true;
        img.style.display = "block";
        img.style.visibility = "visible";
        stage2.classList.remove("map-loading");
        renderMapTokens();
        if (lastFittedMapUrl !== requestedMapUrl) {
          lastFittedMapUrl = requestedMapUrl;
          fitMapToViewport();
        }
      };
      const requestedMapUrl = safeMapUrl;
      img.onload = sizeMapStage;
      img.onerror = () => {
        if (safeImageUrl(state?.scene?.mapUrl) !== requestedMapUrl) return;
        mapRenderReady = false;
        stage.classList.remove("map-loading");
        img.style.display = "none";
        img.style.visibility = "hidden";
        empty.style.display = "flex";
        renderMapTokens();
      };
      img.src = safeMapUrl;
      empty.style.display = "none";
      if (img.complete && img.naturalWidth) sizeMapStage();
    } else {
      lastFittedMapUrl = null;
      img.style.display = "none";
      img.style.visibility = "hidden";
      stage.classList.remove("map-loading");
      empty.style.display = "flex";
      renderFog();
      renderMapTokens();
    }
  }
  function renderMapTokens() {
    document.querySelectorAll(".token-on-map").forEach((el) => el.remove());
    const stage = getRequiredElement("#map-stage");
    if (!mapRenderReady) return;
    const current = currentInitiativeEntry();
    state.tokens.forEach((t) => {
      if (myRole === "player" && t.visibleToPlayers === false) return;
      const el = document.createElement("div");
      el.className = "token-on-map kind-" + t.kind;
      if (!t.canControl) el.classList.add("locked-token");
      if (current && current.tokenId === t.id) el.classList.add("current-turn");
      if (t.visibleToPlayers === false) el.classList.add("hidden-token");
      el.dataset.id = t.id;
      el.tabIndex = 0;
      const displayLabel = visibleTokenLabel(t);
      const hoverLabel = tokenHoverText(t);
      el.title = hoverLabel;
      el.setAttribute("aria-label", `${hoverLabel}${t.canControl ? ", your token" : ", locked token"}`);
      el.style.left = t.x + "px";
      el.style.top = t.y + "px";
      const renderSize = tokenRenderSize(t);
      el.style.width = renderSize + "px";
      el.style.height = renderSize + "px";
      el.style.fontSize = Math.max(12, Math.round(renderSize * 0.45)) + "px";
      const linkedCharacter = t.characterName ? state.characters[t.characterName] : null;
      const canManageCombat = !!linkedCharacter?.canManage || myRole === "dm" && t.kind === "npc";
      const controls = [
        canManageCombat ? '<button type="button" data-action="combat" title="Open combat controls">\u2694</button>' : "",
        myRole === "dm" && !linkedCharacter && t.maxHp ? '<button type="button" data-action="damage" title="Lose 1 HP">\u2212</button><button type="button" data-action="heal" title="Heal 1 HP">+</button>' : "",
        myRole === "dm" ? '<button type="button" data-action="size-down" title="Make token smaller">\u2199</button><button type="button" data-action="size-up" title="Make token larger">\u2197</button>' : "",
        myRole === "dm" ? '<button type="button" data-action="duplicate" title="Duplicate token">\u29C9</button>' : "",
        myRole === "dm" ? `<button type="button" data-action="visibility" title="Show or hide from players">${t.visibleToPlayers === false ? "\u{1F648}" : "\u{1F441}"}</button>` : "",
        myRole === "dm" ? `<button type="button" data-action="remove" title="Remove ${t.kind === "item" ? "item token" : "token"} from this scene">\xD7</button>` : ""
      ].join("");
      el.innerHTML = `
      ${displayLabel ? `<div class="label">${escapeHtml(displayLabel)}</div>` : ""}
      ${safeImageUrl(t.imageUrl) ? `<img src="${escapeAttr(safeImageUrl(t.imageUrl))}" alt="">` : emojiFor(t.kind)}
      ${t.maxHp ? `<div class="hp-bar"><div class="hp-fill" style="width:${Math.max(0, t.hp / t.maxHp * 100)}%"></div></div>` : ""}
      ${renderTokenConditionBadges(t, linkedCharacter)}
      ${controls ? `<div class="token-controls">${controls}</div>` : ""}
    `;
      el.onmousedown = (e) => startDragToken(e, t.id);
      el.addEventListener("touchstart", (event) => {
        if (event.target.closest?.(".token-controls") || selectedTool !== "move") return;
        if (event.touches.length !== 1) {
          cancelDraggedToken();
          return;
        }
        const touch = event.touches[0];
        event.preventDefault();
        event.stopPropagation();
        el.focus({ preventScroll: true });
        if (startDragTokenAt(touch.clientX, touch.clientY, el, t.id)) {
          draggingTokenTouchId = touch.identifier;
        }
      }, { passive: false });
      el.onkeydown = (event) => {
        if ((event.key === "Enter" || event.key === " ") && canManageCombat) {
          event.preventDefault();
          if (linkedCharacter) openCombatManager(t.characterName);
          else openNpcCombatManager(t.id);
        }
      };
      el.querySelectorAll(".token-controls button").forEach((button) => {
        button.onmousedown = (e) => e.stopPropagation();
        button.ontouchstart = (e) => e.stopPropagation();
        button.onclick = (e) => {
          e.stopPropagation();
          const action = button.dataset.action;
          if (action === "combat") {
            if (linkedCharacter) openCombatManager(t.characterName);
            else openNpcCombatManager(t.id);
          }
          if (action === "damage") socket.emit("token:update", { id: t.id, hp: Math.max(0, Number(t.hp) - 1) });
          if (action === "heal") socket.emit("token:update", { id: t.id, hp: Math.min(Number(t.maxHp), Number(t.hp) + 1) });
          if (action === "size-down") adjustTokenScale(t, -0.15);
          if (action === "size-up") adjustTokenScale(t, 0.15);
          if (action === "duplicate") socket.emit("token:duplicate", { id: t.id });
          if (action === "visibility") socket.emit("token:update", { id: t.id, visibleToPlayers: t.visibleToPlayers === false });
          if (action === "remove") socket.emit("token:remove", { id: t.id });
        };
      });
      stage.appendChild(el);
    });
  }
  function visibleTokenLabel(token) {
    if (myRole === "dm" || state.scene.showTokenLabelsToPlayers !== false || token.kind === "pc") return token.label;
    return "";
  }
  function tokenPronouns(token) {
    const direct = String(token?.pronouns || "").trim();
    if (direct) return direct;
    if (token?.characterName) {
      const character = state.characters?.[token.characterName];
      return String(character?.pronouns || character?.fields?.pronouns || "").trim();
    }
    if (token?.npcId) {
      const npc = state.npcs?.[token.npcId];
      return String(npc?.pronouns || npc?.sheet?.pronouns || npc?.sheet?.fields?.pronouns || "").trim();
    }
    return "";
  }
  function tokenHoverText(token) {
    const visibleName = visibleTokenLabel(token);
    const fallback = token.kind === "pc" ? "Player character" : token.kind === "npc" ? "NPC" : "Item";
    const pronouns = tokenPronouns(token);
    return [visibleName || fallback, pronouns ? `Pronouns: ${pronouns}` : ""].filter(Boolean).join(" \xB7 ");
  }
  function renderTokenConditionBadges(token, linkedCharacter) {
    const combat = linkedCharacter?.combat || token.combat || token.conditionBadges || {};
    const badges = (combat.conditions || []).slice(0, 4).map((condition) => ({
      text: condition.slice(0, 2).toUpperCase(),
      title: condition
    }));
    if (combat.concentration) badges.push({ text: "\u25CE", title: "Concentrating" });
    if (Number(combat.exhaustion)) badges.push({ text: `E${Number(combat.exhaustion)}`, title: `Exhaustion ${Number(combat.exhaustion)}` });
    if (!badges.length) return "";
    return `<div class="token-condition-badges">${badges.map((badge) => `<span title="${escapeAttr(badge.title)}">${escapeHtml(badge.text)}</span>`).join("")}</div>`;
  }
  function tokenRenderSize(token) {
    const scale = Math.max(0.35, Math.min(3, Number(token.sizeScale) || 1));
    if (state.scene.fitTokensToGrid === false) return Math.max(12, Math.min(360, Math.round((Number(token.size) || 44) * scale)));
    const gridSize = Math.max(10, Number(state.scene.gridSize) || 50);
    const ratio = token.kind === "item" ? 0.62 : 0.84;
    return Math.max(12, Math.min(360, Math.round(gridSize * ratio * scale)));
  }
  function adjustTokenScale(token, delta) {
    const current = Math.max(0.35, Math.min(3, Number(token.sizeScale) || 1));
    const next = Math.max(0.35, Math.min(3, Math.round((current + delta) * 100) / 100));
    socket.emit("token:update", { id: token.id, sizeScale: next });
  }
  function emojiFor(kind) {
    return kind === "pc" ? "\u{1F9DD}" : kind === "npc" ? "\u{1F98A}" : "\u{1F338}";
  }
  function startDragToken(e, id) {
    if (e.button !== 0) return;
    if (!startDragTokenAt(e.clientX, e.clientY, e.currentTarget, id)) return;
    e.preventDefault();
  }
  function startDragTokenAt(clientX, clientY, element, id) {
    if (selectedTool !== "move") return false;
    if (!(element instanceof HTMLElement)) return false;
    const token = state.tokens.find((entry) => entry.id === id);
    if (!token?.canControl) {
      showToast("You can only move your own character token.");
      return false;
    }
    draggingToken = id;
    const rect = element.getBoundingClientRect();
    dragOffset.x = (clientX - (rect.left + rect.width / 2)) / mapScale;
    dragOffset.y = (clientY - (rect.top + rect.height / 2)) / mapScale;
    return true;
  }
  function moveDraggedToken(clientX, clientY) {
    if (!draggingToken) return;
    const stage = getRequiredElement("#map-stage");
    const rect = stage.getBoundingClientRect();
    const x = (clientX - rect.left) / mapScale - dragOffset.x;
    const y = (clientY - rect.top) / mapScale - dragOffset.y;
    const el = document.querySelector(`.token-on-map[data-id="${draggingToken}"]`);
    if (el) {
      el.style.left = x + "px";
      el.style.top = y + "px";
    }
  }
  function finishDraggedToken() {
    if (!draggingToken) return;
    const el = document.querySelector(`.token-on-map[data-id="${draggingToken}"]`);
    if (el) {
      let x = parseFloat(el.style.left);
      let y = parseFloat(el.style.top);
      if (getRequiredInput("snap-toggle").checked) {
        const size = Math.max(10, Number(state.scene.gridSize) || 50);
        x = snapCoordinateToCell(x, size, state.scene.gridOffsetX);
        y = snapCoordinateToCell(y, size, state.scene.gridOffsetY);
        el.style.left = x + "px";
        el.style.top = y + "px";
      }
      socket.emit("token:move", { id: draggingToken, x, y });
    }
    draggingToken = null;
    draggingTokenTouchId = null;
  }
  function cancelDraggedToken() {
    if (!draggingToken) return;
    const token = state?.tokens?.find((entry) => entry.id === draggingToken);
    const el = document.querySelector(`.token-on-map[data-id="${draggingToken}"]`);
    if (token && el) {
      el.style.left = token.x + "px";
      el.style.top = token.y + "px";
    }
    draggingToken = null;
    draggingTokenTouchId = null;
  }
  document.addEventListener("mousemove", (e) => {
    moveDraggedToken(e.clientX, e.clientY);
  });
  document.addEventListener("mouseup", () => finishDraggedToken());
  document.addEventListener("touchmove", (event) => {
    if (!draggingToken || draggingTokenTouchId === null) return;
    const touch = Array.from(event.touches).find((entry) => entry.identifier === draggingTokenTouchId);
    if (!touch) return;
    event.preventDefault();
    moveDraggedToken(touch.clientX, touch.clientY);
  }, { passive: false });
  document.addEventListener("touchend", (event) => {
    if (!draggingToken || draggingTokenTouchId === null) return;
    const ended = Array.from(event.changedTouches).some((entry) => entry.identifier === draggingTokenTouchId);
    if (!ended) return;
    event.preventDefault();
    finishDraggedToken();
  }, { passive: false });
  document.addEventListener("touchcancel", (event) => {
    if (!draggingToken || draggingTokenTouchId === null) return;
    const cancelled = Array.from(event.changedTouches).some((entry) => entry.identifier === draggingTokenTouchId);
    if (cancelled) cancelDraggedToken();
  }, { passive: false });
  getRequiredButton("tool-move").onclick = () => setTool("move");
  getRequiredButton("tool-pan").onclick = () => setTool("pan");
  getRequiredButton("tool-grid-move").onclick = () => setTool("grid-move");
  getRequiredButton("tool-ruler").onclick = () => setTool("ruler");
  getRequiredButton("tool-ping").onclick = () => setTool("ping");
  getRequiredButton("tool-doodle").onclick = () => setTool("doodle");
  getRequiredButton("tool-eraser").onclick = () => setTool("eraser");
  getRequiredButton("tool-fog-reveal").onclick = () => setTool("fog-reveal");
  getRequiredButton("tool-fog-hide").onclick = () => setTool("fog-hide");
  function setTool(tool) {
    if ((tool === "doodle" || tool === "eraser") && !canDoodle()) return showToast("Player doodling is not enabled for this scene.");
    if (tool.startsWith("fog-") && (myRole !== "dm" || !state.scene.fogEnabled)) return showToast("Enable fog of war first.");
    if (tool === "grid-move" && myRole !== "dm") return;
    const previousTool = selectedTool;
    selectedTool = tool;
    if ((previousTool === "doodle" || previousTool === "eraser") && tool !== previousTool) cancelDoodle();
    ["move", "pan", "grid-move", "ruler", "ping", "doodle", "eraser", "fog-reveal", "fog-hide"].forEach((name) => {
      getElementById(`tool-${name}`)?.classList.toggle("active", tool === name);
    });
    const stage = getRequiredElement("#map-stage");
    stage.classList.toggle("doodling", tool === "doodle" || tool === "eraser");
    stage.classList.toggle("erasing", tool === "eraser");
    stage.classList.toggle("panning", tool === "pan");
    stage.classList.toggle("grid-moving", tool === "grid-move");
    stage.classList.toggle("measuring", tool === "ruler");
    stage.classList.toggle("pinging", tool === "ping");
    stage.classList.toggle("fog-editing", tool.startsWith("fog-"));
    if (previousTool === "ping" && tool !== "ping") socket.emit("pointer:hide");
    if (tool !== "ruler") clearRuler();
    if (tool === "ruler" && previousTool !== "ruler") showToast("Drag to measure, or if you're on mobile, tap a start square and then an end square.");
    clearMapAreaSelection();
  }
  function canDoodle() {
    return myRole === "dm" || !!state?.scene?.playerDoodlingEnabled;
  }
  function updateMapPermissionControls() {
    if (!state) return;
    getRequiredInput("player-doodling-toggle").checked = !!state.scene.playerDoodlingEnabled;
    getRequiredInput("token-labels-toggle").checked = state.scene.showTokenLabelsToPlayers !== false;
    getRequiredInput("fog-enabled-toggle").checked = !!state.scene.fogEnabled;
    document.querySelectorAll(".doodle-control").forEach((element) => element.classList.toggle("hidden", !canDoodle()));
    document.querySelectorAll(".fog-tool").forEach((element) => element.classList.toggle("hidden", myRole !== "dm" || !state.scene.fogEnabled));
    if ((selectedTool === "doodle" || selectedTool === "eraser") && !canDoodle()) setTool("move");
    if (selectedTool.startsWith("fog-") && !state.scene.fogEnabled) setTool("move");
  }
  getRequiredButton("clear-doodles-btn").onclick = () => socket.emit("scene:doodle:clear");
  getRequiredButton("undo-doodle-btn").onclick = () => socket.emit("scene:doodle:undo");
  getRequiredInput("player-doodling-toggle").onchange = () => socket.emit("scene:setPlayerDoodling", { enabled: getRequiredInput("player-doodling-toggle").checked });
  getRequiredInput("token-labels-toggle").onchange = () => socket.emit("scene:setTokenLabels", { visible: getRequiredInput("token-labels-toggle").checked });
  getRequiredInput("fog-enabled-toggle").onchange = () => socket.emit("scene:setFog", { enabled: getRequiredInput("fog-enabled-toggle").checked });
  getRequiredButton("undo-fog-btn").onclick = () => socket.emit("scene:fog:undo");
  getRequiredButton("reset-fog-btn").onclick = () => {
    if (confirm("Reset fog to fully covered?")) socket.emit("scene:fog:reset");
  };
  const mapStageWrap = getRequiredElement("#map-stage-wrap");
  mapStageWrap.addEventListener("mousedown", (e) => {
    const canStartPan = selectedTool === "pan" && e.button === 0 || e.button === 1 || spacePanPressed && e.button === 0;
    if (selectedTool === "grid-move" && e.button === 0 && myRole === "dm" && isMapGestureTarget(e.target)) {
      e.preventDefault();
      gridMoveStart = {
        clientX: e.clientX,
        clientY: e.clientY,
        offsetX: Number(state.scene.gridOffsetX) || 0,
        offsetY: Number(state.scene.gridOffsetY) || 0
      };
      return;
    }
    if (!canStartPan || !isMapGestureTarget(e.target)) return;
    e.preventDefault();
    panStart = { clientX: e.clientX, clientY: e.clientY, x: mapPan.x, y: mapPan.y };
    mapStageWrap.classList.add("is-panning");
  });
  document.addEventListener("mousemove", (e) => {
    if (gridMoveStart) {
      const grid = getRequiredElement("#grid-overlay");
      const gridSize = Math.max(10, Number(state.scene.gridSize) || 50);
      const dx = (e.clientX - gridMoveStart.clientX) / mapScale;
      const dy = (e.clientY - gridMoveStart.clientY) / mapScale;
      const previewX = ((gridMoveStart.offsetX + dx) % gridSize + gridSize) % gridSize;
      const previewY = ((gridMoveStart.offsetY + dy) % gridSize + gridSize) % gridSize;
      grid.style.backgroundPosition = `${previewX}px ${previewY}px`;
      gridMoveStart.currentX = previewX;
      gridMoveStart.currentY = previewY;
      return;
    }
    if (!panStart) return;
    mapPan.x = panStart.x + e.clientX - panStart.clientX;
    mapPan.y = panStart.y + e.clientY - panStart.clientY;
    applyMapTransform();
  });
  document.addEventListener("mouseup", () => {
    if (gridMoveStart) {
      if (gridMoveStart.currentX !== void 0) {
        socket.emit("scene:setGrid", {
          gridSize: Number(getRequiredInput("grid-size").value) || 50,
          gridVisible: getRequiredInput("grid-toggle").checked,
          gridColor: getRequiredInput("grid-color").value,
          snapToGrid: getRequiredInput("snap-toggle").checked,
          fitTokensToGrid: getRequiredInput("fit-token-toggle").checked,
          gridOffsetX: gridMoveStart.currentX,
          gridOffsetY: gridMoveStart.currentY
        });
      }
      gridMoveStart = null;
    }
    panStart = null;
    mapStageWrap.classList.remove("is-panning");
  });
  document.addEventListener("keydown", (event) => {
    const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
    if (event.code !== "Space" || typing) return;
    spacePanPressed = true;
    mapStageWrap.classList.add("space-pan-ready");
    if (getRequiredElement("#view-map").classList.contains("active")) event.preventDefault();
  });
  document.addEventListener("keyup", (event) => {
    if (event.code !== "Space") return;
    spacePanPressed = false;
    mapStageWrap.classList.remove("space-pan-ready");
  });
  mapStageWrap.addEventListener("wheel", (event) => {
    if (!isMapGestureTarget(event.target)) return;
    event.preventDefault();
    const sensitivity = event.ctrlKey ? 6e-3 : 15e-4;
    const nextScale = mapScale * Math.exp(-event.deltaY * sensitivity);
    setMapZoom(nextScale, { clientX: event.clientX, clientY: event.clientY });
  }, { passive: false });
  mapStageWrap.addEventListener("touchstart", (event) => {
    if (!isMapGestureTarget(event.target)) return;
    if (event.touches.length >= 2) {
      event.preventDefault();
      cancelDraggedToken();
      cancelDoodle();
      if (touchGesture?.type === "ruler" || rulerAnchorPoint) clearRuler();
      touchGesture = createPinchGesture(event.touches);
    } else if (event.touches.length === 1 && (selectedTool === "ruler" || selectedTool === "eraser")) {
      event.preventDefault();
      const touch = event.touches[0];
      if (selectedTool === "eraser") {
        socket.emit("scene:doodle:erase", getCanvasPos(touch));
        touchGesture = null;
        return;
      }
      const point = getCanvasPos(touch);
      const completingTap = !!rulerAnchorPoint;
      touchGesture = {
        type: "ruler",
        start: completingTap ? rulerAnchorPoint : point,
        startClientX: touch.clientX,
        startClientY: touch.clientY,
        moved: false,
        completingTap
      };
      updateRuler(touchGesture.start, point);
    } else if (event.touches.length === 1 && selectedTool === "pan") {
      event.preventDefault();
      const touch = event.touches[0];
      touchGesture = {
        type: "pan",
        clientX: touch.clientX,
        clientY: touch.clientY,
        pan: { ...mapPan }
      };
      mapStageWrap.classList.add("is-panning");
    }
  }, { passive: false });
  mapStageWrap.addEventListener("touchmove", (event) => {
    if (event.touches.length >= 2) {
      event.preventDefault();
      cancelDraggedToken();
      cancelDoodle();
      if (touchGesture?.type === "ruler" || rulerAnchorPoint) clearRuler();
      if (touchGesture?.type !== "pinch") touchGesture = createPinchGesture(event.touches);
      const current = touchMetrics(event.touches);
      const wrapperRect = mapStageWrap.getBoundingClientRect();
      const anchor = {
        x: current.center.x - wrapperRect.left,
        y: current.center.y - wrapperRect.top
      };
      const next = positionStagePoint({
        stagePoint: touchGesture.stagePoint,
        anchor,
        nextScale: touchGesture.scale * (current.distance / Math.max(1, touchGesture.distance))
      });
      mapScale = next.scale;
      mapPan = next.pan;
      applyMapTransform();
    } else if (event.touches.length === 1 && touchGesture?.type === "ruler") {
      event.preventDefault();
      const touch = event.touches[0];
      if (Math.hypot(touch.clientX - touchGesture.startClientX, touch.clientY - touchGesture.startClientY) >= 8) {
        touchGesture.moved = true;
      }
      updateRuler(touchGesture.start, getCanvasPos(touch));
    } else if (event.touches.length === 1 && touchGesture?.type === "pan") {
      event.preventDefault();
      const touch = event.touches[0];
      mapPan.x = touchGesture.pan.x + touch.clientX - touchGesture.clientX;
      mapPan.y = touchGesture.pan.y + touch.clientY - touchGesture.clientY;
      applyMapTransform();
    }
  }, { passive: false });
  mapStageWrap.addEventListener("touchend", (event) => {
    if (touchGesture?.type === "ruler") {
      event.preventDefault();
      const touch = event.changedTouches[0];
      const end = touch ? getCanvasPos(touch) : touchGesture.start;
      if (!touchGesture.moved && !touchGesture.completingTap) {
        rulerAnchorPoint = touchGesture.start;
        updateRuler(rulerAnchorPoint, rulerAnchorPoint);
        showToast("Start placed. Tap the ending square.");
      } else {
        updateRuler(touchGesture.start, end);
        rulerAnchorPoint = null;
      }
      touchGesture = null;
    } else if (event.touches.length === 1 && selectedTool === "pan") {
      const touch = event.touches[0];
      touchGesture = {
        type: "pan",
        clientX: touch.clientX,
        clientY: touch.clientY,
        pan: { ...mapPan }
      };
    } else if (event.touches.length < 2) {
      touchGesture = null;
      mapStageWrap.classList.remove("is-panning");
    }
  }, { passive: false });
  mapStageWrap.addEventListener("touchcancel", () => {
    if (touchGesture?.type === "ruler") {
      if (rulerAnchorPoint) updateRuler(rulerAnchorPoint, rulerAnchorPoint);
      else clearRuler();
    }
    touchGesture = null;
    mapStageWrap.classList.remove("is-panning");
  });
  function isMapGestureTarget(target) {
    return target instanceof Element && !!target.closest("#map-stage, #empty-map") && !target.closest("button, input, select, textarea, label");
  }
  function touchMetrics(touches) {
    const first = touches[0];
    const second = touches[1];
    return {
      center: {
        x: (first.clientX + second.clientX) / 2,
        y: (first.clientY + second.clientY) / 2
      },
      distance: Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY)
    };
  }
  function createPinchGesture(touches) {
    const metrics = touchMetrics(touches);
    const wrapperRect = mapStageWrap.getBoundingClientRect();
    const anchor = {
      x: metrics.center.x - wrapperRect.left,
      y: metrics.center.y - wrapperRect.top
    };
    mapStageWrap.classList.add("is-panning");
    return {
      type: "pinch",
      distance: metrics.distance,
      scale: mapScale,
      stagePoint: {
        x: (anchor.x - mapPan.x) / mapScale,
        y: (anchor.y - mapPan.y) / mapScale
      }
    };
  }
  const mapStage = getRequiredElement("#map-stage");
  mapStage.addEventListener("mousedown", (event) => {
    if (event.button !== 0) return;
    const point = getCanvasPos(event);
    if (selectedTool === "ruler") {
      event.preventDefault();
      rulerAnchorPoint = null;
      rulerStartPoint = point;
      updateRuler(point, point);
    } else if (selectedTool === "ping") {
      event.preventDefault();
      socket.emit("pointer:ping", point);
    } else if (selectedTool === "eraser") {
      event.preventDefault();
      socket.emit("scene:doodle:erase", point);
    } else if (selectedTool === "fog-reveal" || selectedTool === "fog-hide") {
      event.preventDefault();
      mapAreaDrag = { start: point, current: point, mode: selectedTool === "fog-reveal" ? "reveal" : "hide" };
      updateMapAreaSelection(mapAreaDrag);
    }
  });
  mapStage.addEventListener("mousemove", (event) => {
    if (selectedTool !== "ping") return;
    const now = Date.now();
    if (now - lastPointerSentAt < 45) return;
    lastPointerSentAt = now;
    socket.emit("pointer:move", getCanvasPos(event));
  });
  mapStage.addEventListener("mouseleave", () => {
    if (selectedTool === "ping") socket.emit("pointer:hide");
  });
  document.addEventListener("mousemove", (event) => {
    if (rulerStartPoint) updateRuler(rulerStartPoint, getCanvasPos(event));
    if (mapAreaDrag) {
      mapAreaDrag.current = getCanvasPos(event);
      updateMapAreaSelection(mapAreaDrag);
    }
  });
  document.addEventListener("mouseup", (event) => {
    if (rulerStartPoint) {
      updateRuler(rulerStartPoint, getCanvasPos(event));
      rulerStartPoint = null;
    }
    if (mapAreaDrag) {
      const current = getCanvasPos(event);
      const x = Math.min(mapAreaDrag.start.x, current.x);
      const y = Math.min(mapAreaDrag.start.y, current.y);
      const width = Math.abs(current.x - mapAreaDrag.start.x);
      const height = Math.abs(current.y - mapAreaDrag.start.y);
      if (width >= 3 && height >= 3) socket.emit("scene:fog:add", { mode: mapAreaDrag.mode, x, y, width, height });
      mapAreaDrag = null;
      clearMapAreaSelection();
    }
  });
  function updateRuler(start, end) {
    const overlay = getRequiredElement("#ruler-overlay");
    const line = getRequiredElement("#ruler-line");
    const startDot = getRequiredElement("#ruler-start");
    const endDot = getRequiredElement("#ruler-end");
    const label = getRequiredElement("#ruler-label");
    const gridSize = Math.max(10, Number(state.scene.gridSize) || 50);
    const measurement = gridMeasurement(
      start,
      end,
      gridSize,
      state.scene.gridOffsetX,
      state.scene.gridOffsetY
    );
    overlay.classList.add("visible");
    line.setAttribute("x1", String(measurement.start.x));
    line.setAttribute("y1", String(measurement.start.y));
    line.setAttribute("x2", String(measurement.end.x));
    line.setAttribute("y2", String(measurement.end.y));
    startDot.setAttribute("cx", String(measurement.start.x));
    startDot.setAttribute("cy", String(measurement.start.y));
    endDot.setAttribute("cx", String(measurement.end.x));
    endDot.setAttribute("cy", String(measurement.end.y));
    label.setAttribute("x", String((measurement.start.x + measurement.end.x) / 2));
    label.setAttribute("y", String((measurement.start.y + measurement.end.y) / 2 - 10));
    const squareLabel = measurement.squares === 1 ? "square" : "squares";
    label.textContent = `${measurement.squares} ${squareLabel} \xB7 ${measurement.feet} ft`;
  }
  function clearRuler() {
    rulerStartPoint = null;
    rulerAnchorPoint = null;
    getRequiredElement("#ruler-overlay").classList.remove("visible");
  }
  function updateMapAreaSelection(drag) {
    const selection = getRequiredElement("#map-area-selection");
    const x = Math.min(drag.start.x, drag.current.x);
    const y = Math.min(drag.start.y, drag.current.y);
    selection.style.left = `${x}px`;
    selection.style.top = `${y}px`;
    selection.style.width = `${Math.abs(drag.current.x - drag.start.x)}px`;
    selection.style.height = `${Math.abs(drag.current.y - drag.start.y)}px`;
    selection.className = `visible ${drag.mode}`;
  }
  function clearMapAreaSelection() {
    mapAreaDrag = null;
    const selection = getRequiredElement("#map-area-selection");
    selection.className = "";
    selection.style.width = "0";
    selection.style.height = "0";
  }
  getRequiredInput("grid-toggle").onchange = () => {
    socket.emit("scene:setGrid", {
      gridSize: Number(getRequiredInput("grid-size").value) || 50,
      gridVisible: getRequiredInput("grid-toggle").checked,
      gridColor: getRequiredInput("grid-color").value,
      snapToGrid: getRequiredInput("snap-toggle").checked,
      fitTokensToGrid: getRequiredInput("fit-token-toggle").checked
    });
  };
  getRequiredInput("grid-size").onchange = () => {
    socket.emit("scene:setGrid", {
      gridSize: Number(getRequiredInput("grid-size").value) || 50,
      gridVisible: getRequiredInput("grid-toggle").checked,
      gridColor: getRequiredInput("grid-color").value,
      snapToGrid: getRequiredInput("snap-toggle").checked,
      fitTokensToGrid: getRequiredInput("fit-token-toggle").checked
    });
  };
  getRequiredInput("grid-color").oninput = () => {
    getRequiredElement("#grid-overlay").style.setProperty("--grid-color", getRequiredInput("grid-color").value);
  };
  getRequiredInput("grid-color").onchange = () => {
    socket.emit("scene:setGrid", {
      gridSize: Number(getRequiredInput("grid-size").value) || 50,
      gridVisible: getRequiredInput("grid-toggle").checked,
      gridColor: getRequiredInput("grid-color").value,
      snapToGrid: getRequiredInput("snap-toggle").checked,
      fitTokensToGrid: getRequiredInput("fit-token-toggle").checked
    });
  };
  getRequiredInput("snap-toggle").onchange = () => {
    socket.emit("scene:setGrid", {
      gridSize: Number(getRequiredInput("grid-size").value) || 50,
      gridVisible: getRequiredInput("grid-toggle").checked,
      gridColor: getRequiredInput("grid-color").value,
      snapToGrid: getRequiredInput("snap-toggle").checked,
      fitTokensToGrid: getRequiredInput("fit-token-toggle").checked
    });
  };
  getRequiredInput("fit-token-toggle").onchange = () => {
    socket.emit("scene:setGrid", {
      gridSize: Number(getRequiredInput("grid-size").value) || 50,
      gridVisible: getRequiredInput("grid-toggle").checked,
      gridColor: getRequiredInput("grid-color").value,
      snapToGrid: getRequiredInput("snap-toggle").checked,
      fitTokensToGrid: getRequiredInput("fit-token-toggle").checked
    });
  };
  getRequiredSelect("time-of-day-select").onchange = () => {
    socket.emit("scene:setTimeOfDay", { timeOfDay: getRequiredSelect("time-of-day-select").value });
  };
  getRequiredButton("grid-offset-reset").onclick = () => {
    socket.emit("scene:setGrid", {
      gridSize: Number(getRequiredInput("grid-size").value) || 50,
      gridVisible: getRequiredInput("grid-toggle").checked,
      gridColor: getRequiredInput("grid-color").value,
      snapToGrid: getRequiredInput("snap-toggle").checked,
      fitTokensToGrid: getRequiredInput("fit-token-toggle").checked,
      gridOffsetX: 0,
      gridOffsetY: 0
    });
  };
  getRequiredButton("zoom-in").onclick = () => setMapZoom(mapScale * 1.2, viewportCenter());
  getRequiredButton("zoom-out").onclick = () => setMapZoom(mapScale / 1.2, viewportCenter());
  getRequiredButton("zoom-reset").onclick = () => {
    mapScale = 1;
    mapPan = { x: 0, y: 0 };
    applyMapTransform();
  };
  getRequiredButton("zoom-fit").onclick = fitMapToViewport;
  getRequiredButton("toggle-initiative-btn").onclick = () => {
    const mapView = getRequiredElement("#view-map");
    const collapsed = mapView.classList.toggle("initiative-collapsed");
    getRequiredButton("toggle-initiative-btn").setAttribute("aria-expanded", String(!collapsed));
  };
  function setMapZoom(value, clientPoint = viewportCenter()) {
    const wrapperRect = mapStageWrap.getBoundingClientRect();
    const anchor = {
      x: clientPoint.clientX - wrapperRect.left,
      y: clientPoint.clientY - wrapperRect.top
    };
    const next = zoomAroundPoint({
      pan: mapPan,
      scale: mapScale,
      nextScale: clampScale(Math.round(value * 1e3) / 1e3),
      anchor
    });
    mapScale = next.scale;
    mapPan = next.pan;
    applyMapTransform();
  }
  function viewportCenter() {
    const rect = mapStageWrap.getBoundingClientRect();
    return { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
  }
  function fitMapToViewport() {
    const stage = getRequiredElement("#map-stage");
    const stageWidth = stage.offsetWidth;
    const stageHeight = stage.offsetHeight;
    if (!stageWidth || !stageHeight) return;
    const fitted = fitStageInViewport({
      stageWidth,
      stageHeight,
      viewportWidth: mapStageWrap.clientWidth,
      viewportHeight: mapStageWrap.clientHeight,
      padding: 24
    });
    mapScale = fitted.scale;
    mapPan = fitted.pan;
    applyMapTransform();
  }
  function applyMapTransform() {
    const stage = getRequiredElement("#map-stage");
    stage.style.transform = `translate(${mapPan.x}px, ${mapPan.y}px) scale(${mapScale})`;
    getRequiredElement("#zoom-level").textContent = Math.round(mapScale * 100) + "%";
  }
  function renderFog() {
    const canvas = getRequiredElement("#fog-canvas");
    if (!state) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.classList.toggle("active", !!state.scene.fogEnabled);
    if (!state.scene.fogEnabled || !canvas.width || !canvas.height) return;
    const fogColor = myRole === "dm" ? "rgba(25, 32, 25, .52)" : "rgb(18, 23, 19)";
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = fogColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    (state.scene.fogShapes || []).forEach((shape) => {
      if (shape.mode === "reveal") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "rgba(0,0,0,1)";
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = fogColor;
      }
      ctx.fillRect(Number(shape.x) || 0, Number(shape.y) || 0, Number(shape.width) || 0, Number(shape.height) || 0);
    });
    ctx.globalCompositeOperation = "source-over";
  }
  function renderSharedPointer({ id, name, color, x, y }) {
    if (!id || !Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) return;
    let pointer = findSharedPointer(id);
    if (!pointer) {
      pointer = document.createElement("div");
      pointer.className = "shared-pointer";
      pointer.dataset.pointerId = id;
      const dot = document.createElement("span");
      dot.className = "shared-pointer-dot";
      const label = document.createElement("span");
      label.className = "shared-pointer-label";
      pointer.append(dot, label);
      getRequiredElement("#map-stage").appendChild(pointer);
    }
    pointer.style.left = `${Number(x)}px`;
    pointer.style.top = `${Number(y)}px`;
    pointer.style.setProperty("--pointer-color", color || "#d98a9e");
    pointer.querySelector(".shared-pointer-label").textContent = name || "Player";
    pointer.classList.remove("fading");
    clearTimeout(pointerFadeTimers.get(id));
    pointerFadeTimers.set(id, setTimeout(() => pointer.classList.add("fading"), 1200));
  }
  function removeSharedPointer(id) {
    if (!id) return;
    const pointer = findSharedPointer(id);
    if (pointer) pointer.remove();
    clearTimeout(pointerFadeTimers.get(id));
    pointerFadeTimers.delete(id);
  }
  function findSharedPointer(id) {
    return [...document.querySelectorAll(".shared-pointer")].find((pointer) => pointer.dataset.pointerId === String(id));
  }
  function renderSharedPing({ name, color, x, y }) {
    if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) return;
    const ping = document.createElement("div");
    ping.className = "shared-ping";
    ping.style.left = `${Number(x)}px`;
    ping.style.top = `${Number(y)}px`;
    ping.style.setProperty("--pointer-color", color || "#d98a9e");
    const label = document.createElement("span");
    label.textContent = name || "Player";
    ping.appendChild(label);
    getRequiredElement("#map-stage").appendChild(ping);
    setTimeout(() => ping.remove(), 1500);
  }
  let isDrawing = false;
  let isErasing = false;
  let currentPath = null;
  let lastErasePoint = null;
  let doodleTouchId = null;
  const doodleCanvas = getRequiredElement("#doodle-canvas");
  const doodleCtx = doodleCanvas.getContext("2d");
  doodleCanvas.onmousedown = (event) => {
    if (event.button !== 0) return;
    startDoodle(getCanvasPos(event));
  };
  doodleCanvas.onmousemove = (event) => continueDoodle(getCanvasPos(event));
  document.addEventListener("mouseup", () => finishDoodle());
  doodleCanvas.addEventListener("touchstart", (event) => {
    if (selectedTool !== "doodle" && selectedTool !== "eraser") return;
    if (event.touches.length !== 1) {
      cancelDoodle();
      return;
    }
    const touch = event.touches[0];
    event.preventDefault();
    if (startDoodle(getCanvasPos(touch))) doodleTouchId = touch.identifier;
  }, { passive: false });
  doodleCanvas.addEventListener("touchmove", (event) => {
    if (!isDrawing && !isErasing || doodleTouchId === null) return;
    if (event.touches.length !== 1) {
      cancelDoodle();
      return;
    }
    const touch = Array.from(event.touches).find((entry) => entry.identifier === doodleTouchId);
    if (!touch) return;
    event.preventDefault();
    continueDoodle(getCanvasPos(touch));
  }, { passive: false });
  doodleCanvas.addEventListener("touchend", (event) => {
    if (!isDrawing && !isErasing || doodleTouchId === null) return;
    const touch = Array.from(event.changedTouches).find((entry) => entry.identifier === doodleTouchId);
    if (!touch) return;
    event.preventDefault();
    continueDoodle(getCanvasPos(touch));
    finishDoodle();
  }, { passive: false });
  doodleCanvas.addEventListener("touchcancel", (event) => {
    if (doodleTouchId === null) return;
    const cancelled = Array.from(event.changedTouches).some((entry) => entry.identifier === doodleTouchId);
    if (cancelled) cancelDoodle();
  }, { passive: false });
  function startDoodle(point) {
    if (!canDoodle()) return false;
    if (selectedTool === "eraser") {
      isErasing = true;
      lastErasePoint = point;
      socket.emit("scene:doodle:erase", point);
      return true;
    }
    if (selectedTool !== "doodle") return false;
    isDrawing = true;
    currentPath = {
      id: "d" + Date.now(),
      color: getElementById("doodle-color").value,
      width: 3,
      points: [point]
    };
    return true;
  }
  function continueDoodle(point) {
    if (isErasing) {
      if (lastErasePoint && Math.hypot(point.x - lastErasePoint.x, point.y - lastErasePoint.y) >= 3) {
        lastErasePoint = point;
        socket.emit("scene:doodle:erase", point);
      }
      return;
    }
    if (!isDrawing || !currentPath) return;
    const previous = currentPath.points[currentPath.points.length - 1];
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < 0.25) return;
    currentPath.points.push(point);
    drawDoodlePath(currentPath);
  }
  function finishDoodle() {
    if (isErasing) {
      isErasing = false;
      lastErasePoint = null;
      doodleTouchId = null;
      return;
    }
    if (isDrawing && currentPath && currentPath.points.length > 1) socket.emit("scene:doodle:add", currentPath);
    isDrawing = false;
    currentPath = null;
    doodleTouchId = null;
  }
  function cancelDoodle() {
    if (!isDrawing && !isErasing && doodleTouchId === null) return;
    isDrawing = false;
    isErasing = false;
    currentPath = null;
    lastErasePoint = null;
    doodleTouchId = null;
    if (state?.scene) redrawAllDoodles();
  }
  function getCanvasPos(event) {
    const rect = doodleCanvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / mapScale, y: (event.clientY - rect.top) / mapScale };
  }
  function drawDoodlePath(path) {
    doodleCtx.strokeStyle = path.color;
    doodleCtx.lineWidth = path.width;
    doodleCtx.lineCap = "round";
    doodleCtx.lineJoin = "round";
    doodleCtx.beginPath();
    path.points.forEach((point, index) => {
      if (index === 0) doodleCtx.moveTo(point.x, point.y);
      else doodleCtx.lineTo(point.x, point.y);
    });
    doodleCtx.stroke();
  }
  function clearDoodleCanvas() {
    doodleCtx.clearRect(0, 0, doodleCanvas.width, doodleCanvas.height);
  }
  function redrawAllDoodles() {
    clearDoodleCanvas();
    state.scene.doodlePaths.forEach((path) => drawDoodlePath(path));
  }
  const doodleCornerCanvas = getElementById("doodle-corner-canvas");
  const doodleCornerContext = doodleCornerCanvas.getContext("2d");
  let doodleCornerDrawing = false;
  let doodleCornerPath = null;
  let doodleCornerErasing = false;
  let doodleCornerLastErasePoint = null;
  let doodleCornerOpen = false;
  let doodleCornerTool = "draw";
  let doodleCornerDrag = null;
  const doodleCornerPanel = getElementById("doodle-corner");
  const doodleCornerToggle = getElementById("doodle-corner-toggle");
  const doodleCornerDragHandle = getElementById("doodle-corner-drag-handle");
  const doodleCornerDrawButton = getElementById("doodle-corner-draw-btn");
  const doodleCornerEraserButton = getElementById("doodle-corner-eraser-btn");
  function setDoodleCornerOpen(open) {
    doodleCornerOpen = !!open;
    doodleCornerPanel.classList.toggle("hidden", !doodleCornerOpen);
    doodleCornerToggle.setAttribute("aria-expanded", String(doodleCornerOpen));
    if (doodleCornerOpen) resetDoodleCornerPosition();
  }
  function resetDoodleCornerPosition() {
    const mapStageWrap2 = getElementById("map-stage-wrap");
    if (!mapStageWrap2) return;
    doodleCornerPanel.style.position = "fixed";
    doodleCornerPanel.style.margin = "0";
    const anchor = mapStageWrap2.getBoundingClientRect();
    const toolbar = document.querySelector("#map-stage-wrap > .map-toolbar");
    const toolbarRect = toolbar?.getBoundingClientRect();
    const panelRect = doodleCornerPanel.getBoundingClientRect();
    const gutter = 8;
    const maxLeft = Math.max(gutter, window.innerWidth - panelRect.width - gutter);
    const maxTop = Math.max(gutter, window.innerHeight - panelRect.height - gutter);
    const minimumTop = toolbarRect ? toolbarRect.bottom + gutter : anchor.top + gutter;
    doodleCornerPanel.style.left = `${Math.min(Math.max(anchor.left + 10, gutter), maxLeft)}px`;
    doodleCornerPanel.style.top = `${Math.min(Math.max(minimumTop, gutter), maxTop)}px`;
  }
  function clampDoodleCornerPosition(left, top) {
    const panelRect = doodleCornerPanel.getBoundingClientRect();
    const gutter = 8;
    const maxLeft = Math.max(gutter, window.innerWidth - panelRect.width - gutter);
    const maxTop = Math.max(gutter, window.innerHeight - panelRect.height - gutter);
    const toolbar = document.querySelector("#map-stage-wrap > .map-toolbar");
    const toolbarRect = toolbar?.getBoundingClientRect();
    const minimumTop = toolbarRect ? toolbarRect.bottom + gutter : gutter;
    doodleCornerPanel.style.left = `${Math.min(Math.max(left, gutter), maxLeft)}px`;
    doodleCornerPanel.style.top = `${Math.min(Math.max(top, minimumTop), maxTop)}px`;
  }
  function setDoodleCornerTool(tool) {
    doodleCornerTool = tool === "eraser" ? "eraser" : "draw";
    doodleCornerDrawButton.classList.toggle("active", doodleCornerTool === "draw");
    doodleCornerEraserButton.classList.toggle("active", doodleCornerTool === "eraser");
    doodleCornerCanvas.classList.toggle("erasing", doodleCornerTool === "eraser");
  }
  function renderDoodleCorner() {
    if (!doodleCornerContext || !state) return;
    doodleCornerContext.clearRect(0, 0, doodleCornerCanvas.width, doodleCornerCanvas.height);
    (state.scene.doodleCornerPaths || []).forEach((path) => drawDoodleCornerPath(path));
  }
  function drawDoodleCornerPath(path) {
    if (!doodleCornerContext || !Array.isArray(path?.points) || path.points.length < 2) return;
    doodleCornerContext.strokeStyle = path.color || "#d98a9e";
    doodleCornerContext.lineWidth = Number(path.width) || 3;
    doodleCornerContext.lineCap = "round";
    doodleCornerContext.lineJoin = "round";
    doodleCornerContext.beginPath();
    path.points.forEach((point, index) => {
      if (index === 0) doodleCornerContext.moveTo(point.x, point.y);
      else doodleCornerContext.lineTo(point.x, point.y);
    });
    doodleCornerContext.stroke();
  }
  function doodleCornerPoint(event) {
    const rect = doodleCornerCanvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * doodleCornerCanvas.width / rect.width,
      y: (event.clientY - rect.top) * doodleCornerCanvas.height / rect.height
    };
  }
  doodleCornerCanvas.onpointerdown = (event) => {
    if (!state || !joined) return;
    event.preventDefault();
    if (doodleCornerTool === "eraser") {
      doodleCornerErasing = true;
      doodleCornerLastErasePoint = doodleCornerPoint(event);
      doodleCornerCanvas.setPointerCapture(event.pointerId);
      socket.emit("scene:doodleCorner:erase", doodleCornerLastErasePoint);
      return;
    }
    doodleCornerDrawing = true;
    doodleCornerCanvas.setPointerCapture(event.pointerId);
    doodleCornerPath = {
      color: getElementById("doodle-corner-color").value,
      width: 3,
      points: [doodleCornerPoint(event)]
    };
  };
  doodleCornerCanvas.onpointermove = (event) => {
    if (doodleCornerErasing) {
      const point2 = doodleCornerPoint(event);
      if (Math.hypot(point2.x - doodleCornerLastErasePoint.x, point2.y - doodleCornerLastErasePoint.y) >= 3) {
        doodleCornerLastErasePoint = point2;
        socket.emit("scene:doodleCorner:erase", point2);
      }
      return;
    }
    if (!doodleCornerDrawing || !doodleCornerPath) return;
    const point = doodleCornerPoint(event);
    const previous = doodleCornerPath.points[doodleCornerPath.points.length - 1];
    if (Math.hypot(point.x - previous.x, point.y - previous.y) < 1) return;
    doodleCornerPath.points.push(point);
    drawDoodleCornerPath(doodleCornerPath);
  };
  function finishDoodleCorner(event) {
    if (doodleCornerErasing) {
      doodleCornerErasing = false;
      doodleCornerLastErasePoint = null;
      if (event) doodleCornerCanvas.releasePointerCapture?.(event.pointerId);
      return;
    }
    if (!doodleCornerDrawing || !doodleCornerPath) return;
    doodleCornerDrawing = false;
    if (doodleCornerPath.points.length > 1) socket.emit("scene:doodleCorner:add", doodleCornerPath);
    doodleCornerPath = null;
    if (event) doodleCornerCanvas.releasePointerCapture?.(event.pointerId);
  }
  doodleCornerCanvas.onpointerup = finishDoodleCorner;
  doodleCornerCanvas.onpointercancel = finishDoodleCorner;
  doodleCornerDrawButton.onclick = () => setDoodleCornerTool("draw");
  doodleCornerEraserButton.onclick = () => setDoodleCornerTool("eraser");
  doodleCornerToggle.onclick = () => setDoodleCornerOpen(!doodleCornerOpen);
  getElementById("doodle-corner-undo-btn").onclick = () => socket.emit("scene:doodleCorner:undo");
  getElementById("doodle-corner-clear-btn").onclick = () => socket.emit("scene:doodleCorner:clear");
  doodleCornerDragHandle.onpointerdown = (event) => {
    if (event.target instanceof Element && event.target.closest("button, input")) return;
    const rect = doodleCornerPanel.getBoundingClientRect();
    doodleCornerPanel.style.position = "fixed";
    doodleCornerPanel.style.left = `${rect.left}px`;
    doodleCornerPanel.style.top = `${rect.top}px`;
    doodleCornerPanel.style.margin = "0";
    doodleCornerDrag = { clientX: event.clientX, clientY: event.clientY, left: rect.left, top: rect.top };
    doodleCornerDragHandle.setPointerCapture(event.pointerId);
  };
  doodleCornerDragHandle.onpointermove = (event) => {
    if (!doodleCornerDrag) return;
    clampDoodleCornerPosition(
      doodleCornerDrag.left + event.clientX - doodleCornerDrag.clientX,
      doodleCornerDrag.top + event.clientY - doodleCornerDrag.clientY
    );
  };
  doodleCornerDragHandle.onpointerup = () => {
    doodleCornerDrag = null;
  };
  doodleCornerDragHandle.onpointercancel = () => {
    doodleCornerDrag = null;
  };
  window.addEventListener("resize", () => {
    if (doodleCornerOpen) resetDoodleCornerPosition();
  });
  socket.on("scene:doodleCorner:add", (path) => {
    if (!state) return;
    state.scene.doodleCornerPaths.push(path);
    drawDoodleCornerPath(path);
  });
  socket.on("scene:doodleCorner:redrawAll", (paths) => {
    if (!state) return;
    state.scene.doodleCornerPaths = Array.isArray(paths) ? paths : [];
    renderDoodleCorner();
  });
  socket.on("scene:doodleCorner:clear", () => {
    if (!state) return;
    state.scene.doodleCornerPaths = [];
    renderDoodleCorner();
  });
  function savedSceneList() {
    return Array.isArray(state?.savedScenes) ? state.savedScenes : [];
  }
  function renderSavedScenes() {
    if (!state) return;
    getRequiredElement("#current-scene-name").textContent = state.activeSceneName || "Unsaved scene";
    const dirtyIndicator = getRequiredElement("#scene-dirty-indicator");
    dirtyIndicator.classList.toggle("hidden", !state.sceneDirty);
    dirtyIndicator.textContent = state.activeSceneName ? "Unsaved changes" : "Not saved yet";
    const select = getRequiredSelect("saved-scene-select");
    const previous = select.value;
    select.innerHTML = '<option value="">Choose a saved scene\u2026</option>';
    savedSceneList().forEach((scene) => {
      const option = document.createElement("option");
      option.value = scene.name;
      option.textContent = `${scene.name} \xB7 ${scene.tokenCount} token${scene.tokenCount === 1 ? "" : "s"}`;
      select.appendChild(option);
    });
    if (savedSceneList().some((scene) => scene.name === previous)) select.value = previous;
    updateSelectedSceneSummary();
  }
  function updateSelectedSceneSummary() {
    const selected = savedSceneList().find((scene) => scene.name === getRequiredSelect("saved-scene-select").value);
    const summary = getRequiredElement("#scene-summary");
    if (!selected) {
      summary.textContent = "Maps, drawings, tokens and initiative are saved together.";
      return;
    }
    summary.textContent = `${selected.mapName} \xB7 ${selected.tokenCount} token${selected.tokenCount === 1 ? "" : "s"} \xB7 saved ${new Date(selected.savedAt).toLocaleString()}`;
  }
  getRequiredSelect("saved-scene-select").onchange = () => {
    const selected = getRequiredSelect("saved-scene-select").value;
    if (selected) getRequiredInput("scene-name-input").value = selected;
    updateSelectedSceneSummary();
  };
  getRequiredButton("save-scene-btn").onclick = () => {
    const name = getRequiredInput("scene-name-input").value.trim();
    if (!name) return showToast("Give the scene a name first.");
    const exists = savedSceneList().some((scene) => scene.name.toLowerCase() === name.toLowerCase());
    if (exists && !confirm(`Overwrite the saved scene \u201C${name}\u201D with the current setup?`)) return;
    socket.emit("scene:save", { name });
  };
  getRequiredButton("load-scene-btn").onclick = () => {
    const name = getRequiredSelect("saved-scene-select").value;
    if (!name) return showToast("Choose a saved scene first.");
    if (confirm(`Load \u201C${name}\u201D? Unsaved changes to the current scene will be replaced.`)) socket.emit("scene:load", { name });
  };
  getRequiredButton("delete-scene-btn").onclick = () => {
    const name = getRequiredSelect("saved-scene-select").value;
    if (!name) return showToast("Choose a saved scene first.");
    if (confirm(`Delete the saved scene \u201C${name}\u201D?`)) socket.emit("scene:delete", { name });
  };
  function libraryData() {
    const library = state?.library || { folders: [], files: [], broadcast: null };
    return {
      folders: Array.isArray(library.folders) ? library.folders : [],
      files: Array.isArray(library.files) ? library.files : [],
      broadcast: library.broadcast || null
    };
  }
  function libraryFolderName(folderId, folders) {
    return folders.find((folder) => folder.id === folderId)?.name || "Unfiled";
  }
  function orderedLibraryFolders(folders) {
    const ordered = [];
    const visit = (parentId, depth, visited) => {
      folders.filter((folder) => (folder.parentId || null) === parentId).sort((a, b) => a.name.localeCompare(b.name)).forEach((folder) => {
        if (visited.has(folder.id)) return;
        const nextVisited = new Set(visited).add(folder.id);
        ordered.push({ folder, depth });
        visit(folder.id, depth + 1, nextVisited);
      });
    };
    visit(null, 0, /* @__PURE__ */ new Set());
    return ordered;
  }
  function libraryFileIcon(file) {
    return file.kind === "image" ? "\u{1F5BC}\uFE0F" : file.kind === "pdf" ? "\u{1F4D5}" : file.kind === "html" ? "\u2728" : file.kind === "text" ? "\u{1F4DD}" : "\u{1F4CE}";
  }
  function libraryFileSize(size) {
    const bytes = Number(size) || 0;
    if (!bytes) return "Size unknown";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  }
  function renderLibrary() {
    if (myRole !== "dm") return;
    const library = libraryData();
    const currentFolder = libraryCurrentFolderId !== "all" && libraryCurrentFolderId !== "unfiled" ? library.folders.find((folder) => folder.id === libraryCurrentFolderId) : null;
    if (libraryCurrentFolderId !== "all" && libraryCurrentFolderId !== "unfiled" && !currentFolder) {
      libraryCurrentFolderId = "all";
    }
    const folderList = getRequiredElement("#library-folder-list");
    const folderCount = getRequiredElement("#library-folder-count");
    folderList.innerHTML = "";
    folderCount.textContent = `${library.folders.length} folder${library.folders.length === 1 ? "" : "s"}`;
    const appendFolderButton = (label, id, depth = 0, icon = "") => {
      const row = document.createElement("div");
      row.className = "library-folder-row";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "library-folder-btn" + (libraryCurrentFolderId === id ? " active" : "");
      button.style.paddingLeft = `${10 + depth * 16}px`;
      button.textContent = `${icon}${icon ? " " : ""}${label}`;
      button.onclick = () => {
        libraryCurrentFolderId = id;
        renderLibrary();
      };
      row.appendChild(button);
      if (id !== "all" && id !== "unfiled") {
        const folder = library.folders.find((entry) => entry.id === id);
        const actions = document.createElement("span");
        actions.className = "library-folder-actions";
        const rename = document.createElement("button");
        rename.type = "button";
        rename.className = "library-inline-action";
        rename.title = "Rename folder";
        rename.textContent = "\u270E";
        rename.onclick = (event) => {
          event.stopPropagation();
          const name = prompt("Folder name", folder?.name || "");
          if (name?.trim()) socket.emit("library:folder:rename", { id, name: name.trim() });
        };
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "library-inline-action danger";
        remove.title = "Delete folder";
        remove.textContent = "\xD7";
        remove.onclick = (event) => {
          event.stopPropagation();
          if (confirm(`Delete \u201C${folder?.name || "this folder"}\u201D? Its files will be moved to the parent folder.`)) {
            socket.emit("library:folder:delete", { id });
          }
        };
        actions.append(rename, remove);
        row.appendChild(actions);
      }
      folderList.appendChild(row);
    };
    appendFolderButton("All files", "all", 0, "\u{1F4DA}");
    appendFolderButton("Unfiled", "unfiled", 0, "\u{1F5C2}\uFE0F");
    orderedLibraryFolders(library.folders).forEach(({ folder, depth }) => appendFolderButton(folder.name, folder.id, depth + 1, "\u{1F4C1}"));
    const files = libraryCurrentFolderId === "all" ? library.files : library.files.filter((file) => libraryCurrentFolderId === "unfiled" ? !file.folderId : file.folderId === libraryCurrentFolderId);
    const currentFolderLabel = libraryCurrentFolderId === "all" ? "All files" : libraryCurrentFolderId === "unfiled" ? "Unfiled" : currentFolder?.name || "All files";
    getRequiredElement("#library-current-folder").textContent = currentFolderLabel;
    getRequiredElement("#library-file-summary").textContent = `${files.length} file${files.length === 1 ? "" : "s"} here`;
    const fileList = getRequiredElement("#library-file-list");
    fileList.innerHTML = "";
    if (!files.length) {
      fileList.innerHTML = '<div class="library-empty"><span>\u{1F342}</span><strong>No files here yet</strong><p>Upload a handout, clue, map or puzzle file to begin.</p></div>';
      return;
    }
    const folderOptions = orderedLibraryFolders(library.folders);
    files.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((file) => {
      const card = document.createElement("article");
      card.className = "library-file-card";
      card.innerHTML = `
        <div class="library-file-info">
          <span class="library-file-icon" aria-hidden="true">${libraryFileIcon(file)}</span>
          <div><strong class="library-file-name"></strong><span class="library-file-meta"></span></div>
        </div>
        <div class="library-file-actions">
          <label class="library-move-control">Folder
            <select class="library-file-folder" aria-label="Folder for file"></select>
          </label>
          <button class="btn-primary library-share-btn" type="button">Show to players</button>
          <button class="btn-ghost library-rename-btn" type="button">Rename</button>
          <button class="btn-danger-soft library-delete-btn" type="button">Delete</button>
        </div>`;
      card.querySelector(".library-file-name").textContent = file.name;
      card.querySelector(".library-file-meta").textContent = `${String(file.kind || "file").toUpperCase()} \xB7 ${libraryFileSize(file.size)} \xB7 ${libraryFolderName(file.folderId, library.folders)}`;
      const folderSelect = card.querySelector(".library-file-folder");
      folderSelect.innerHTML = '<option value="">Unfiled</option>';
      folderOptions.forEach(({ folder, depth }) => {
        const option = document.createElement("option");
        option.value = folder.id;
        option.textContent = `${"\u2014 ".repeat(depth)}${folder.name}`;
        folderSelect.appendChild(option);
      });
      folderSelect.value = file.folderId || "";
      folderSelect.onchange = () => socket.emit("library:file:move", { id: file.id, folderId: folderSelect.value });
      card.querySelector(".library-share-btn").onclick = () => {
        const duration = Number(getRequiredInput("library-broadcast-duration").value) || 0;
        socket.emit("library:broadcast", { fileId: file.id, duration });
      };
      card.querySelector(".library-rename-btn").onclick = () => {
        const name = prompt("File name", file.name);
        if (name?.trim()) socket.emit("library:file:rename", { id: file.id, name: name.trim() });
      };
      card.querySelector(".library-delete-btn").onclick = () => {
        if (confirm(`Delete \u201C${file.name}\u201D from the library?`)) socket.emit("library:file:delete", { id: file.id });
      };
      fileList.appendChild(card);
    });
  }
  function notificationTimestamp(createdAt) {
    const time = Number(createdAt);
    if (!time) return "";
    return new Intl.DateTimeFormat(void 0, { dateStyle: "short", timeStyle: "short" }).format(new Date(time));
  }
  function renderDmNotifications() {
    const panel = getRequiredElement("#dm-notifications-panel");
    const list = getRequiredElement("#dm-notifications-list");
    const count = getRequiredElement("#dm-notification-count");
    const toggle = getRequiredButton("dm-notifications-btn");
    const notifications = myRole === "dm" && Array.isArray(state?.notifications) ? state.notifications : [];
    const unreadCount = notifications.filter((notification) => !notification.read).length;
    count.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
    count.classList.toggle("hidden", unreadCount === 0);
    toggle.setAttribute("aria-expanded", String(dmNotificationsOpen));
    panel.classList.toggle("hidden", myRole !== "dm" || !dmNotificationsOpen);
    list.innerHTML = "";
    if (!notifications.length) {
      const empty = document.createElement("div");
      empty.className = "dm-notifications-empty";
      empty.innerHTML = '<span aria-hidden="true">\u{1F33F}</span><strong>Nothing waiting</strong><p>Player questions and private safety requests will appear here.</p>';
      list.appendChild(empty);
    } else {
      notifications.forEach((notification) => {
        const item = document.createElement("article");
        item.className = `dm-notification-item ${notification.type} ${notification.read ? "read" : "unread"}`;
        const heading = document.createElement("div");
        heading.className = "dm-notification-heading";
        const title = document.createElement("strong");
        title.textContent = notification.type === "safety" ? "15-minute break requested" : `Question from ${notification.anonymous ? "Anonymous player" : notification.senderName || "Player"}`;
        const time = document.createElement("time");
        time.dateTime = new Date(Number(notification.createdAt) || Date.now()).toISOString();
        time.textContent = notificationTimestamp(notification.createdAt);
        heading.append(title, time);
        const body = document.createElement("p");
        body.textContent = notification.type === "safety" ? "An anonymous player needs a pause. Please stop play for 15 minutes and check in privately." : notification.question;
        const actions = document.createElement("div");
        actions.className = "dm-notification-actions";
        if (!notification.read) {
          const markRead = document.createElement("button");
          markRead.type = "button";
          markRead.className = "btn-ghost";
          markRead.textContent = "Mark read";
          markRead.onclick = () => socket.emit("notifications:markRead", { id: notification.id });
          actions.appendChild(markRead);
        }
        const dismiss = document.createElement("button");
        dismiss.type = "button";
        dismiss.className = "btn-danger-soft";
        dismiss.textContent = "Dismiss";
        dismiss.onclick = () => socket.emit("notifications:clear", { id: notification.id });
        actions.appendChild(dismiss);
        item.append(heading, body, actions);
        list.appendChild(item);
      });
    }
    getRequiredButton("dm-notifications-mark-all").disabled = unreadCount === 0;
    getRequiredButton("dm-notifications-clear-all").disabled = notifications.length === 0;
  }
  function closePlayerQuestion() {
    const overlay = getRequiredElement("#player-question-overlay");
    overlay.classList.add("hidden");
    overlay.setAttribute("aria-hidden", "true");
  }
  getRequiredButton("player-safety-btn").onclick = () => {
    if (myRole !== "player") return;
    socket.emit("safety:request");
  };
  getRequiredButton("player-question-btn").onclick = () => {
    if (myRole !== "player") return;
    const overlay = getRequiredElement("#player-question-overlay");
    overlay.classList.remove("hidden");
    overlay.setAttribute("aria-hidden", "false");
    getRequiredElement("#player-question-input").focus();
  };
  getRequiredButton("player-question-close").onclick = closePlayerQuestion;
  getRequiredButton("player-question-cancel").onclick = closePlayerQuestion;
  getRequiredElement("#player-question-overlay").onclick = (event) => {
    if (event.target instanceof HTMLElement && event.target.id === "player-question-overlay") closePlayerQuestion();
  };
  getRequiredElement("#player-question-form").onsubmit = (event) => {
    event.preventDefault();
    if (questionSubmitting) return;
    const input = getRequiredElement("#player-question-input");
    const question = input.value.trim();
    if (!question) return showToast("Write a question before sending it.");
    questionSubmitting = true;
    const button = getRequiredButton("player-question-submit");
    button.disabled = true;
    button.textContent = "Sending\u2026";
    socket.emit("question:submit", {
      question,
      anonymous: getRequiredInput("player-question-anonymous").checked
    });
    window.setTimeout(() => {
      if (!questionSubmitting) return;
      questionSubmitting = false;
      button.disabled = false;
      button.textContent = "Send question";
    }, 5e3);
  };
  getRequiredButton("dm-notifications-btn").onclick = (event) => {
    event.stopPropagation();
    if (myRole !== "dm") return;
    dmNotificationsOpen = !dmNotificationsOpen;
    renderDmNotifications();
  };
  getRequiredButton("dm-notifications-close").onclick = () => {
    dmNotificationsOpen = false;
    renderDmNotifications();
  };
  getRequiredButton("dm-notifications-mark-all").onclick = () => socket.emit("notifications:markAllRead");
  getRequiredButton("dm-notifications-clear-all").onclick = () => {
    if (state?.notifications?.length && confirm("Clear all DM notifications?")) socket.emit("notifications:clearAll");
  };
  document.addEventListener("click", (event) => {
    const panel = getRequiredElement("#dm-notifications-panel");
    const toggle = getRequiredButton("dm-notifications-btn");
    if (dmNotificationsOpen && event.target instanceof Node && !panel.contains(event.target) && !toggle.contains(event.target)) {
      dmNotificationsOpen = false;
      renderDmNotifications();
    }
  });
  function activeShopFrame() {
    return document.querySelector('#shared-handout-content iframe[data-shop-handout="true"]');
  }
  function activePuzzleFrame() {
    return document.querySelector('#shared-handout-content iframe[data-puzzle-handout="true"]');
  }
  function postShopMessage(message, frame = activeShopFrame()) {
    if (frame?.contentWindow) frame.contentWindow.postMessage(message, location.origin);
  }
  function postShopContext(frame = activeShopFrame()) {
    postShopMessage({
      type: "humblewood:shop-context",
      role: myRole,
      stock: state?.shopStock || {}
    }, frame);
  }
  function rejectShopRequest(request, message) {
    postShopMessage({
      type: "humblewood:shop-purchase-result",
      requestId: String(request.requestId || ""),
      itemId: String(request.itemId || ""),
      ok: false,
      message
    });
    if (message) showToast(message);
  }
  function choosePurchaseCharacter() {
    const characters = Object.values(state?.characters || {}).filter((character) => character.canManage);
    if (characters.length === 1) return characters[0];
    if (!characters.length) return null;
    const choices = characters.map((character, index) => `${index + 1}. ${character.name}`).join("\n");
    const preferredIndex = characters.findIndex((character) => character.name === shopPurchaseCharacterName);
    const answer = prompt(
      `Which character is buying this item?

${choices}`,
      preferredIndex >= 0 ? String(preferredIndex + 1) : "1"
    );
    if (answer === null) return null;
    const number = Number(answer.trim());
    if (Number.isInteger(number) && characters[number - 1]) return characters[number - 1];
    return characters.find((character) => character.name.toLowerCase() === answer.trim().toLowerCase()) || null;
  }
  socket.on("puzzle:update", (payload) => {
    const frame = activePuzzleFrame();
    if (!frame?.contentWindow) return;
    const broadcast = state?.library?.broadcast;
    if (!broadcast || payload?.fileId !== broadcast.fileId) return;
    frame.contentWindow.postMessage({
      type: "humblewood:puzzle-sync",
      fileId: payload.fileId,
      state: payload.state || null,
      updatedAt: payload.updatedAt || 0
    }, location.origin);
  });
  window.addEventListener("message", (event) => {
    const frame = activePuzzleFrame() || activeShopFrame();
    if (!frame || event.source !== frame.contentWindow || !event.data || typeof event.data !== "object") return;
    const request = event.data;
    if (request.type === "humblewood:puzzle-ready") {
      socket.emit("puzzle:request");
      return;
    }
    if (request.type === "humblewood:puzzle-state") {
      const stateValue = request.state && typeof request.state === "object" ? request.state : null;
      if (!stateValue) return;
      socket.emit("puzzle:update", {
        fileId: state?.library?.broadcast?.fileId,
        state: stateValue
      });
      return;
    }
    if (request.type === "humblewood:puzzle-complete") {
      const puzzleName = String(request.name || "Puzzle").trim().slice(0, 80) || "Puzzle";
      showToast(`${puzzleName} completed.`);
      return;
    }
    if (request.type === "humblewood:shop-ready") {
      postShopContext(frame);
      return;
    }
    if (request.type !== "humblewood:shop-purchase-request") return;
    if (myRole !== "player") return rejectShopRequest(request, "Only players can purchase items.");
    const catalogItem = state?.shopCatalog?.[String(request.itemId || "")];
    if (!catalogItem) return rejectShopRequest(request, "That item is not available for purchase.");
    const character = choosePurchaseCharacter();
    if (!character) return rejectShopRequest(request, "No character was selected for this purchase.");
    shopPurchaseCharacterName = character.name;
    const confirmed = confirm(
      `Are you sure ${character.name} wants to purchase ${catalogItem.name} for ${catalogItem.priceLabel}?`
    );
    if (!confirmed) return rejectShopRequest(request, "Purchase cancelled.");
    socket.emit("shop:purchase", {
      requestId: String(request.requestId || "").slice(0, 100),
      itemId: String(request.itemId || "").slice(0, 180),
      characterName: character.name
    });
  });
  function formatSharedHandoutTimer(expiresAt) {
    const seconds = Math.max(0, Math.ceil((Number(expiresAt) - Date.now()) / 1e3));
    if (seconds < 60) return `${seconds}s remaining`;
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${minutes}m${remainder ? ` ${remainder}s` : ""} remaining`;
  }
  const sharedHandoutDialog = createDialogController(getRequiredElement("#shared-handout-overlay"), {
    onDismiss: (reason) => {
      const broadcast = state?.library?.broadcast;
      const stillActive = broadcast && (!broadcast.expiresAt || Number(broadcast.expiresAt) > Date.now());
      if (stillActive && reason !== "expired" && reason !== "broadcast-ended" && sharedHandoutRenderKey) {
        dismissedSharedHandoutKey = sharedHandoutRenderKey;
        setSharedHandoutReopenVisible(true, broadcast);
      } else if (!stillActive) {
        dismissedSharedHandoutKey = "";
        setSharedHandoutReopenVisible(false);
      }
    }
  });
  function setSharedHandoutReopenVisible(visible, broadcast = null) {
    const button = getRequiredButton("shared-handout-reopen-btn");
    button.classList.toggle("hidden", !visible);
    button.setAttribute("aria-hidden", String(!visible));
    if (visible) {
      const name = String(broadcast?.name || "shared handout").trim() || "shared handout";
      getRequiredElement("#shared-handout-reopen-label").textContent = `Open ${name}`;
      button.setAttribute("aria-label", `Open ${name}`);
    }
  }
  function renderSharedHandoutContent(broadcast) {
    const content = getRequiredElement("#shared-handout-content");
    content.innerHTML = "";
    const safeBroadcastUrl = safeAssetUrl(broadcast.url, ["uploads", "handouts"]);
    if (!safeBroadcastUrl) {
      content.textContent = "This handout is unavailable.";
      return;
    }
    if (broadcast.kind === "image") {
      const image = document.createElement("img");
      image.src = safeBroadcastUrl;
      image.alt = broadcast.name;
      content.appendChild(image);
      return;
    }
    if (broadcast.kind === "pdf") {
      const frame = document.createElement("iframe");
      frame.src = safeBroadcastUrl;
      frame.title = broadcast.name;
      content.appendChild(frame);
      return;
    }
    if (broadcast.kind === "html") {
      const frame = document.createElement("iframe");
      frame.src = safeBroadcastUrl;
      frame.title = broadcast.name;
      frame.dataset.shopHandout = "true";
      frame.dataset.puzzleHandout = "true";
      frame.setAttribute("sandbox", "allow-scripts");
      frame.setAttribute("allow", "fullscreen");
      frame.setAttribute("allowfullscreen", "");
      frame.addEventListener("load", () => {
        postShopContext(frame);
        frame.contentWindow?.postMessage({
          type: "humblewood:puzzle-ready",
          fileId: broadcast.fileId
        }, location.origin);
        socket.emit("puzzle:request");
      });
      content.appendChild(frame);
      return;
    }
    if (broadcast.kind === "text") {
      const pre = document.createElement("pre");
      pre.textContent = "Loading handout\u2026";
      content.appendChild(pre);
      const requestId = ++sharedHandoutContentRequest;
      fetch(broadcast.url).then((response) => {
        if (!response.ok) throw new Error("Could not load the handout.");
        return response.text();
      }).then((text) => {
        if (requestId === sharedHandoutContentRequest) pre.textContent = text;
      }).catch(() => {
        if (requestId === sharedHandoutContentRequest) pre.textContent = "This handout could not be loaded.";
      });
      return;
    }
    const message = document.createElement("p");
    message.textContent = "This file type cannot be previewed in the handout overlay.";
    const link = document.createElement("a");
    link.href = broadcast.url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Open or download the file";
    message.append(" ", link);
    content.appendChild(message);
  }
  function updateSharedHandoutTimer() {
    const broadcast = state?.library?.broadcast;
    if (!broadcast) {
      setSharedHandoutReopenVisible(false);
      return;
    }
    if (broadcast.expiresAt && Number(broadcast.expiresAt) <= Date.now()) {
      dismissedSharedHandoutKey = "";
      setSharedHandoutReopenVisible(false);
      sharedHandoutDialog.close("expired");
      clearInterval(sharedHandoutTimer);
      sharedHandoutTimer = null;
      return;
    }
    getRequiredElement("#shared-handout-timer").textContent = broadcast.expiresAt ? formatSharedHandoutTimer(broadcast.expiresAt) : "Shown until stopped";
  }
  function renderSharedHandout() {
    const broadcast = state?.library?.broadcast;
    clearInterval(sharedHandoutTimer);
    sharedHandoutTimer = null;
    if (!broadcast || broadcast.expiresAt && Number(broadcast.expiresAt) <= Date.now()) {
      dismissedSharedHandoutKey = "";
      setSharedHandoutReopenVisible(false);
      sharedHandoutDialog.close(broadcast ? "expired" : "broadcast-ended");
      sharedHandoutRenderKey = "";
      return;
    }
    const renderKey = `${broadcast.fileId}:${broadcast.url}:${broadcast.kind}:${broadcast.startedAt || ""}`;
    if (dismissedSharedHandoutKey === renderKey) {
      setSharedHandoutReopenVisible(true, broadcast);
      updateSharedHandoutTimer();
      if (broadcast.expiresAt) sharedHandoutTimer = setInterval(updateSharedHandoutTimer, 250);
      return;
    }
    if (dismissedSharedHandoutKey) dismissedSharedHandoutKey = "";
    setSharedHandoutReopenVisible(false);
    getRequiredElement("#shared-handout-title").textContent = broadcast.name || "Shared handout";
    if (sharedHandoutRenderKey !== renderKey) {
      sharedHandoutRenderKey = renderKey;
      renderSharedHandoutContent(broadcast);
    }
    updateSharedHandoutTimer();
    sharedHandoutDialog.open();
    if (broadcast.expiresAt) sharedHandoutTimer = setInterval(updateSharedHandoutTimer, 250);
  }
  getRequiredButton("shared-handout-reopen-btn").onclick = () => {
    dismissedSharedHandoutKey = "";
    setSharedHandoutReopenVisible(false);
    renderSharedHandout();
  };
  getRequiredButton("library-new-folder-btn").onclick = () => {
    const name = prompt("Folder name");
    if (name?.trim()) {
      const parentId = libraryCurrentFolderId !== "all" && libraryCurrentFolderId !== "unfiled" ? libraryCurrentFolderId : null;
      socket.emit("library:folder:create", { name: name.trim(), parentId });
    }
  };
  getRequiredButton("library-add-session0-btn").onclick = () => {
    const library = libraryData();
    if (library.files.some((file) => file.url === "/handouts/session-0.html")) {
      return showToast("The Session 0 handout is already in your library.");
    }
    const folderId = libraryCurrentFolderId !== "all" && libraryCurrentFolderId !== "unfiled" ? libraryCurrentFolderId : null;
    socket.emit("library:file:add", {
      name: "Session 0 \xB7 Welcome & table safety",
      url: "/handouts/session-0.html",
      mimeType: "text/html",
      size: 0,
      folderId
    });
  };
  getRequiredButton("library-upload-btn").onclick = () => getRequiredInput("library-file-input").click();
  getRequiredInput("library-file-input").onchange = async (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const folderId = libraryCurrentFolderId !== "all" && libraryCurrentFolderId !== "unfiled" ? libraryCurrentFolderId : null;
    const button = getRequiredButton("library-upload-btn");
    button.disabled = true;
    try {
      const uploaded = await uploadLibraryFile(file);
      socket.emit("library:file:add", {
        name: uploaded.name || file.name,
        url: uploaded.url,
        mimeType: uploaded.mimeType || file.type,
        size: uploaded.size || file.size,
        folderId
      });
    } catch (error) {
      showToast(error.message || "The file could not be uploaded.");
    } finally {
      button.disabled = false;
    }
  };
  getRequiredButton("shared-handout-stop-btn").onclick = () => socket.emit("library:broadcast:clear");
  getRequiredSelect("token-kind").onchange = updateTokenCreateForm;
  getRequiredButton("cancel-npc-edit-btn").onclick = resetNpcEditor;
  function updateTokenCreateForm() {
    const selectedKind = getRequiredSelect("token-kind").value;
    const kind = selectedKind === "pc" || selectedKind === "npc" || selectedKind === "item" ? selectedKind : "item";
    getRequiredElement("#npc-create-fields").classList.toggle("hidden", kind !== "npc");
    getRequiredElement("#token-pronouns").classList.toggle("hidden", kind === "item");
    if (!editingNpcId) getRequiredButton("add-token-btn").textContent = kind === "npc" ? "Create NPC & place" : "Add to map";
  }
  function parseNpcAttacks(text) {
    return String(text || "").split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
      const [name = "", bonus = "", damage = ""] = line.split("|").map((part) => part.trim());
      return { name, bonus, damage };
    }).filter((attack) => attack.name);
  }
  function npcAttacksText(attacks = []) {
    return (attacks || []).map((attack) => [attack.name, attack.bonus, attack.damage].join(" | ")).join("\n");
  }
  getRequiredButton("add-token-btn").onclick = async () => {
    const name = getRequiredInput("token-name").value.trim();
    if (!name) return showToast("Give the token a name first.");
    const selectedKind = getRequiredSelect("token-kind").value;
    const kind = selectedKind === "pc" || selectedKind === "npc" || selectedKind === "item" ? selectedKind : "item";
    const file = getRequiredInput("token-image").files?.[0];
    let imageUrl;
    if (file) imageUrl = await uploadFile(file);
    if (editingNpcId) {
      socket.emit("npc:update", {
        id: editingNpcId,
        name,
        ...imageUrl !== void 0 ? { imageUrl } : {},
        hp: Number(getRequiredInput("npc-hp").value) || 1,
        maxHp: Number(getRequiredInput("npc-hp").value) || 1,
        ac: Number(getRequiredInput("npc-ac").value) || 0,
        initiativeModifier: Number(getRequiredInput("npc-initiative").value) || 0,
        pronouns: getRequiredInput("token-pronouns").value.trim(),
        attacks: parseNpcAttacks(getRequiredInput("npc-attacks").value),
        notes: getRequiredInput("npc-notes").value.trim()
      });
      return;
    }
    socket.emit("token:add", {
      label: name,
      kind,
      imageUrl: imageUrl || null,
      hp: kind === "npc" ? Number(getRequiredInput("npc-hp").value) || 1 : void 0,
      maxHp: kind === "npc" ? Number(getRequiredInput("npc-hp").value) || 1 : void 0,
      ac: Number(getRequiredInput("npc-ac").value) || 0,
      initiativeModifier: Number(getRequiredInput("npc-initiative").value) || 0,
      pronouns: kind === "item" ? "" : getRequiredInput("token-pronouns").value.trim(),
      attacks: parseNpcAttacks(getRequiredInput("npc-attacks").value),
      notes: getRequiredInput("npc-notes").value.trim()
    });
    resetNpcEditor();
  };
  function editNpc(npcId) {
    const npc = state.npcs?.[npcId];
    if (!npc) return;
    editingNpcId = npcId;
    getRequiredSelect("token-kind").value = "npc";
    getRequiredSelect("token-kind").disabled = true;
    getRequiredInput("token-name").value = npc.name;
    getRequiredInput("npc-hp").value = String(Number(npc.maxHp) || 1);
    getRequiredInput("npc-ac").value = String(Number(npc.ac) || 0);
    getRequiredInput("npc-initiative").value = String(Number(npc.initiativeModifier) || 0);
    getRequiredInput("token-pronouns").value = npc.pronouns || npc.sheet?.pronouns || npc.sheet?.fields?.pronouns || "";
    getRequiredInput("npc-attacks").value = npcAttacksText(npc.attacks);
    getRequiredInput("npc-notes").value = npc.notes || "";
    getRequiredButton("add-token-btn").textContent = "Save NPC changes";
    getRequiredButton("cancel-npc-edit-btn").classList.remove("hidden");
    updateTokenCreateForm();
    getRequiredInput("token-name").focus();
  }
  function resetNpcEditor() {
    editingNpcId = null;
    getRequiredSelect("token-kind").disabled = false;
    getRequiredInput("token-name").value = "";
    getRequiredInput("token-image").value = "";
    getRequiredInput("npc-hp").value = "10";
    getRequiredInput("npc-ac").value = "10";
    getRequiredInput("npc-initiative").value = "0";
    getRequiredInput("token-pronouns").value = "";
    getRequiredInput("npc-attacks").value = "";
    getRequiredInput("npc-notes").value = "";
    getRequiredButton("cancel-npc-edit-btn").classList.add("hidden");
    updateTokenCreateForm();
  }
  function renderTokenTray() {
    const list = getRequiredElement("#token-list");
    list.innerHTML = "";
    state.tokens.forEach((t) => {
      if (myRole === "player" && t.visibleToPlayers === false) return;
      const entry = document.createElement("article");
      entry.className = "token-list-entry";
      const chip = document.createElement("div");
      chip.className = "token-chip kind-" + t.kind;
      if (!t.canControl) chip.classList.add("locked-token");
      const displayLabel = visibleTokenLabel(t) || `${t.kind} token`;
      const hoverLabel = tokenHoverText(t);
      const controlHint = t.canControl ? "click to nudge on the map" : t.kind === "pc" ? "controlled by another player" : "";
      chip.title = [hoverLabel, controlHint].filter(Boolean).join(" \xB7 ");
      chip.setAttribute("aria-label", hoverLabel);
      if (t.visibleToPlayers === false) chip.classList.add("hidden-token");
      const imageUrl = safeImageUrl(t.imageUrl);
      chip.innerHTML = (imageUrl ? `<img src="${escapeAttr(imageUrl)}" alt="${escapeAttr(displayLabel)}">` : emojiFor(t.kind)) + (t.canControl ? '<span class="del" title="Remove from map">\xD7</span>' : "");
      const remove = getOptionalElement(".del", chip);
      if (remove) remove.onclick = (e) => {
        e.stopPropagation();
        socket.emit("token:remove", { id: t.id });
      };
      chip.onclick = () => {
        if (!t.canControl) return showToast("You can only move your own character token.");
        socket.emit("token:move", { id: t.id, x: t.x + 10, y: t.y + 10 });
      };
      const details = document.createElement("div");
      details.className = "token-list-details dm-only";
      const scalePercent = Math.round((Number(t.sizeScale) || 1) * 100);
      details.innerHTML = `
      <div class="token-list-heading"><strong>${escapeHtml(t.label)}</strong><span>${escapeHtml([t.kind, tokenPronouns(t)].filter(Boolean).join(" \xB7 "))}</span></div>
      <label class="token-size-control">Size <input type="range" min="35" max="300" step="5" value="${scalePercent}"><output>${scalePercent}%</output></label>
      <div class="token-list-actions">
        <button class="btn-ghost token-reset-size" type="button">Reset size</button>
        <button class="btn-ghost token-visibility" type="button">${t.visibleToPlayers === false ? "Show" : "Hide"}</button>
        <button class="btn-ghost token-duplicate" type="button">Duplicate</button>
        <button class="btn-danger-soft token-remove" type="button">Remove</button>
      </div>
    `;
      const sizeInput = getRequiredElement('input[type="range"]', details);
      const sizeOutput = getRequiredElement("output", details);
      sizeInput.oninput = () => {
        sizeOutput.textContent = `${sizeInput.value}%`;
      };
      sizeInput.onchange = () => socket.emit("token:update", { id: t.id, sizeScale: Number(sizeInput.value) / 100 });
      getRequiredElement(".token-reset-size", details).onclick = () => socket.emit("token:update", { id: t.id, sizeScale: 1 });
      getRequiredElement(".token-visibility", details).onclick = () => socket.emit("token:update", { id: t.id, visibleToPlayers: t.visibleToPlayers === false });
      getRequiredElement(".token-duplicate", details).onclick = () => socket.emit("token:duplicate", { id: t.id });
      getRequiredElement(".token-remove", details).onclick = () => socket.emit("token:remove", { id: t.id });
      entry.append(chip, details);
      list.appendChild(entry);
    });
    renderDmSidebarSummary();
  }
  getRequiredButton("toggle-dm-sidebar-btn").onclick = () => {
    const sidebar = getRequiredElement("#map-sidebar");
    const expanded = sidebar.classList.toggle("dm-detailed");
    const button = getRequiredButton("toggle-dm-sidebar-btn");
    button.textContent = expanded ? "Compact" : "Details";
    button.setAttribute("aria-expanded", String(expanded));
  };
  document.querySelectorAll(".sidebar-accordion").forEach((details) => {
    const key = `humblewood:accordion:${details.id}`;
    const saved = localStorage.getItem(key);
    if (saved !== null) details.open = saved === "1";
    details.addEventListener("toggle", () => {
      localStorage.setItem(key, details.open ? "1" : "0");
    });
  });
  function renderDmSidebarSummary() {
    const summary = getRequiredElement("#dm-sidebar-summary");
    if (!state) return;
    const tokens = state.tokens || [];
    const counts = { pc: 0, npc: 0, item: 0 };
    tokens.forEach((token) => {
      if (counts[token.kind] !== void 0) counts[token.kind] += 1;
    });
    if (!tokens.length) {
      summary.textContent = "No tokens on the map.";
      return;
    }
    const parts = [
      counts.pc ? `${counts.pc} player${counts.pc === 1 ? "" : "s"}` : "",
      counts.npc ? `${counts.npc} NPC${counts.npc === 1 ? "" : "s"}` : "",
      counts.item ? `${counts.item} item${counts.item === 1 ? "" : "s"}` : ""
    ].filter(Boolean);
    summary.textContent = parts.join(" \xB7 ");
  }
  function npcDirectoryDetails(npc) {
    const fields = npc?.sheet?.fields || {};
    const sheet = npc?.sheet || {};
    const race = String(
      npc?.race || npc?.species || sheet.race || sheet.species || fields.race || fields.species || ""
    ).trim();
    const subrace = String(npc?.subrace || sheet.subrace || fields.subrace || "").trim();
    const className = String(
      npc?.charClass || npc?.className || sheet.charClass || fields.class || fields.charClass || npc?.spellcasting?.className || ""
    ).trim();
    const background = String(fields.background || sheet.background || "").trim();
    const raceLabel = race || "Unspecified";
    const classLabel = className || "Unspecified";
    const searchText = [npc?.name, npc?.pronouns, race, subrace, className, background, sheet.challenge, npc?.notes].filter(Boolean).join(" ").toLowerCase();
    return {
      race: raceLabel,
      raceKey: raceLabel.toLowerCase(),
      subrace,
      className: classLabel,
      classKey: classLabel.toLowerCase(),
      background,
      searchText
    };
  }
  function npcDirectoryMatches(npc) {
    const details = npcDirectoryDetails(npc);
    const query = npcSearchQuery.trim().toLowerCase();
    if (query && !details.searchText.includes(query)) return false;
    if (npcRaceFilter !== "all" && details.raceKey !== npcRaceFilter) return false;
    if (npcClassFilter !== "all" && details.classKey !== npcClassFilter) return false;
    return true;
  }
  function filteredNpcDirectory(npcs = Object.values(state?.npcs || {})) {
    return npcs.filter(npcDirectoryMatches);
  }
  function npcFilterValues(npcs, property, keyProperty) {
    const values = /* @__PURE__ */ new Map();
    npcs.forEach((npc) => {
      const details = npcDirectoryDetails(npc);
      const key = details[keyProperty];
      if (!values.has(key)) values.set(key, details[property]);
    });
    return [...values.entries()].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label));
  }
  function refreshNpcViewsAfterFilter(event) {
    const focusedId = event?.target?.id || "";
    const selectionStart = typeof event?.target?.selectionStart === "number" ? event.target.selectionStart : null;
    renderNpcRoster();
    renderCharacters();
    if (!focusedId) return;
    const focused = getOptionalElement(`#${CSS.escape(focusedId)}`);
    if (!focused) return;
    focused.focus();
    if (selectionStart !== null && typeof focused.setSelectionRange === "function") {
      const position = Math.min(selectionStart, focused.value.length);
      focused.setSelectionRange(position, position);
    }
  }
  function renderNpcFilterControls() {
    if (!state) return;
    const allNpcs = Object.values(state.npcs || {});
    const races = npcFilterValues(allNpcs, "race", "raceKey");
    const classes = npcFilterValues(allNpcs, "className", "classKey");
    if (npcRaceFilter !== "all" && !races.some((value) => value.key === npcRaceFilter)) npcRaceFilter = "all";
    if (npcClassFilter !== "all" && !classes.some((value) => value.key === npcClassFilter)) npcClassFilter = "all";
    [
      { prefix: "npc-roster", summaryId: null },
      { prefix: "npc-directory", summaryId: "npc-directory-filter-summary" }
    ].forEach(({ prefix, summaryId }) => {
      const tools = getOptionalElement(`#${prefix}-filter-tools`);
      if (!tools) return;
      const search = getOptionalElement(`#${prefix}-search`);
      const raceFilters = getOptionalElement(`#${prefix}-race-filters`);
      const classFilter = getOptionalElement(`#${prefix}-class-filter`);
      const clear = getOptionalElement(`#${prefix}-clear-filters`);
      if (!search || !raceFilters || !classFilter || !clear) return;
      search.value = npcSearchQuery;
      search.oninput = () => {
        npcSearchQuery = search.value;
        refreshNpcViewsAfterFilter({ target: search });
      };
      raceFilters.innerHTML = "";
      const raceOptions = [{ key: "all", label: "All races" }, ...races];
      raceOptions.forEach((optionValue) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "npc-filter-chip" + (npcRaceFilter === optionValue.key ? " active" : "");
        button.dataset.value = optionValue.key;
        button.textContent = optionValue.label;
        button.setAttribute("aria-pressed", String(npcRaceFilter === optionValue.key));
        button.onclick = () => {
          npcRaceFilter = optionValue.key;
          refreshNpcViewsAfterFilter({ target: button });
        };
        raceFilters.appendChild(button);
      });
      classFilter.innerHTML = "";
      const allClassesOption = document.createElement("option");
      allClassesOption.value = "all";
      allClassesOption.textContent = "All classes";
      classFilter.appendChild(allClassesOption);
      classes.forEach((optionValue) => {
        const option = document.createElement("option");
        option.value = optionValue.key;
        option.textContent = optionValue.label;
        classFilter.appendChild(option);
      });
      classFilter.value = npcClassFilter;
      classFilter.onchange = () => {
        npcClassFilter = classFilter.value;
        refreshNpcViewsAfterFilter({ target: classFilter });
      };
      const hasFilters = !!npcSearchQuery.trim() || npcRaceFilter !== "all" || npcClassFilter !== "all";
      clear.disabled = !hasFilters;
      clear.onclick = () => {
        npcSearchQuery = "";
        npcRaceFilter = "all";
        npcClassFilter = "all";
        refreshNpcViewsAfterFilter({ target: clear });
      };
      if (summaryId) {
        const summary = getOptionalElement(`#${summaryId}`);
        const visibleCount = filteredNpcDirectory(allNpcs).length;
        if (summary) summary.textContent = hasFilters ? `Showing ${visibleCount} of ${allNpcs.length} NPCs` : `${allNpcs.length} NPC${allNpcs.length === 1 ? "" : "s"}`;
      }
    });
  }
  function renderNpcRoster() {
    const roster = getRequiredElement("#npc-roster");
    if (!state) return;
    renderNpcFilterControls();
    roster.innerHTML = "";
    const allNpcs = Object.values(state.npcs || {});
    const npcs = filteredNpcDirectory(allNpcs).sort((a, b) => a.name.localeCompare(b.name));
    if (!npcs.length) {
      roster.innerHTML = `<p class="player-sidebar-empty">${allNpcs.length ? "No NPCs match these filters." : "No NPCs created yet."}</p>`;
      return;
    }
    npcs.forEach((npc) => {
      const token = state.tokens.find((entry) => entry.npcId === npc.id);
      const details = npcDirectoryDetails(npc);
      const card = document.createElement("article");
      card.className = "npc-roster-card";
      card.innerHTML = `
      <div class="npc-roster-top">
        <span class="npc-roster-name">${escapeHtml(npc.name)}${npc.pronouns ? ` \xB7 ${escapeHtml(npc.pronouns)}` : ""}</span>
        <span class="npc-map-status ${token ? "on-map" : ""}">${token ? "On map" : "Off map"}</span>
      </div>
      <div class="npc-roster-meta">${escapeHtml([details.race, details.className].filter((value) => value !== "Unspecified").join(" \xB7 ") || "No race or class listed")}</div>
      <div class="npc-roster-stats">HP ${Number(token?.hp ?? npc.hp) || 0}/${Number(npc.maxHp) || 0} \xB7 AC ${Number(npc.ac) || 0} \xB7 Init ${signed(npc.initiativeModifier)}</div>
      <div class="npc-roster-actions">
        <button class="btn-ghost npc-map-btn" type="button">${token ? "Remove" : "Place"}</button>
        <button class="btn-ghost npc-combat-btn" type="button" ${token ? "" : "disabled"}>\u2694 Combat</button>
        <button class="btn-ghost npc-edit-btn" type="button">Edit</button>
        <button class="btn-danger-soft npc-delete-btn" type="button">Delete</button>
      </div>
    `;
      card.querySelector(".npc-map-btn").onclick = () => {
        if (token) socket.emit("token:remove", { id: token.id });
        else socket.emit("npc:place", { id: npc.id });
      };
      card.querySelector(".npc-combat-btn").onclick = () => token && openNpcCombatManager(token.id);
      card.querySelector(".npc-edit-btn").onclick = () => editNpc(npc.id);
      card.querySelector(".npc-delete-btn").onclick = () => {
        if (confirm(`Permanently delete ${npc.name}? It will also be removed from every saved scene.`)) socket.emit("npc:delete", { id: npc.id });
      };
      roster.appendChild(card);
    });
  }
  function renderOnlineUsers() {
    const list = getRequiredElement("#dm-online-list");
    const count = getRequiredElement("#dm-online-count");
    if (myRole !== "dm") return;
    const users = Array.isArray(onlineUsers) ? onlineUsers : [];
    count.textContent = String(users.length);
    list.innerHTML = "";
    if (!users.length) {
      list.innerHTML = '<p class="player-sidebar-empty">No one is currently connected.</p>';
      return;
    }
    users.forEach((user) => {
      const row = document.createElement("div");
      row.className = "online-user-row";
      const roleLabel = user.role === "dm" ? "Dungeon Master" : "Player";
      const connectionNote = Number(user.connections) > 1 ? ` \xB7 ${user.connections} tabs` : "";
      row.innerHTML = `
      <span class="online-user-dot" aria-hidden="true"></span>
      <span class="online-user-copy"><strong>${escapeHtml(user.name)}</strong><small>${roleLabel}${connectionNote}</small></span>
    `;
      list.appendChild(row);
    });
  }
  function renderPlayerSidebar() {
    const container = getRequiredElement("#player-character-summary");
    if (!state) return;
    container.innerHTML = "";
    const characters = Object.values(state.characters || {}).filter((character) => character.canManage);
    if (!characters.length) {
      container.innerHTML = '<p class="player-sidebar-empty">No character is linked to your account yet. Ask the DM to set your player name or claim your character from the Characters tab.</p>';
      return;
    }
    characters.forEach((character) => {
      const species = character.species || character.race || "";
      const charClass = character.charClass || character.className || "";
      const skilled = Object.keys(SKILL_ABILITIES).filter((skill) => character.skills?.[skill]?.proficient || character.fields?.[`skill-${skill}-prof`]).slice(0, 4).map((skill) => `${SKILL_LABELS[skill]} ${signed(characterSkillModifier(character, skill))}`);
      const hp = Number(character.hp) || 0;
      const maxHp = Math.max(1, Number(character.maxHp) || 0);
      const tempHp = Number(character.tempHp) || 0;
      const hpPercent = Math.max(0, Math.min(100, Math.round(hp / maxHp * 100)));
      const savedPassivePerception = Number(character.fields?.["passive-perception"]);
      const passivePerception = Number.isFinite(savedPassivePerception) && character.fields?.["passive-perception"] !== "" && character.fields?.["passive-perception"] != null ? savedPassivePerception : 10 + characterSkillModifier(character, "perception");
      const initiative = characterInitiativeModifier(character);
      const speed = character.speed || character.fields?.speed || "";
      const card = document.createElement("article");
      card.className = "player-sidebar-card";
      card.innerHTML = `
      <div class="player-sidebar-head">
        <div class="player-sidebar-portrait">${character.portraitUrl ? `<img src="${escapeAttr(character.portraitUrl)}" alt="">` : "\u{1F343}"}</div>
        <div><strong>${escapeHtml(character.name)}</strong><div class="player-sidebar-meta">${escapeHtml([character.pronouns, species, charClass, `Level ${Number(character.level) || 1}`].filter(Boolean).join(" \xB7 "))}</div></div>
      </div>
      <div class="player-sidebar-vitals">
        <div class="player-sidebar-vital player-sidebar-hp ${hpPercent <= 25 ? "low" : ""}">
          <span>Hit points</span>
          <strong>${hp}/${maxHp}${tempHp ? ` <small>+${tempHp} temp</small>` : ""}</strong>
          <div class="player-sidebar-hp-track" role="progressbar" aria-label="Hit points" aria-valuemin="0" aria-valuemax="${maxHp}" aria-valuenow="${Math.max(0, hp)}">
            <span style="width:${hpPercent}%"></span>
          </div>
        </div>
        <div class="player-sidebar-vital"><span>Armor class</span><strong>${Number(character.ac) || 0}</strong></div>
        <div class="player-sidebar-vital"><span>Initiative</span><strong>${signed(initiative)}</strong></div>
        <div class="player-sidebar-vital"><span>Speed</span><strong>${escapeHtml(speed || "\u2014")}</strong></div>
      </div>
      <details class="player-sidebar-details">
        <summary>Quick details</summary>
        <dl>
          <div><dt>Prof bonus</dt><dd>${signed(proficiencyBonus(character.level))}</dd></div>
          <div><dt>Passive Perception</dt><dd>${Number.isFinite(passivePerception) ? passivePerception : "\u2014"}</dd></div>
        </dl>
        ${skilled.length ? `<div class="player-sidebar-skills"><strong>Proficient skills</strong><span>${escapeHtml(skilled.join(" \xB7 "))}</span></div>` : ""}
      </details>
      <div class="player-sidebar-actions">
        <button class="btn-ghost open-sheet" type="button">Sheet</button>
        <button class="btn-ghost open-rolls" type="button">\u{1F3B2} Roll</button>
        <button class="btn-ghost open-combat" type="button">\u2694 Fight</button>
      </div>
    `;
      card.querySelector(".open-sheet").onclick = () => {
        switchView("characters");
        openSheetEditor(character);
      };
      card.querySelector(".open-rolls").onclick = () => openCharacterRoller(character.name);
      card.querySelector(".open-combat").onclick = () => openCombatManager(character.name);
      container.appendChild(card);
    });
  }
  const sheetFeatPresets = HUMBLEWOOD_FEAT_PRESETS;
  function replaceSelectOptions(select, options, placeholder, selected = "") {
    select.innerHTML = "";
    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = placeholder;
    select.appendChild(empty);
    options.forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      select.appendChild(option);
    });
    const canonicalSelected = options.find((value) => value.toLowerCase() === String(selected || "").trim().toLowerCase()) || "";
    select.value = canonicalSelected;
  }
  function sheetSpeciesOptions() {
    return characterRules.speciesOptions({ includeNpcOnly: !!editingNpcSheetId });
  }
  function updateSpeciesOptions(selected = "") {
    replaceSelectOptions(
      getElementById("sf-species"),
      sheetSpeciesOptions(),
      "Choose a species...",
      selected
    );
  }
  function updateSubraceOptions(selected = "") {
    const includeNpcOnly = !!editingNpcSheetId;
    const species = characterRules.canonicalSpecies(
      getElementById("sf-species").value,
      { includeNpcOnly }
    );
    const select = getElementById("sf-subrace");
    const options = characterRules.subracesFor(species, { includeNpcOnly });
    const placeholder = !species ? "Choose a species first..." : options.length ? "Choose a subrace..." : "This species has no subrace";
    replaceSelectOptions(select, options, placeholder, selected);
    select.disabled = !species || !options.length || !editingCanEdit;
  }
  function syncAutomaticSpeciesTraits(force = false) {
    const field = getElementById("sf-racial-traits");
    if (!field) return;
    const current = field.value || "";
    const hasAutomaticBlock = current.includes(characterRules.AUTO_SPECIES_TRAITS_START);
    if (!force && current.trim() && !hasAutomaticBlock) return;
    const automatic = characterRules.automaticSpeciesTraitText(
      getElementById("sf-species").value,
      getElementById("sf-subrace").value
    );
    field.value = characterRules.mergeAutomaticSpeciesTraits(current, automatic);
  }
  function syncAutomaticClassFeatures(force = false) {
    const field = getElementById("sf-features");
    if (!field) return;
    const current = field.value || "";
    const hasAutomaticBlock = current.includes(characterRules.AUTO_CLASS_FEATURES_START);
    if (!force && current.trim() && !hasAutomaticBlock) return;
    const automatic = characterRules.automaticClassFeatureText(
      getElementById("sf-class").value,
      getElementById("sf-subclass").value,
      getElementById("sf-level").value
    );
    field.value = characterRules.mergeAutomaticClassFeatures(current, automatic);
  }
  function updateSubclassOptions(selected = "") {
    const className = characterRules.canonicalClass(getElementById("sf-class").value);
    const select = getElementById("sf-subclass");
    const options = characterRules.subclassesFor(className);
    replaceSelectOptions(select, options, className ? "Choose a subclass..." : "Choose a class first...", selected);
    select.disabled = !className || !options.length || !editingCanEdit;
  }
  function setCharacterRuleSelections(fields = {}) {
    updateSpeciesOptions(String(fields.species || ""));
    updateSubraceOptions(String(fields.subrace || ""));
    syncAutomaticSpeciesTraits();
    getElementById("sf-class").value = characterRules.canonicalClass(String(fields.class || "")) || "";
    updateSubclassOptions(String(fields.subclass || ""));
    syncAutomaticClassFeatures();
  }
  function initializeCharacterRuleControls() {
    moveSavingThrowsIntoAbilities();
    updateSpeciesOptions();
    replaceSelectOptions(getElementById("sf-class"), Object.keys(characterRules.CLASS_SUBCLASSES), "Choose a class...");
    updateSubraceOptions();
    updateSubclassOptions();
    getElementById("sf-species").addEventListener("change", () => {
      updateSubraceOptions();
      syncAutomaticSpeciesTraits(true);
      applyRecommendedArmorMethod();
    });
    getElementById("sf-subrace").addEventListener("change", () => {
      syncAutomaticSpeciesTraits(true);
    });
    getElementById("sf-class").addEventListener("change", () => {
      updateSubclassOptions();
      syncAutomaticClassFeatures(true);
      applyClassDefaults();
      renderSpellListEditor();
    });
    getElementById("sf-subclass").addEventListener("change", () => {
      syncAutomaticClassFeatures(true);
      applySpellcastingDefaults();
      updateSpellSlotsForLevel();
      refreshCharacterCalculations(false, true);
      renderSpellListEditor();
    });
  }
  function moveSavingThrowsIntoAbilities() {
    const slot = getElementById("ability-saving-throws");
    const savingThrows = document.querySelector(".save-skill-columns > div:first-child");
    if (!slot || !savingThrows) return;
    slot.appendChild(savingThrows);
  }
  function alignBasicStatsPanels() {
    const combat = document.querySelector(".section-combat");
    const acCalculator = document.querySelector(".ac-calculator");
    const savingThrows = document.querySelector(".ability-saving-throws");
    if (!combat || !acCalculator || !savingThrows) return;
    if (window.innerWidth <= 1450) {
      savingThrows.style.marginTop = "";
      return;
    }
    if (combat.offsetParent === null || acCalculator.offsetParent === null) {
      savingThrows.style.marginTop = "";
      return;
    }
    savingThrows.style.marginTop = "";
    const acTop = acCalculator.getBoundingClientRect().top;
    const savingTop = savingThrows.getBoundingClientRect().top;
    savingThrows.style.marginTop = `${Math.max(18, acTop - savingTop + 18)}px`;
  }
  function applyRecommendedArmorMethod() {
    if (acMethodManuallySelected) return refreshArmorClass();
    const method = characterRules.defaultArmorMethod(
      getElementById("sf-species").value,
      getElementById("sf-class").value
    );
    getElementById("sf-ac-method").value = method;
    refreshArmorClass();
  }
  function applyClassDefaults() {
    const className = characterRules.canonicalClass(getElementById("sf-class").value);
    if (!className) return;
    const level = Math.max(1, Math.min(20, Number(getElementById("sf-level").value) || 1));
    const hitDie = characterRules.hitDieFor(className);
    getElementById("sf-hitdice").value = `${level}d${hitDie}`;
    getElementById("sf-hitdice-left").value = String(level);
    const savingThrows = new Set(characterRules.classSavingThrows(className));
    ABILITIES.forEach((ability) => {
      getElementById(`sf-save-${ability}-prof`).checked = savingThrows.has(ability);
    });
    if (!editingOriginalName && level === 1) {
      const maximum = Math.max(1, hitDie + characterRules.abilityModifier(getElementById("sf-con").value));
      getElementById("sf-maxhp").value = String(maximum);
      getElementById("sf-hp").value = String(maximum);
    }
    applySpellcastingDefaults();
    updateSpellSlotsForLevel();
    applyRecommendedArmorMethod();
    refreshCharacterCalculations(true, true);
  }
  function refreshNewCharacterHitPoints() {
    if (editingOriginalName || editingBaseLevel !== 1 || Number(getElementById("sf-level").value) !== 1) return;
    const className = characterRules.canonicalClass(getElementById("sf-class").value);
    if (!className) return;
    const maximum = Math.max(
      1,
      characterRules.hitDieFor(className) + characterRules.abilityModifier(getElementById("sf-con").value)
    );
    getElementById("sf-maxhp").value = String(maximum);
    getElementById("sf-hp").value = String(maximum);
  }
  function applySpellcastingDefaults() {
    const className = characterRules.canonicalClass(getElementById("sf-class").value);
    const subclass = getElementById("sf-subclass").value;
    const ability = characterRules.spellcastingAbilityFor(className, subclass);
    if (!ability) return;
    getElementById("sf-spell-class").value = className;
    getElementById("sf-spell-ability").value = ability.toUpperCase();
  }
  function initializeFeatureUsageControls() {
    const addButton = getElementById("feature-use-add");
    if (!addButton) return;
    addButton.addEventListener("click", () => {
      const nameInput2 = getElementById("feature-use-name");
      const name = String(nameInput2.value || "").trim();
      if (!name) return showToast("Give the feature charge a name first.");
      const max = Math.max(0, Math.min(999, Math.floor(Number(getElementById("feature-use-max").value) || 0)));
      if (max <= 0) return showToast("Feature charges need a maximum of at least 1.");
      const reset = getElementById("feature-use-reset").value;
      editingFeatureUses.push({
        id: `feature-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        max,
        remaining: max,
        reset: isUsageReset(reset) ? reset : "long-rest"
      });
      nameInput2.value = "";
      getElementById("feature-use-max").value = "1";
      renderFeatureUsageEditor();
    });
    renderFeatureUsageEditor();
  }
  function initializeFeatPresetControls() {
    const select = getElementById("feat-preset-select");
    sheetFeatPresets.forEach((feat) => {
      const option = document.createElement("option");
      option.value = feat.title;
      const prerequisite = feat.facts?.find(([label]) => label === "Prerequisite")?.[1];
      option.textContent = prerequisite ? `${feat.title} \xB7 requires ${prerequisite}` : feat.title;
      select.appendChild(option);
    });
    applyPresetSearch("feat-preset-select", "feat-preset-search");
    getElementById("feat-preset-add").addEventListener("click", addFeatPresetToSheet);
  }
  function addFeatPresetToSheet() {
    const select = getElementById("feat-preset-select");
    const feat = sheetFeatPresets.find((entry) => entry.title === select.value);
    if (!feat) return showToast("Choose a Humblewood feat first.");
    const prerequisite = feat.facts?.find(([label]) => label === "Prerequisite")?.[1] || "";
    const species = characterRules.canonicalSpecies(getElementById("sf-species").value);
    if (/glide trait/i.test(prerequisite) && !/\(birdfolk\)$/i.test(species)) {
      return showToast(`${feat.title} requires the Glide trait. Choose a birdfolk species first.`);
    }
    const textarea = getElementById("sf-feats");
    if (new RegExp(`(^|\\n)${feat.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\n|$)`, "i").test(textarea.value.trim())) {
      return showToast(`${feat.title} is already on this character.`);
    }
    const details = [];
    (feat.facts || []).forEach(([label, value]) => details.push(`${label}: ${value}`));
    (feat.sections || []).forEach((section) => {
      if (section.text) details.push(`${section.heading}: ${section.text}`);
      (section.items || []).forEach((item) => details.push(`\u2022 ${item}`));
    });
    const block = [feat.title, ...details].join("\n");
    textarea.value = [textarea.value.trim(), block].filter(Boolean).join("\n\n");
    select.value = "";
    textarea.focus();
    showToast(`${feat.title} added.`);
  }
  function renderCharacters() {
    const grid = getElementById("char-grid");
    grid.innerHTML = "";
    renderNpcFilterControls();
    const characters = Object.values(state.characters || {}).sort((a, b) => a.name.localeCompare(b.name));
    if (!characters.length) grid.innerHTML = '<p class="empty-character-grid">No player characters yet.</p>';
    characters.forEach((c) => {
      const card = document.createElement("div");
      card.className = "char-card";
      const canEdit = canEditCharacter(c);
      const mapToken = state.tokens.find((token) => token.characterName === c.name);
      const combat = c.combat || {};
      const conditionSummary = [
        ...combat.conditions || [],
        combat.concentration ? "Concentrating" : "",
        combat.exhaustion ? `Exhaustion ${combat.exhaustion}` : ""
      ].filter(Boolean);
      const species = c.species || c.race || "";
      const charClass = c.charClass || c.className || "";
      card.innerHTML = `
      <div class="card-top">
        <div class="card-portrait">${safeImageUrl(c.portraitUrl) ? `<img src="${escapeAttr(safeImageUrl(c.portraitUrl))}" alt="">` : "\u{1F343}"}</div>
        <div><h3>${escapeHtml(c.name)}</h3><div class="meta">${escapeHtml([c.pronouns, species, charClass, `Level ${Number(c.level) || 1}`].filter(Boolean).join(" \xB7 "))}</div></div>
        ${canEdit ? "" : '<span class="locked-badge">View only</span>'}
      </div>
      <div class="stat-row">
        <span class="stat-pill">HP ${Number(c.hp) || 0}/${Number(c.maxHp) || 0}</span>
        ${Number(c.tempHp) ? `<span class="stat-pill temp-hp-pill">+${Number(c.tempHp)} temp</span>` : ""}
        <span class="stat-pill">AC ${Number(c.ac) || 0}</span>
        <span class="stat-pill">Init ${signed(characterInitiativeModifier(c))}</span>
      </div>
      ${conditionSummary.length ? `<div class="character-condition-summary">${conditionSummary.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>` : ""}
      <div class="char-card-actions">
        <button type="button" class="btn-ghost view-character-btn">${canEdit ? "Open sheet" : "View sheet"}</button>
        ${canEdit ? '<button type="button" class="btn-rose roll-character-btn">\u{1F3B2} Roll</button>' : ""}
        ${myRole === "dm" ? '<button type="button" class="btn-ghost initiative-character-btn">\u{1F3B2} Initiative</button>' : ""}
        ${canEdit ? '<button type="button" class="btn-ghost combat-character-btn">\u2694 Combat</button>' : ""}
        ${canEdit ? `<button type="button" class="btn-ghost map-character-btn">${mapToken ? "Remove from map" : "Put on map"}</button>` : ""}
        ${myRole === "player" && canEdit && !c.claimed ? '<button type="button" class="btn-ghost claim-character-btn">Claim character</button>' : ""}
        ${myRole === "dm" && c.claimed ? '<button type="button" class="btn-ghost release-character-btn">Release owner</button>' : ""}
      </div>
    `;
      card.querySelector(".view-character-btn").onclick = () => openSheetEditor(c);
      card.querySelector(".roll-character-btn")?.addEventListener("click", () => openCharacterRoller(c.name));
      card.querySelector(".initiative-character-btn")?.addEventListener("click", () => rollCharacterInitiative(c, "normal"));
      card.querySelector(".combat-character-btn")?.addEventListener("click", () => openCombatManager(c.name));
      card.querySelector(".map-character-btn")?.addEventListener("click", () => {
        if (mapToken) socket.emit("token:remove", { id: mapToken.id });
        else socket.emit("token:add", { characterName: c.name });
      });
      card.querySelector(".claim-character-btn")?.addEventListener("click", () => socket.emit("character:claim", { name: c.name }));
      card.querySelector(".release-character-btn")?.addEventListener("click", () => {
        if (confirm(`Release ${c.name} so their named player can claim them again?`)) socket.emit("character:ownership:release", { name: c.name });
      });
      grid.appendChild(card);
    });
    const npcGrid = getElementById("npc-sheet-grid");
    if (!npcGrid) return;
    npcGrid.innerHTML = "";
    const allNpcs = Object.values(state.npcs || {});
    const npcs = filteredNpcDirectory(allNpcs).sort((a, b) => a.name.localeCompare(b.name));
    if (!npcs.length) {
      npcGrid.innerHTML = `<p class="empty-character-grid">${allNpcs.length ? "No NPCs match these filters." : "No NPCs yet. Create one from a preset or paste a stat block."}</p>`;
      return;
    }
    npcs.forEach((npc) => {
      const token = state.tokens.find((entry) => entry.npcId === npc.id);
      const fields = npc.sheet?.fields || {};
      const descriptor = fields.background || (npc.sheet ? "Full NPC sheet" : "Quick NPC");
      const challenge = npc.sheet?.challenge ? ` \xB7 CR ${npc.sheet.challenge}` : "";
      const details = npcDirectoryDetails(npc);
      const card = document.createElement("div");
      card.className = "char-card npc-sheet-card";
      card.innerHTML = `
      <div class="card-top">
        <div class="card-portrait">${safeImageUrl(npc.imageUrl) ? `<img src="${escapeAttr(safeImageUrl(npc.imageUrl))}" alt="">` : "\u{1F98A}"}</div>
        <div><h3>${escapeHtml(npc.name)}</h3><div class="meta">${escapeHtml([npc.pronouns, details.race !== "Unspecified" ? details.race : "", details.className !== "Unspecified" ? details.className : "", descriptor].filter(Boolean).join(" \xB7 "))}${escapeHtml(challenge)}</div></div>
        <span class="npc-sheet-badge">NPC</span>
      </div>
      <div class="stat-row">
        <span class="stat-pill">HP ${Number(token?.hp ?? npc.hp) || 0}/${Number(npc.maxHp) || 0}</span>
        ${Number(token?.tempHp ?? npc.tempHp) ? `<span class="stat-pill temp-hp-pill">+${Number(token?.tempHp ?? npc.tempHp)} temp</span>` : ""}
        <span class="stat-pill">AC ${Number(npc.ac) || 0}</span>
        <span class="stat-pill">Init ${signed(npc.initiativeModifier)}</span>
      </div>
      <div class="char-card-actions">
        <button type="button" class="btn-ghost npc-sheet-open-btn">${npc.sheet ? "Open full sheet" : "Expand to full sheet"}</button>
        <button type="button" class="btn-rose npc-sheet-combat-btn" ${token ? "" : "disabled"}>\u2694 Combat</button>
        <button type="button" class="btn-ghost npc-sheet-initiative-btn" ${token ? "" : "disabled"}>\u{1F3B2} Initiative</button>
        <button type="button" class="btn-ghost npc-sheet-map-btn">${token ? "Remove from map" : "Put on map"}</button>
        <button type="button" class="btn-danger-soft npc-sheet-delete-btn">Delete</button>
      </div>
    `;
      card.querySelector(".npc-sheet-open-btn").onclick = () => openSheetEditor(npc, { npc: true });
      card.querySelector(".npc-sheet-combat-btn").onclick = () => token && openNpcCombatManager(token.id);
      card.querySelector(".npc-sheet-initiative-btn").onclick = () => token && rollNpcInitiative(token, "normal");
      card.querySelector(".npc-sheet-map-btn").onclick = () => {
        if (token) socket.emit("token:remove", { id: token.id });
        else socket.emit("npc:place", { id: npc.id });
      };
      card.querySelector(".npc-sheet-delete-btn").onclick = () => {
        if (confirm(`Permanently delete ${npc.name}? It will also be removed from every saved scene.`)) socket.emit("npc:delete", { id: npc.id });
      };
      npcGrid.appendChild(card);
    });
  }
  getElementById("new-sheet-btn").onclick = () => openSheetEditor(null, { npc: false });
  getElementById("new-npc-sheet-btn").onclick = () => openSheetEditor(null, { npc: true });
  getElementById("close-sheet-btn").onclick = () => {
    closeLevelUpDialog(false);
    editingNpcSheetId = null;
    getElementById("sheet-editor").classList.add("hidden");
  };
  function setSheetTab(tab, scrollToSheet = false) {
    document.querySelectorAll("#sheet-form [data-sheet-tab]").forEach((section) => {
      section.classList.toggle("sheet-tab-hidden", section.getAttribute("data-sheet-tab") !== tab);
    });
    document.querySelectorAll("#sheet-section-nav [data-sheet-tab]").forEach((button) => {
      const active = button.getAttribute("data-sheet-tab") === tab;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    updateSheetNavIndicator(tab);
    if (scrollToSheet) {
      getElementById("sheet-section-nav").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
  function updateSheetNavIndicator(tab) {
    const nav = getElementById("sheet-section-nav");
    const indicator = nav?.querySelector(".sheet-nav-indicator");
    const activeButton = nav?.querySelector(`[data-sheet-tab="${tab}"]`);
    if (!nav || !indicator || !activeButton) return;
    const navRect = nav.getBoundingClientRect();
    const buttonRect = activeButton.getBoundingClientRect();
    indicator.style.width = `${buttonRect.width}px`;
    indicator.style.transform = `translateX(${buttonRect.left - navRect.left - 6}px)`;
    if (nav.scrollWidth > nav.clientWidth) {
      const left = buttonRect.left - navRect.left;
      if (left < 0 || left + buttonRect.width > nav.clientWidth) {
        nav.scrollTo({
          left: activeButton.offsetLeft - 6,
          behavior: "smooth"
        });
      }
    }
  }
  document.querySelectorAll("#sheet-section-nav [data-sheet-tab]").forEach((button) => {
    button.addEventListener("click", () => setSheetTab(button.getAttribute("data-sheet-tab") || "basic", true));
  });
  window.addEventListener("resize", () => {
    const active = document.querySelector("#sheet-section-nav [data-sheet-tab].active");
    if (active) updateSheetNavIndicator(active.getAttribute("data-sheet-tab") || "basic");
    window.requestAnimationFrame(alignBasicStatsPanels);
  });
  function openSheetEditor(c, options = {}) {
    const isNpc = !!options.npc;
    const form = getElementById("sheet-form");
    form.reset();
    closeLevelUpDialog(false);
    getElementById("sheet-editor").classList.remove("hidden");
    getElementById("sheet-editor-title").textContent = c ? `Edit ${c.name}${isNpc ? " \xB7 NPC" : ""}` : isNpc ? "New NPC stat block" : "New character";
    editingNpcSheetId = isNpc ? c?.id || "__new__" : null;
    editingOriginalName = !isNpc && c ? c.name : null;
    editingCanEdit = isNpc ? myRole === "dm" : canEditCharacter(c);
    pendingPortraitFile = null;
    editingPortraitUrl = (isNpc ? c?.imageUrl : c?.portraitUrl) || null;
    const fields = {
      ...isNpc ? c?.sheet?.fields || legacyNpcFields(c) : c?.fields || legacyCharacterFields(c)
    };
    if (!Object.prototype.hasOwnProperty.call(fields, "pronouns")) {
      fields.pronouns = isNpc ? c?.pronouns || c?.sheet?.pronouns || "" : c?.pronouns || "";
    }
    editingBaseLevel = Math.max(1, Math.min(20, Number(fields.level ?? c?.level) || 1));
    acMethodManuallySelected = !!c || !!fields["ac-method"];
    initiativeManuallyEdited = !!c && fields.initiative !== "" && fields.initiative !== void 0;
    getElementById("npc-sheet-tools").classList.toggle("hidden", !isNpc);
    getElementById("level-up-btn").classList.toggle("hidden", isNpc);
    getElementById("save-sheet-btn").textContent = isNpc ? "Save NPC" : "Save character";
    form.dataset.npcChallenge = isNpc ? c?.sheet?.challenge || "" : "";
    getElementById("npc-statblock-import").value = "";
    getElementById("npc-sheet-preset").value = "";
    setSheetTab("basic");
    ABILITIES.forEach((ability) => {
      getElementById(`sf-${ability}`).max = isNpc ? "30" : "20";
    });
    form.querySelectorAll('[id^="sf-"]').forEach((input) => {
      if (input instanceof HTMLInputElement && input.type === "file") return;
      const key = input.id.slice(3);
      if (!Object.prototype.hasOwnProperty.call(fields, key)) return;
      if (input instanceof HTMLInputElement && input.type === "checkbox") input.checked = !!fields[key];
      else if (input instanceof HTMLSelectElement) {
        const savedValue = String(fields[key] ?? "");
        if (savedValue) {
          const optionExists = Array.from(input.options).some((option) => option.value === savedValue);
          if (!optionExists) {
            input.add(new Option(savedValue, savedValue));
          }
        }
        input.value = savedValue;
      } else {
        input.value = String(fields[key] ?? "");
      }
    });
    setCharacterRuleSelections(fields);
    if (!c && !fields["ac-method"]) applyRecommendedArmorMethod();
    editingInventory = normalizeInventory(isNpc ? c?.sheet?.inventory : c?.inventory);
    inventoryExpandedContainers = new Set(editingInventory.filter((item) => item.isContainer).map((item) => item.id));
    inventoryEditingId = "";
    renderInventoryEditor();
    editingFeatureUses = normalizeFeatureUses(isNpc ? c?.sheet?.combat?.featureUses : c?.combat?.featureUses);
    renderFeatureUsageEditor();
    editingAttacks = normalizeAttackList(isNpc ? c?.sheet?.attacks || c?.attacks : c?.attacks);
    editingAttackId = null;
    getElementById("attack-add-form").classList.add("hidden");
    renderAttackEditor();
    editingReactions = normalizeReactionList(isNpc ? c?.sheet?.reactions || c?.reactions : c?.reactions);
    editingReactionId = null;
    getElementById("reaction-add-form").classList.add("hidden");
    renderReactionEditor();
    editingSpells = normalizeSpellList(fields["spell-list"] || (isNpc ? c?.spells : null));
    if (isNpc && !editingSpells.length) editingSpells = normalizeSpellList(c?.spells);
    if (!editingSpells.length) editingSpells = migrateLegacySpellText(fields);
    editingSpellId = null;
    getElementById("spell-add-form").classList.add("hidden");
    renderSpellListEditor();
    renderPortraitPreview(editingPortraitUrl);
    refreshCharacterCalculations(!c, !c && !isNpc);
    setSheetEditable(editingCanEdit, !!c);
    window.requestAnimationFrame(alignBasicStatsPanels);
    window.requestAnimationFrame(() => {
      getElementById("sheet-editor").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  function legacyCharacterFields(c) {
    if (!c) return {};
    const fields = {
      name: c.name || "",
      pronouns: c.pronouns || "",
      species: c.species || c.race || "",
      class: c.charClass || "",
      level: c.level ?? 1,
      hp: c.hp ?? 10,
      maxhp: c.maxHp ?? 10,
      ac: c.ac ?? 10,
      speed: c.speed || "30 ft",
      notes: c.notes || ""
    };
    ABILITIES.forEach((ability) => {
      fields[ability] = c.abilities?.[ability] ?? 10;
    });
    return fields;
  }
  function legacyNpcFields(npc) {
    if (!npc) return {};
    const fields = {
      name: npc.name || "",
      pronouns: npc.pronouns || "",
      level: "1",
      hp: npc.hp ?? npc.maxHp ?? 10,
      maxhp: npc.maxHp ?? 10,
      temphp: npc.tempHp ?? 0,
      ac: npc.ac ?? 10,
      initiative: npc.initiativeModifier ?? 0,
      speed: "30 ft.",
      "ac-method": "manual",
      "ac-base": npc.ac ?? 10,
      "attacks-notes": npc.notes || "",
      notes: npc.notes || ""
    };
    ABILITIES.forEach((ability) => {
      fields[ability] = npc.sheet?.abilities?.[ability] ?? 10;
    });
    return fields;
  }
  function canEditCharacter(c) {
    return !c || !!c.canManage;
  }
  function setSheetEditable(canEdit, hasCharacter) {
    document.querySelectorAll("#sheet-form input, #sheet-form select, #sheet-form textarea, #sheet-form button").forEach((control) => {
      control.disabled = !canEdit;
    });
    getElementById("save-sheet-btn").classList.toggle("hidden", !canEdit);
    getElementById("delete-sheet-btn").classList.toggle("hidden", !canEdit || !hasCharacter);
    const ownerNote = getElementById("sheet-owner-note");
    ownerNote.textContent = canEdit ? "" : "Only this character\u2019s owner or the Dungeon Master can edit it.";
    updateSubraceOptions(getElementById("sf-subrace").value);
    updateSubclassOptions(getElementById("sf-subclass").value);
  }
  function isUsageReset(value) {
    return value === "long-rest" || value === "short-rest" || value === "manual";
  }
  function normalizeInventory(inventory) {
    const source = Array.isArray(inventory) ? inventory : typeof inventory === "string" && inventory.trim() ? inventory.split(/\n|,/).map((name) => ({ name, qty: 1 })) : [];
    const seen = /* @__PURE__ */ new Set();
    const items = source.map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const fields = item;
      let id = String(fields.id || `item-${Date.now()}-${index}`);
      if (!id || seen.has(id)) id = `item-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
      seen.add(id);
      const quantity = fields.qty === 0 ? 0 : Number(fields.qty);
      const name = String(fields.name || "").trim();
      const rawUsage = fields.usage && typeof fields.usage === "object" ? fields.usage : {};
      const rawMax = rawUsage.max ?? fields.usageMax ?? fields.maxUses ?? fields.maxCharges ?? 0;
      const max = Math.max(0, Math.min(999, Math.floor(Number(rawMax) || 0)));
      const rawRemaining = rawUsage.remaining ?? fields.usageRemaining ?? fields.chargesRemaining;
      const rawUsed = rawUsage.used ?? fields.usageUsed;
      const remainingValue = rawRemaining !== void 0 ? Number(rawRemaining) : rawUsed !== void 0 ? max - (Number(rawUsed) || 0) : max;
      const resetValue = String(rawUsage.reset ?? fields.usageReset ?? "").trim().toLowerCase();
      const reset = ["long-rest", "short-rest", "manual"].includes(resetValue) ? resetValue : max > 0 ? "long-rest" : "manual";
      return {
        id,
        name,
        description: String(fields.description || "").trim().slice(0, 4e3),
        qty: Math.max(0, Math.min(9999, Number.isFinite(quantity) ? quantity : 1)),
        location: fields.location === "carried" ? "carried" : "backpack",
        isContainer: !!(fields.isContainer ?? fields.container) || /(?:backpack|bag|pouch|chest|satchel|quiver|case|pack)$/i.test(name),
        containerId: String(fields.containerId || "").trim() || null,
        usage: {
          max,
          remaining: Math.max(0, Math.min(max, Math.floor(Number.isFinite(remainingValue) ? remainingValue : max))),
          reset
        }
      };
    }).filter((item) => item !== null && !!item.name);
    const byId = new Map(items.map((item) => [item.id, item]));
    items.forEach((item) => {
      if (!item.containerId || item.containerId === item.id) {
        item.containerId = null;
        return;
      }
      const visited = /* @__PURE__ */ new Set([item.id]);
      let parent = byId.get(item.containerId);
      while (parent) {
        if (visited.has(parent.id) || !parent.isContainer) {
          item.containerId = null;
          break;
        }
        visited.add(parent.id);
        parent = parent.containerId ? byId.get(parent.containerId) : null;
      }
      if (item.containerId && !byId.has(item.containerId)) item.containerId = null;
    });
    return items;
  }
  function normalizeFeatureUses(features) {
    const source = Array.isArray(features) ? features : [];
    const seen = /* @__PURE__ */ new Set();
    return source.slice(0, 80).map((feature, index) => {
      if (!feature || typeof feature !== "object") return null;
      const fields = feature;
      let id = String(fields.id || `feature-${index}`).trim().slice(0, 140);
      if (!id || seen.has(id)) id = `feature-${index}-${Math.random().toString(36).slice(2, 7)}`;
      seen.add(id);
      const max = Math.max(0, Math.min(999, Math.floor(Number(fields.max) || 0)));
      const resetValue = String(fields.reset || "").trim();
      const reset = ["long-rest", "short-rest", "manual"].includes(resetValue) ? resetValue : "long-rest";
      return {
        id,
        name: String(fields.name || "").trim().slice(0, 100),
        max,
        remaining: Math.max(0, Math.min(max, Math.floor(Number(fields.remaining) || 0))),
        reset
      };
    }).filter((feature) => feature !== null && !!feature.name);
  }
  function featureResetLabel(reset) {
    if (reset === "long-rest") return "Long rest";
    if (reset === "short-rest") return "Short rest";
    return "Manual";
  }
  function renderFeatureUsageEditor() {
    const container = getElementById("feature-usage-editor");
    if (!container) return;
    container.innerHTML = "";
    editingFeatureUses.forEach((feature) => {
      const row = document.createElement("div");
      row.className = "feature-usage-row";
      const label = document.createElement("strong");
      label.textContent = feature.name;
      const count = document.createElement("span");
      count.textContent = `${feature.remaining}/${feature.max} \xB7 ${featureResetLabel(feature.reset)}`;
      const spend = document.createElement("button");
      spend.type = "button";
      spend.className = "counter-btn";
      spend.textContent = "\u2212";
      spend.disabled = feature.remaining <= 0;
      spend.onclick = () => {
        feature.remaining = Math.max(0, feature.remaining - 1);
        renderFeatureUsageEditor();
      };
      const restore = document.createElement("button");
      restore.type = "button";
      restore.className = "counter-btn";
      restore.textContent = "+";
      restore.disabled = feature.remaining >= feature.max;
      restore.onclick = () => {
        feature.remaining = Math.min(feature.max, feature.remaining + 1);
        renderFeatureUsageEditor();
      };
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn-ghost";
      remove.textContent = "Remove";
      remove.onclick = () => {
        editingFeatureUses = editingFeatureUses.filter((entry) => entry.id !== feature.id);
        renderFeatureUsageEditor();
      };
      row.append(label, count, spend, restore, remove);
      container.appendChild(row);
    });
  }
  function inventoryChildren(itemId) {
    return editingInventory.filter((item) => item.containerId === itemId);
  }
  function inventoryIsInSubtree(itemId, rootId) {
    if (!itemId || !rootId || itemId === rootId) return itemId === rootId;
    const visited = /* @__PURE__ */ new Set();
    let current = editingInventory.find((item) => item.id === itemId);
    while (current?.containerId && !visited.has(current.id)) {
      visited.add(current.id);
      if (current.containerId === rootId) return true;
      current = editingInventory.find((item) => item.id === current.containerId);
    }
    return false;
  }
  function inventorySubtree(itemId) {
    return editingInventory.filter((item) => item.id === itemId || inventoryIsInSubtree(item.id, itemId));
  }
  function clearInventoryDropIndicators() {
    document.querySelectorAll(".inventory-item.inventory-drop-before, .inventory-item.inventory-drop-after, .inventory-item.inventory-drop-inside, .inventory-group.inventory-drop-group").forEach((element) => {
      element.classList.remove("inventory-drop-before", "inventory-drop-after", "inventory-drop-inside", "inventory-drop-group");
      delete element.dataset.dropMode;
    });
  }
  function inventoryDragId(event) {
    return event.dataTransfer?.getData("text/plain") || inventoryDraggingId;
  }
  function inventoryCanDropOn(sourceId, targetId) {
    return !!sourceId && !!targetId && sourceId !== targetId && !inventoryIsInSubtree(targetId, sourceId);
  }
  function inventoryMoveSubtree(sourceId, mode, target = null, location2 = null) {
    const source = editingInventory.find((item) => item.id === sourceId);
    if (!source || !editingCanEdit) return false;
    if (target && !inventoryCanDropOn(sourceId, target.id)) return false;
    const targetLocation = target ? inventoryEffectiveLocation(target) : location2 === "carried" ? "carried" : "backpack";
    const moving = inventorySubtree(sourceId);
    const movingIds = new Set(moving.map((item) => item.id));
    const remaining = editingInventory.filter((item) => !movingIds.has(item.id));
    source.containerId = mode === "inside" ? target.id : target?.containerId || null;
    source.location = source.containerId ? targetLocation : target ? target.location : targetLocation;
    let insertAt = remaining.length;
    if (target) {
      const targetIndex = remaining.findIndex((item) => item.id === target.id);
      if (targetIndex < 0) return false;
      if (mode === "inside") {
        let lastDescendant = targetIndex;
        for (let index = targetIndex + 1; index < remaining.length; index += 1) {
          if (inventoryIsInSubtree(remaining[index].id, target.id)) lastDescendant = index;
        }
        insertAt = lastDescendant + 1;
      } else {
        insertAt = targetIndex + (mode === "after" ? 1 : 0);
      }
    } else {
      let lastRootEnd = -1;
      remaining.forEach((item, index) => {
        if (!item.containerId && item.location === targetLocation) {
          lastRootEnd = index;
          for (let descendantIndex = index + 1; descendantIndex < remaining.length; descendantIndex += 1) {
            if (inventoryIsInSubtree(remaining[descendantIndex].id, item.id)) lastRootEnd = descendantIndex;
          }
        }
      });
      insertAt = lastRootEnd >= 0 ? lastRootEnd + 1 : remaining.length;
    }
    remaining.splice(insertAt, 0, ...moving);
    editingInventory = remaining;
    if (mode === "inside") inventoryExpandedContainers.add(target.id);
    clearInventoryDropIndicators();
    renderInventoryEditor();
    return true;
  }
  function inventoryDropMode(event, item) {
    const rect = item.getBoundingClientRect();
    const ratio = rect.height ? (event.clientY - rect.top) / rect.height : 0.5;
    if (item.dataset.isContainer === "true" && ratio > 0.25 && ratio < 0.75) return "inside";
    return ratio < 0.5 ? "before" : "after";
  }
  function inventoryEffectiveLocation(item) {
    let current = item;
    const visited = /* @__PURE__ */ new Set();
    while (current?.containerId && !visited.has(current.id)) {
      visited.add(current.id);
      const parent = editingInventory.find((candidate) => candidate.id === current.containerId);
      if (!parent) break;
      current = parent;
    }
    return current?.location === "carried" ? "carried" : "backpack";
  }
  function renderInventoryContainerOptions() {
    const select = getElementById("inv-item-container");
    if (!select) return;
    const selected = select.value;
    select.innerHTML = '<option value="">No container</option>';
    editingInventory.filter((item) => item.isContainer).forEach((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = `Inside ${item.name}`;
      select.appendChild(option);
    });
    select.value = editingInventory.some((item) => item.id === selected && item.isContainer) ? selected : "";
  }
  function removeInventoryItem(item) {
    const parent = item.containerId ? editingInventory.find((candidate) => candidate.id === item.containerId) : null;
    editingInventory = editingInventory.filter((entry) => entry.id !== item.id).map((entry) => entry.containerId === item.id ? { ...entry, containerId: parent?.id || null, location: parent ? inventoryEffectiveLocation(parent) : item.location } : entry);
    inventoryExpandedContainers.delete(item.id);
    renderInventoryContainerOptions();
    renderInventoryEditor();
  }
  function moveInventoryItem(item) {
    const effectiveLocation = inventoryEffectiveLocation(item);
    if (item.containerId) {
      item.containerId = null;
      item.location = effectiveLocation === "carried" ? "backpack" : "carried";
    } else {
      item.location = item.location === "carried" ? "backpack" : "carried";
    }
    renderInventoryEditor();
  }
  function inventoryResetLabel(reset) {
    if (reset === "long-rest") return "long rest";
    if (reset === "short-rest") return "short rest (manual)";
    return "manual reset";
  }
  function inventoryUsage(item) {
    const usage = item.usage;
    const max = Math.max(0, Math.min(999, Math.floor(Number(usage.max) || 0)));
    const remaining = Math.max(0, Math.min(max, Math.floor(Number(usage.remaining) || 0)));
    return { max, remaining, reset: isUsageReset(usage.reset) ? usage.reset : "manual" };
  }
  function renderInventoryEditForm(item, children) {
    const usage = inventoryUsage(item);
    const form = document.createElement("div");
    form.className = "inventory-item-edit-form";
    const nameField2 = document.createElement("label");
    nameField2.className = "inventory-edit-name";
    nameField2.textContent = "Item name";
    const nameInput2 = document.createElement("input");
    nameInput2.type = "text";
    nameInput2.value = item.name;
    nameInput2.maxLength = 200;
    nameField2.appendChild(nameInput2);
    const descriptionField = document.createElement("label");
    descriptionField.className = "inventory-edit-description";
    descriptionField.textContent = "Description";
    const descriptionInput = document.createElement("textarea");
    descriptionInput.rows = 2;
    descriptionInput.maxLength = 4e3;
    descriptionInput.placeholder = "What does this item look like or do?";
    descriptionInput.value = item.description || "";
    descriptionField.appendChild(descriptionInput);
    const maxField = document.createElement("label");
    maxField.textContent = "Max uses / charges";
    const maxInput = document.createElement("input");
    maxInput.type = "number";
    maxInput.min = "0";
    maxInput.max = "999";
    maxInput.step = "1";
    maxInput.value = String(usage.max);
    maxField.appendChild(maxInput);
    const remainingField = document.createElement("label");
    remainingField.textContent = "Uses remaining";
    const remainingInput = document.createElement("input");
    remainingInput.type = "number";
    remainingInput.min = "0";
    remainingInput.max = "999";
    remainingInput.step = "1";
    remainingInput.value = String(usage.remaining);
    remainingField.appendChild(remainingInput);
    const resetField = document.createElement("label");
    resetField.textContent = "Reset";
    const resetInput = document.createElement("select");
    const resetOptions = [
      ["long-rest", "Long rest"],
      ["short-rest", "Short rest (manual)"],
      ["manual", "Manual"]
    ];
    resetOptions.forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      resetInput.appendChild(option);
    });
    resetInput.value = usage.reset;
    resetField.appendChild(resetInput);
    const actions = document.createElement("div");
    actions.className = "inventory-edit-actions";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "btn-primary";
    save.textContent = "Save item";
    save.onclick = () => {
      const name = nameInput2.value.trim();
      if (!name) return showToast("Give the item a name first.");
      const max = Math.max(0, Math.min(999, Math.floor(Number(maxInput.value) || 0)));
      const remaining = Math.max(0, Math.min(max, Math.floor(Number(remainingInput.value) || 0)));
      item.name = name;
      item.isContainer = item.isContainer || /(?:backpack|bag|pouch|chest|satchel|quiver|case|pack)$/i.test(name);
      item.description = descriptionInput.value.trim().slice(0, 4e3);
      item.usage = { max, remaining, reset: isUsageReset(resetInput.value) ? resetInput.value : "manual" };
      inventoryEditingId = "";
      renderInventoryEditor();
    };
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "btn-ghost";
    cancel.textContent = "Cancel";
    cancel.onclick = () => {
      inventoryEditingId = "";
      renderInventoryEditor();
    };
    actions.append(save, cancel);
    form.append(nameField2, descriptionField, maxField, remainingField, resetField, actions);
    if (children.length) {
      const note = document.createElement("small");
      note.className = "inventory-edit-note";
      note.textContent = "This item contains other items; its container status cannot be changed here.";
      form.appendChild(note);
    }
    return form;
  }
  function renderInventoryItem(item) {
    const children = inventoryChildren(item.id);
    const row = document.createElement("div");
    row.className = "inventory-item";
    row.dataset.itemId = item.id;
    row.dataset.isContainer = item.isContainer ? "true" : "false";
    row.draggable = !!editingCanEdit;
    if (editingCanEdit) {
      row.addEventListener("dragstart", (event) => {
        inventoryDraggingId = item.id;
        event.dataTransfer?.setData("text/plain", item.id);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
        row.classList.add("inventory-dragging");
      });
      row.addEventListener("dragend", () => {
        inventoryDraggingId = "";
        row.classList.remove("inventory-dragging");
        clearInventoryDropIndicators();
      });
      row.addEventListener("dragover", (event) => {
        const sourceId = inventoryDragId(event);
        if (!inventoryCanDropOn(sourceId, item.id)) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        clearInventoryDropIndicators();
        const mode = inventoryDropMode(event, row);
        row.dataset.dropMode = mode;
        row.classList.add(mode === "inside" ? "inventory-drop-inside" : mode === "before" ? "inventory-drop-before" : "inventory-drop-after");
      });
      row.addEventListener("dragleave", (event) => {
        if (!row.contains(event.relatedTarget)) {
          row.classList.remove("inventory-drop-before", "inventory-drop-after", "inventory-drop-inside");
          delete row.dataset.dropMode;
        }
      });
      row.addEventListener("drop", (event) => {
        const sourceId = inventoryDragId(event);
        if (!inventoryCanDropOn(sourceId, item.id)) return;
        event.preventDefault();
        const mode = row.dataset.dropMode === "inside" || row.dataset.dropMode === "before" || row.dataset.dropMode === "after" ? row.dataset.dropMode : inventoryDropMode(event, row);
        inventoryMoveSubtree(sourceId, mode, item);
      });
    }
    const summary = document.createElement("div");
    summary.className = "inventory-item-summary";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "inventory-item-toggle";
    toggle.setAttribute("aria-label", children.length ? `Toggle contents of ${item.name}` : "No contents");
    toggle.textContent = children.length ? inventoryExpandedContainers.has(item.id) ? "\u25BE" : "\u25B8" : "\xB7";
    toggle.disabled = !children.length;
    toggle.onclick = () => {
      if (inventoryExpandedContainers.has(item.id)) inventoryExpandedContainers.delete(item.id);
      else inventoryExpandedContainers.add(item.id);
      renderInventoryEditor();
    };
    const main = document.createElement("div");
    main.className = "inventory-item-main";
    const name = document.createElement("div");
    name.className = "inventory-item-name";
    name.textContent = item.name;
    if (item.isContainer) {
      const badge = document.createElement("span");
      badge.className = "inventory-container-badge";
      badge.textContent = "container";
      name.appendChild(badge);
    }
    const meta = document.createElement("div");
    meta.className = "inventory-item-meta";
    meta.textContent = item.containerId ? `Inside ${editingInventory.find((parent) => parent.id === item.containerId)?.name || "container"}` : item.location === "carried" ? "Carried / on character" : "Backpack";
    main.append(name, meta);
    if (item.description) {
      const description = document.createElement("div");
      description.className = "inventory-item-description";
      description.textContent = item.description;
      main.appendChild(description);
    }
    const usage = inventoryUsage(item);
    if (usage.max > 0) {
      const usageRow = document.createElement("div");
      usageRow.className = "inventory-item-usage";
      const usageLabel = document.createElement("span");
      usageLabel.textContent = `Uses ${usage.remaining}/${usage.max} \xB7 ${inventoryResetLabel(usage.reset)}`;
      const spend = document.createElement("button");
      spend.type = "button";
      spend.textContent = "\u2212";
      spend.title = `Spend one use of ${item.name}`;
      spend.disabled = !editingCanEdit || usage.remaining <= 0;
      spend.onclick = () => {
        item.usage.remaining = Math.max(0, usage.remaining - 1);
        renderInventoryEditor();
      };
      const restore = document.createElement("button");
      restore.type = "button";
      restore.textContent = "+";
      restore.title = `Restore one use of ${item.name}`;
      restore.disabled = !editingCanEdit || usage.remaining >= usage.max;
      restore.onclick = () => {
        item.usage.remaining = Math.min(usage.max, usage.remaining + 1);
        renderInventoryEditor();
      };
      usageRow.append(usageLabel, spend, restore);
      main.appendChild(usageRow);
    }
    summary.append(toggle, main);
    const controls = document.createElement("div");
    controls.className = "inventory-item-controls";
    const decrease = document.createElement("button");
    decrease.type = "button";
    decrease.textContent = "\u2212";
    decrease.title = "Use one";
    decrease.disabled = !editingCanEdit || item.qty <= 0;
    decrease.onclick = () => {
      item.qty = Math.max(0, item.qty - 1);
      renderInventoryEditor();
    };
    const quantity = document.createElement("span");
    quantity.className = "qty";
    quantity.textContent = `\xD7${item.qty}`;
    const increase = document.createElement("button");
    increase.type = "button";
    increase.textContent = "+";
    increase.title = "Add one";
    increase.disabled = !editingCanEdit || item.qty >= 9999;
    increase.onclick = () => {
      item.qty = Math.min(9999, item.qty + 1);
      renderInventoryEditor();
    };
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "\u270E";
    edit.title = `Edit ${item.name}`;
    edit.disabled = !editingCanEdit;
    edit.onclick = () => {
      inventoryEditingId = inventoryEditingId === item.id ? "" : item.id;
      renderInventoryEditor();
    };
    const move = document.createElement("button");
    move.type = "button";
    move.textContent = "\u2194";
    move.title = item.containerId ? "Take out of container" : "Move between carried and backpack";
    move.disabled = !editingCanEdit;
    move.onclick = () => moveInventoryItem(item);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "del";
    remove.textContent = "\xD7";
    remove.title = "Remove item";
    remove.disabled = !editingCanEdit;
    remove.onclick = () => removeInventoryItem(item);
    controls.append(decrease, quantity, increase, edit, move, remove);
    row.append(summary, controls);
    const wrapper = document.createDocumentFragment();
    wrapper.appendChild(row);
    if (inventoryEditingId === item.id && editingCanEdit) wrapper.appendChild(renderInventoryEditForm(item, children));
    if (children.length && inventoryExpandedContainers.has(item.id)) {
      const childList = document.createElement("div");
      childList.className = "inventory-item-children";
      children.forEach((child) => childList.appendChild(renderInventoryItem(child)));
      wrapper.appendChild(childList);
    }
    return wrapper;
  }
  function renderInventoryEditor() {
    const list = getElementById("inventory-list");
    if (!list) return;
    list.innerHTML = "";
    renderInventoryContainerOptions();
    ["carried", "backpack"].forEach((location2) => {
      const group = document.createElement("section");
      group.className = "inventory-group";
      group.dataset.location = location2;
      if (editingCanEdit) {
        group.addEventListener("dragover", (event) => {
          if (event.target.closest(".inventory-item")) return;
          const sourceId = inventoryDragId(event);
          if (!sourceId || !editingInventory.some((item) => item.id === sourceId)) return;
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
          clearInventoryDropIndicators();
          group.dataset.dropMode = "group";
          group.classList.add("inventory-drop-group");
        });
        group.addEventListener("dragleave", (event) => {
          if (!group.contains(event.relatedTarget)) {
            group.classList.remove("inventory-drop-group");
            delete group.dataset.dropMode;
          }
        });
        group.addEventListener("drop", (event) => {
          if (event.target.closest(".inventory-item")) return;
          const sourceId = inventoryDragId(event);
          if (!sourceId || !editingInventory.some((item) => item.id === sourceId)) return;
          event.preventDefault();
          inventoryMoveSubtree(sourceId, "group", null, location2);
        });
      }
      const heading = document.createElement("h4");
      heading.className = "inventory-group-title";
      heading.textContent = location2 === "carried" ? "Carried / on character" : "Backpack";
      group.appendChild(heading);
      const roots = editingInventory.filter((item) => !item.containerId && item.location === location2);
      if (!roots.length) {
        const empty = document.createElement("p");
        empty.className = "inventory-group-empty";
        empty.textContent = location2 === "carried" ? "Nothing carried or held." : "Nothing in the backpack.";
        group.appendChild(empty);
      } else roots.forEach((item) => group.appendChild(renderInventoryItem(item)));
      list.appendChild(group);
    });
  }
  getElementById("inv-add-btn").onclick = () => {
    const nameInput2 = getElementById("inv-item-name");
    const qtyInput = getElementById("inv-item-qty");
    const locationInput = getElementById("inv-item-location");
    const containerInput = getElementById("inv-item-container");
    const containerFlag = getElementById("inv-item-is-container");
    const descriptionInput = getElementById("inv-item-description");
    const usageMaxInput = getElementById("inv-item-usage-max");
    const usageResetInput = getElementById("inv-item-usage-reset");
    const name = nameInput2.value.trim();
    if (!name) return;
    const parent = editingInventory.find((item2) => item2.id === containerInput.value && item2.isContainer);
    const quantity = Number(qtyInput.value);
    const usageMax = Math.max(0, Math.min(999, Math.floor(Number(usageMaxInput.value) || 0)));
    const usageReset = usageResetInput.value;
    const location2 = parent ? inventoryEffectiveLocation(parent) : locationInput.value === "carried" ? "carried" : "backpack";
    const item = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      description: descriptionInput.value.trim().slice(0, 4e3),
      qty: Math.max(0, Math.min(9999, Number.isFinite(quantity) ? quantity : 1)),
      location: location2,
      isContainer: !!containerFlag.checked,
      containerId: parent?.id || null,
      usage: { max: usageMax, remaining: usageMax, reset: isUsageReset(usageReset) ? usageReset : "long-rest" }
    };
    editingInventory.push(item);
    if (parent) inventoryExpandedContainers.add(parent.id);
    nameInput2.value = "";
    qtyInput.value = "1";
    containerInput.value = "";
    containerFlag.checked = false;
    descriptionInput.value = "";
    usageMaxInput.value = "0";
    usageResetInput.value = "long-rest";
    renderInventoryEditor();
  };
  const attackPresetApi = creationPresets;
  function normalizeAttack(attack, index = 0) {
    if (!attack || typeof attack !== "object") return null;
    const fields = attack;
    const name = String(fields.name || "").trim();
    if (!name) return null;
    return {
      id: String(fields.id || `attack-normalized-${index}`),
      name,
      bonus: String(fields.bonus || "").trim(),
      damage: String(fields.damage || "").trim(),
      details: String(fields.details || "").trim(),
      source: String(fields.source || "").trim()
    };
  }
  function normalizeAttackList(raw) {
    return (Array.isArray(raw) ? raw : []).map(normalizeAttack).filter((attack) => attack !== null);
  }
  function initializeAttackPresetControls() {
    const select = getElementById("attack-preset-select");
    attackPresetApi.ATTACK_PRESETS.forEach((preset) => {
      const option = document.createElement("option");
      option.value = preset.name;
      option.textContent = `${preset.name}${preset.properties ? ` \xB7 ${preset.properties}` : ""}`;
      select.appendChild(option);
    });
    applyPresetSearch("attack-preset-select", "attack-preset-search");
    getElementById("attack-add-btn").onclick = () => openAttackForm(null);
    getElementById("attack-form-cancel").onclick = closeAttackForm;
    getElementById("attack-preset-load").onclick = () => {
      const preset = attackPresetApi.ATTACK_PRESETS.find((entry) => entry.name === select.value);
      if (!preset) return showToast("Choose an attack preset first.");
      const scores = Object.fromEntries(ABILITIES.map((ability) => [ability, getElementById(`sf-${ability}`).value]));
      populateAttackForm(attackPresetApi.attackPresetValues(preset, scores, getElementById("sf-prof-bonus").value));
    };
    getElementById("attack-form-save").onclick = () => {
      const name = getElementById("attack-form-name").value.trim();
      if (!name) return showToast("Give the attack a name first.");
      const value = normalizeAttack({
        id: editingAttackId || `attack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        bonus: getElementById("attack-form-bonus").value,
        damage: getElementById("attack-form-damage").value,
        details: getElementById("attack-form-details").value,
        source: getElementById("attack-add-form").dataset.attackSource || ""
      });
      if (editingAttackId) {
        const index = editingAttacks.findIndex((entry) => entry.id === editingAttackId);
        if (index !== -1) editingAttacks[index] = value;
      } else {
        editingAttacks.push(value);
      }
      closeAttackForm();
      renderAttackEditor();
    };
  }
  function populateAttackForm(value = {}) {
    getElementById("attack-add-form").dataset.attackSource = value.source || "";
    getElementById("attack-form-name").value = value.name || "";
    getElementById("attack-form-bonus").value = value.bonus || "";
    getElementById("attack-form-damage").value = value.damage || "";
    getElementById("attack-form-details").value = value.details || "";
  }
  function openAttackForm(value) {
    editingAttackId = value?.id || null;
    getElementById("attack-add-form").classList.remove("hidden");
    getElementById("attack-preset-select").value = "";
    populateAttackForm(value || {});
    getElementById("attack-form-name").focus();
  }
  function closeAttackForm() {
    editingAttackId = null;
    getElementById("attack-add-form").classList.add("hidden");
  }
  function renderAttackEditor() {
    const list = getElementById("attack-list");
    list.innerHTML = "";
    if (!editingAttacks.length) {
      list.innerHTML = '<p class="sidebar-help">No attacks configured yet.</p>';
      return;
    }
    editingAttacks.forEach((value) => {
      const row = document.createElement("div");
      row.className = "attack-list-item";
      row.innerHTML = `
      <span class="attack-list-name">${escapeHtml(value.name)}</span>
      <span class="attack-list-value">${escapeHtml(value.bonus || "No roll")}</span>
      <span class="attack-list-value">${escapeHtml(value.damage || "No damage")}</span>
      ${value.details ? `<span class="attack-list-details">${escapeHtml(value.details)}</span>` : ""}
      <span class="attack-list-actions">
        <button type="button" class="edit" title="Edit attack">\u270E</button>
        <button type="button" class="del" title="Remove attack">\xD7</button>
      </span>
    `;
      const edit = row.querySelector(".edit");
      const remove = row.querySelector(".del");
      edit.disabled = !editingCanEdit;
      remove.disabled = !editingCanEdit;
      edit.onclick = () => openAttackForm(value);
      remove.onclick = () => {
        editingAttacks = editingAttacks.filter((entry) => entry.id !== value.id);
        renderAttackEditor();
      };
      list.appendChild(row);
    });
  }
  function initializeNpcPresetControls() {
    const select = getElementById("npc-sheet-preset");
    const groups = /* @__PURE__ */ new Map();
    attackPresetApi.NPC_PRESETS.forEach((preset) => {
      if (!groups.has(preset.source)) {
        const group = document.createElement("optgroup");
        group.label = preset.source;
        groups.set(preset.source, group);
        select.appendChild(group);
      }
      const option = document.createElement("option");
      option.value = preset.id;
      option.textContent = preset.name;
      groups.get(preset.source).appendChild(option);
    });
    applyPresetSearch("npc-sheet-preset", "npc-preset-search");
    getElementById("npc-sheet-preset-load").onclick = () => {
      const preset = attackPresetApi.NPC_PRESETS.find((entry) => entry.id === select.value);
      if (!preset) return showToast("Choose an NPC preset first.");
      applyImportedStatBlock(creationPresets.parseStatBlock(preset.statBlock, {
        name: preset.name,
        spellPresets: allSpellPresets()
      }));
    };
    getElementById("npc-statblock-import-btn").onclick = () => {
      const text = getElementById("npc-statblock-import").value;
      applyImportedStatBlock(creationPresets.parseStatBlock(text, { spellPresets: allSpellPresets() }));
    };
    getElementById("npc-statblock-clear-btn").onclick = () => {
      getElementById("npc-statblock-import").value = "";
    };
  }
  function applyImportedStatBlock(parsed) {
    if (parsed.error) return showToast(parsed.error);
    const form = getElementById("sheet-form");
    form.reset();
    const fields = parsed.fields || {};
    form.querySelectorAll('[id^="sf-"]').forEach((input) => {
      if (input instanceof HTMLInputElement && input.type === "file") return;
      const key = input.id.slice(3);
      if (!Object.prototype.hasOwnProperty.call(fields, key)) return;
      if (input instanceof HTMLInputElement && input.type === "checkbox") input.checked = !!fields[key];
      else input.value = String(fields[key] ?? "");
    });
    setCharacterRuleSelections(fields);
    acMethodManuallySelected = true;
    initiativeManuallyEdited = true;
    editingInventory = [];
    inventoryEditingId = "";
    renderInventoryEditor();
    editingAttacks = normalizeAttackList(parsed.attacks);
    closeAttackForm();
    renderAttackEditor();
    editingReactions = [];
    closeReactionForm();
    renderReactionEditor();
    editingSpells = normalizeSpellList(parsed.spells);
    editingSpellId = null;
    getElementById("spell-add-form").classList.add("hidden");
    renderSpellListEditor();
    form.dataset.npcChallenge = parsed.challenge || "";
    refreshCharacterCalculations(false, false);
    getElementById("sf-ac").value = String(fields.ac || "10");
    getElementById("sf-ac-method").value = "manual";
    refreshArmorClass();
    getElementById("sf-name").focus();
    showToast(`${parsed.name} imported. Review it, add a portrait if wanted, then save.`);
  }
  const REACTION_PRESET_GROUPS = [
    "Core rules",
    "Class & subclass features",
    "Feats",
    "Spells",
    "Humblewood features"
  ];
  const REACTION_PRESETS = [
    {
      id: "core-opportunity-attack",
      group: "Core rules",
      name: "Opportunity Attack",
      requirement: "Any creature",
      resource: "One reaction",
      source: "Core rules",
      trigger: "A hostile creature you can see moves out of your reach using its movement, action, or reaction.",
      effect: "Make one melee attack against it just before it leaves your reach.",
      alwaysSuggested: true
    },
    {
      id: "core-ready-action",
      group: "Core rules",
      name: "Readied Action",
      requirement: "Ready action taken on your turn",
      resource: "One reaction; readied spells also require concentration",
      source: "Core rules",
      trigger: "The perceivable circumstance you named when you took the Ready action occurs.",
      effect: "Take the readied action after the trigger finishes, or ignore the trigger and keep waiting if possible.",
      alwaysSuggested: true
    },
    {
      id: "barbarian-retaliation",
      group: "Class & subclass features",
      name: "Retaliation",
      requirement: "Path of the Berserker Barbarian 14",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "A creature within 5 feet of you damages you.",
      effect: "Make one melee weapon attack against that creature.",
      suggestedTags: ["path of the berserker", "retaliation"]
    },
    {
      id: "bard-cutting-words",
      group: "Class & subclass features",
      name: "Cutting Words",
      requirement: "College of Lore Bard 3",
      resource: "One reaction and one Bardic Inspiration die",
      source: "Player's Handbook",
      trigger: "A creature you can see within 60 feet makes an attack roll, ability check, or damage roll.",
      effect: "Roll your Bardic Inspiration die and subtract it from the roll, using this before the outcome or damage is resolved. The creature must be able to hear you.",
      suggestedTags: ["college of lore", "cutting words"]
    },
    {
      id: "bard-combat-inspiration",
      group: "Class & subclass features",
      name: "Combat Inspiration (AC)",
      requirement: "A Bardic Inspiration die from a College of Valor Bard",
      resource: "One reaction and the inspiration die",
      source: "Player's Handbook",
      trigger: "An attack roll is made against you.",
      effect: "After seeing the roll but before the result is announced, roll the inspiration die and add it to your AC against that attack.",
      suggestedTags: ["college of valor", "combat inspiration"]
    },
    {
      id: "cleric-warding-flare",
      group: "Class & subclass features",
      name: "Warding Flare",
      requirement: "Light Domain Cleric 1",
      resource: "One reaction; uses equal to Wisdom modifier per long rest",
      source: "Player's Handbook",
      trigger: "A creature you can see within 30 feet attacks you.",
      effect: "Impose disadvantage on the attack roll. Creatures that cannot be blinded are unaffected.",
      suggestedTags: ["light domain", "warding flare"]
    },
    {
      id: "cleric-dampen-elements",
      group: "Class & subclass features",
      name: "Dampen Elements",
      requirement: "Nature Domain Cleric 6",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "You or a creature within 30 feet takes acid, cold, fire, lightning, or thunder damage.",
      effect: "Grant the creature resistance to that instance of damage.",
      suggestedTags: ["nature domain", "dampen elements"]
    },
    {
      id: "cleric-wrath-of-the-storm",
      group: "Class & subclass features",
      name: "Wrath of the Storm",
      requirement: "Tempest Domain Cleric 1",
      resource: "One reaction; uses equal to Wisdom modifier per long rest",
      source: "Player's Handbook",
      trigger: "A creature you can see within 5 feet hits you with an attack.",
      effect: "Force a Dexterity save. Deal 2d8 lightning or thunder damage on a failure, or half on a success.",
      suggestedTags: ["tempest domain", "wrath of the storm"]
    },
    {
      id: "cleric-war-gods-blessing",
      group: "Class & subclass features",
      name: "War God's Blessing",
      requirement: "War Domain Cleric 6",
      resource: "One reaction and Channel Divinity",
      source: "Player's Handbook",
      trigger: "A creature within 30 feet makes an attack roll.",
      effect: "After seeing the roll, but before the result is resolved, grant that creature a +10 bonus to the roll.",
      suggestedTags: ["war domain", "war god's blessing"]
    },
    {
      id: "fighting-style-protection",
      group: "Class & subclass features",
      name: "Protection Fighting Style",
      requirement: "Protection style and a shield",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "A creature you can see attacks a target other than you within 5 feet of you.",
      effect: "Impose disadvantage on the attack roll.",
      suggestedTags: ["protection fighting style"]
    },
    {
      id: "fighter-parry",
      group: "Class & subclass features",
      name: "Parry",
      requirement: "Battle Master maneuver",
      resource: "One reaction and one superiority die",
      source: "Player's Handbook",
      trigger: "A creature damages you with a melee attack.",
      effect: "Reduce the damage by your superiority die roll plus your Dexterity modifier.",
      suggestedTags: ["battle master", "parry"]
    },
    {
      id: "fighter-riposte",
      group: "Class & subclass features",
      name: "Riposte",
      requirement: "Battle Master maneuver",
      resource: "One reaction and one superiority die",
      source: "Player's Handbook",
      trigger: "A creature misses you with a melee attack.",
      effect: "Make a melee weapon attack against it; on a hit, add the superiority die to the damage.",
      suggestedTags: ["battle master", "riposte"]
    },
    {
      id: "monk-deflect-missiles",
      group: "Class & subclass features",
      name: "Deflect Missiles",
      requirement: "Monk 3",
      resource: "One reaction; 1 ki to throw a caught missile",
      source: "Player's Handbook",
      trigger: "A ranged weapon attack hits you.",
      effect: "Reduce its damage by 1d10 + Dexterity modifier + monk level. If reduced to 0, you may catch and throw the missile as part of the reaction by spending 1 ki.",
      suggestedTags: ["monk", "deflect missiles"]
    },
    {
      id: "monk-slow-fall",
      group: "Class & subclass features",
      name: "Slow Fall",
      requirement: "Monk 4",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "You fall.",
      effect: "Reduce the falling damage by five times your monk level.",
      suggestedTags: ["monk", "slow fall"]
    },
    {
      id: "ranger-giant-killer",
      group: "Class & subclass features",
      name: "Giant Killer",
      requirement: "Hunter Ranger 3",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "A Large or larger creature within 5 feet hits or misses you with an attack, and you can see it.",
      effect: "Attack that creature immediately after its attack.",
      suggestedTags: ["hunter", "giant killer"]
    },
    {
      id: "ranger-stand-against-the-tide",
      group: "Class & subclass features",
      name: "Stand Against the Tide",
      requirement: "Hunter Ranger 15",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "A hostile creature misses you with a melee attack.",
      effect: "Force it to repeat that attack against another creature of your choice in its range, other than itself.",
      suggestedTags: ["hunter", "stand against the tide"]
    },
    {
      id: "rogue-uncanny-dodge",
      group: "Class & subclass features",
      name: "Uncanny Dodge",
      requirement: "Rogue 5 or Hunter Ranger 15",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "An attacker you can see hits you with an attack.",
      effect: "Halve that attack's damage against you.",
      suggestedTags: ["rogue", "uncanny dodge"]
    },
    {
      id: "rogue-spell-thief",
      group: "Class & subclass features",
      name: "Spell Thief",
      requirement: "Arcane Trickster Rogue 17",
      resource: "One reaction; once per long rest",
      source: "Player's Handbook",
      trigger: "A creature casts a spell that targets you or includes you in its area.",
      effect: "Force a spellcasting-ability save against your spell save DC. On a failure, negate the spell against you and temporarily steal an eligible spell.",
      suggestedTags: ["arcane trickster", "spell thief"]
    },
    {
      id: "sorcerer-bend-luck",
      group: "Class & subclass features",
      name: "Bend Luck",
      requirement: "Wild Magic Sorcerer 6",
      resource: "One reaction and 2 sorcery points",
      source: "Player's Handbook",
      trigger: "Another creature you can see makes an attack roll, ability check, or saving throw.",
      effect: "Roll 1d4 and apply it as a bonus or penalty to that roll before the outcome is resolved.",
      suggestedTags: ["wild magic", "bend luck"]
    },
    {
      id: "warlock-misty-escape",
      group: "Class & subclass features",
      name: "Misty Escape",
      requirement: "Archfey Warlock 6",
      resource: "One reaction; once per short or long rest",
      source: "Player's Handbook",
      trigger: "You take damage.",
      effect: "Turn invisible and teleport up to 60 feet to an unoccupied space you can see. The invisibility has the feature\u2019s normal early-ending conditions.",
      suggestedTags: ["archfey", "misty escape"]
    },
    {
      id: "warlock-beguiling-defenses",
      group: "Class & subclass features",
      name: "Beguiling Defenses",
      requirement: "Archfey Warlock 10",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "Another creature attempts to charm you.",
      effect: "Turn the charm back on it; it makes a Wisdom save or is charmed by you for up to 1 minute.",
      suggestedTags: ["archfey", "beguiling defenses"]
    },
    {
      id: "warlock-entropic-ward",
      group: "Class & subclass features",
      name: "Entropic Ward",
      requirement: "Great Old One Warlock 6",
      resource: "One reaction; once per short or long rest",
      source: "Player's Handbook",
      trigger: "A creature makes an attack roll against you.",
      effect: "Impose disadvantage. If it misses, your next attack against it has advantage if made before the end of your next turn.",
      suggestedTags: ["great old one", "entropic ward"]
    },
    {
      id: "wizard-projected-ward",
      group: "Class & subclass features",
      name: "Projected Ward",
      requirement: "Abjuration Wizard 6 with an active Arcane Ward",
      resource: "One reaction and Arcane Ward hit points",
      source: "Player's Handbook",
      trigger: "A creature you can see within 30 feet takes damage.",
      effect: "Have your Arcane Ward absorb the damage, with any excess passing to the creature.",
      suggestedTags: ["school of abjuration", "abjuration", "projected ward"]
    },
    {
      id: "wizard-instinctive-charm",
      group: "Class & subclass features",
      name: "Instinctive Charm",
      requirement: "Enchantment Wizard 6",
      resource: "One reaction; a successful save prevents repeat use on that attacker until a long rest",
      source: "Player's Handbook",
      trigger: "A creature you can see within 30 feet attacks you while another creature is in range of that attack.",
      effect: "Force a Wisdom save. On a failure, the attacker must target the closest eligible creature instead.",
      suggestedTags: ["school of enchantment", "enchantment", "instinctive charm"]
    },
    {
      id: "wizard-illusory-self",
      group: "Class & subclass features",
      name: "Illusory Self",
      requirement: "Illusion Wizard 10",
      resource: "One reaction; once per short or long rest",
      source: "Player's Handbook",
      trigger: "A creature makes an attack roll against you.",
      effect: "Interpose an illusory duplicate; the attack automatically misses you.",
      suggestedTags: ["school of illusion", "illusion", "illusory self"]
    },
    {
      id: "feat-defensive-duelist",
      group: "Feats",
      name: "Defensive Duelist",
      requirement: "Defensive Duelist feat and a proficient finesse weapon",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "Another creature hits you with a melee attack.",
      effect: "Add your proficiency bonus to your AC against that attack, potentially turning it into a miss.",
      suggestedTags: ["defensive duelist"]
    },
    {
      id: "feat-mage-slayer",
      group: "Feats",
      name: "Mage Slayer",
      requirement: "Mage Slayer feat",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "A creature within 5 feet of you casts a spell.",
      effect: "Make a melee weapon attack against that creature.",
      suggestedTags: ["mage slayer"]
    },
    {
      id: "feat-polearm-master",
      group: "Feats",
      name: "Polearm Master Opportunity Attack",
      requirement: "Polearm Master feat and an eligible polearm",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "A creature enters your reach while you wield an eligible polearm.",
      effect: "Make an opportunity attack against it.",
      suggestedTags: ["polearm master"]
    },
    {
      id: "feat-sentinel",
      group: "Feats",
      name: "Sentinel Retaliation",
      requirement: "Sentinel feat",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "A creature within 5 feet attacks a target other than you that does not also have Sentinel.",
      effect: "Make a melee weapon attack against the attacker.",
      suggestedTags: ["sentinel"]
    },
    {
      id: "feat-shield-master",
      group: "Feats",
      name: "Shield Master Evasion",
      requirement: "Shield Master feat and a shield",
      resource: "One reaction",
      source: "Player's Handbook",
      trigger: "You succeed on a Dexterity save against an effect that would deal half damage.",
      effect: "Take no damage from that effect.",
      suggestedTags: ["shield master"]
    },
    {
      id: "feat-war-caster",
      group: "Feats",
      name: "War Caster Opportunity Spell",
      requirement: "War Caster feat",
      resource: "One reaction and any spell cost",
      source: "Player's Handbook",
      trigger: "A hostile creature provokes an opportunity attack from you.",
      effect: "Instead of the opportunity attack, cast a 1-action spell that targets only that creature.",
      suggestedTags: ["war caster"]
    },
    {
      id: "spell-counterspell",
      group: "Spells",
      name: "Counterspell",
      requirement: "Counterspell known or prepared",
      resource: "One reaction and a spell slot",
      source: "Player's Handbook",
      trigger: "You see a creature within 60 feet casting a spell.",
      effect: "Interrupt the casting. Lower-level spells fail automatically; higher-level spells require the spell\u2019s ability check.",
      suggestedTags: ["counterspell"]
    },
    {
      id: "spell-feather-fall",
      group: "Spells",
      name: "Feather Fall",
      requirement: "Feather Fall known or prepared",
      resource: "One reaction and a spell slot",
      source: "Player's Handbook",
      trigger: "You or a creature within 60 feet falls.",
      effect: "Choose up to five falling creatures in range; their descent slows and they avoid falling damage if the spell lasts until landing.",
      suggestedTags: ["feather fall"]
    },
    {
      id: "spell-hellish-rebuke",
      group: "Spells",
      name: "Hellish Rebuke",
      requirement: "Hellish Rebuke known or available",
      resource: "One reaction and a spell slot or feature use",
      source: "Player's Handbook",
      trigger: "A creature you can see within 60 feet damages you.",
      effect: "Force a Dexterity save and deal fire damage, with half damage on a success.",
      suggestedTags: ["hellish rebuke"]
    },
    {
      id: "spell-shield",
      group: "Spells",
      name: "Shield",
      requirement: "Shield known or prepared",
      resource: "One reaction and a spell slot",
      source: "Player's Handbook",
      trigger: "An attack hits you or you are targeted by Magic Missile.",
      effect: "Gain +5 AC until the start of your next turn, including against the triggering attack, and take no Magic Missile damage.",
      suggestedTags: ["shield"]
    },
    {
      id: "humblewood-glide",
      group: "Humblewood features",
      name: "Glide",
      requirement: "Birdfolk Glide trait",
      resource: "One reaction",
      source: "Humblewood Campaign Setting",
      trigger: "You are falling and can spread your feathered arms.",
      effect: "Slow your descent, avoid falling damage on landing, and\u2014after a fall of at least 10 feet\u2014move horizontally up to your speed. Equipment restrictions apply.",
      suggestedTags: ["birdfolk", "corvum", "gallus", "luma", "raptor", "strig", "glide"]
    },
    {
      id: "humblewood-bind-the-wound",
      group: "Humblewood features",
      name: "Bind the Wound",
      requirement: "College of the Road Bard 3; Traveler\u2019s Trick",
      resource: "One reaction and one Bardic Inspiration die",
      source: "Humblewood Campaign Setting",
      trigger: "You or an ally within 5 feet receives healing, and you have a hand free.",
      effect: "Add healing equal to your Bardic Inspiration die plus Wisdom modifier. Higher-level improvements can remove conditions or disease.",
      suggestedTags: ["college of the road", "bind the wound"]
    },
    {
      id: "humblewood-ward-of-shadows",
      group: "Humblewood features",
      name: "Ward of Shadows",
      requirement: "Night Domain Cleric 1",
      resource: "One reaction; uses equal to Wisdom modifier per long rest",
      source: "Humblewood Campaign Setting",
      trigger: "A creature you can see within 30 feet attacks you.",
      effect: "Impose disadvantage on the attack roll. Creatures that cannot be blinded are unaffected.",
      suggestedTags: ["night domain", "ward of shadows"]
    },
    {
      id: "humblewood-bandit-cunning",
      group: "Humblewood features",
      name: "Bandit Cunning",
      requirement: "Bandit Cunning feat",
      resource: "One reaction; once per long rest",
      source: "Humblewood Campaign Setting",
      trigger: "You are asked to make a saving throw.",
      effect: "Add your Intelligence modifier as an additional bonus to the saving throw.",
      suggestedTags: ["bandit cunning"]
    },
    {
      id: "humblewood-feathered-reach",
      group: "Spells",
      name: "Feathered Reach Glide",
      requirement: "Feathered Reach active",
      resource: "One reaction",
      source: "Humblewood Campaign Setting",
      trigger: "You fall while Feathered Reach is active.",
      effect: "Glide on the wind, flying up to your movement speed in any direction and choosing where you land.",
      suggestedTags: ["feathered reach"]
    },
    {
      id: "humblewood-invoke-amaranthine",
      group: "Spells",
      name: "Invoke the Amaranthine",
      requirement: "Invoke the Amaranthine active with a matching recorded die",
      resource: "One reaction and one recorded die",
      source: "Humblewood Campaign Setting",
      trigger: "A visible creature within 60 feet makes the matching attack roll, skill check, or saving throw, before its outcome is resolved.",
      effect: "Replace its d20 result with the matching recorded number; normal modifiers still apply.",
      suggestedTags: ["invoke the amaranthine"]
    },
    {
      id: "humblewood-spiny-shield",
      group: "Spells",
      name: "Spiny Shield",
      requirement: "Spiny Shield known or prepared",
      resource: "One reaction and a spell slot",
      source: "Humblewood Campaign Setting",
      trigger: "You are hit by an attack.",
      effect: "Create the barrier for 1 round. It reduces melee damage and reflects the same piercing damage; against ranged attacks it instead grants +2 AC.",
      suggestedTags: ["spiny shield"]
    }
  ];
  const BONUS_ACTION_PRESET_GROUPS = [
    "Class features",
    "Bonus action spells",
    "Weapons",
    "Feats"
  ];
  const BONUS_ACTION_PRESETS = [
    { id: "ba-monk-flurry", group: "Class features", name: "Flurry of Blows", requirement: "Monk", resource: "Spend 1 ki", source: "2024 core rules", effect: "Immediately make two Unarmed Strikes after taking the Attack action." },
    { id: "ba-monk-patient", group: "Class features", name: "Patient Defense", requirement: "Monk", resource: "Spend 1 ki", source: "2024 core rules", effect: "Take the Disengage action and gain advantage on Dexterity saving throws until the start of your next turn." },
    { id: "ba-monk-wind", group: "Class features", name: "Step of the Wind", requirement: "Monk", resource: "Spend 1 ki", source: "2024 core rules", effect: "Take the Disengage or Dash action and double your jump distance for the turn." },
    { id: "ba-rogue-cunning", group: "Class features", name: "Cunning Action", requirement: "Rogue", resource: "One bonus action", source: "2024 core rules", effect: "Dash, Disengage, or Hide." },
    { id: "ba-rogue-steady", group: "Class features", name: "Steady Aim", requirement: "Rogue", resource: "One bonus action", source: "2024 core rules", effect: "Give yourself advantage on your next attack roll before the end of the turn; your Speed becomes 0 until the end of the current turn." },
    { id: "ba-barbarian-rage", group: "Class features", name: "Rage", requirement: "Barbarian", resource: "One bonus action; limited uses", source: "2024 core rules", effect: "Enter Rage. Strength checks and saves have advantage, melee Strength damage is increased, and resistance applies to bludgeoning, piercing, and slashing damage." },
    { id: "ba-barbarian-maintain", group: "Class features", name: "Maintain Rage", requirement: "Barbarian", resource: "Bonus action when required", source: "2024 core rules", effect: "Extend Rage through an additional turn by attacking or damaging a hostile creature or by using a bonus action to maintain it." },
    { id: "ba-bard-inspiration", group: "Class features", name: "Bardic Inspiration", requirement: "Bard", resource: "One bonus action; Bardic Inspiration dice", source: "2024 core rules", effect: "Give a visible or audible creature within 60 feet one Bardic Inspiration die." },
    { id: "ba-druid-wild", group: "Class features", name: "Wild Shape", requirement: "Druid", resource: "One bonus action", source: "2024 core rules", effect: "Transform into a known beast form or use Wild Shape to assume an appropriate Wild Shape effect." },
    { id: "ba-ranger-natures-veil", group: "Class features", name: "Nature's Veil", requirement: "Ranger", resource: "Bonus action; limited uses", source: "2024 core rules", effect: "Turn Invisible as a bonus action until the end of your next turn." },
    { id: "ba-ranger-beast", group: "Class features", name: "Command Beast Companion", requirement: "Beast Master Ranger", resource: "One bonus action", source: "2024 core rules", effect: "Order or direct your beast companion to take its action or attack." },
    { id: "ba-sorcerer-inate", group: "Class features", name: "Innate Sorcery", requirement: "Sorcerer", resource: "One bonus action; limited uses", source: "2024 core rules", effect: "Activate Innate Sorcery for 1 minute, gaining sorcerous potency against creatures and advantage on Sorcery checks." },
    { id: "ba-sorcerer-quickened", group: "Class features", name: "Quickened Spell", requirement: "Sorcerer", resource: "Metamagic; 2 sorcery points", source: "2024 core rules", effect: "Cast a spell with a casting time of an action as a bonus action; only one leveled spell may be cast on the turn." },
    { id: "ba-fighter-second-wind", group: "Class features", name: "Second Wind", requirement: "Fighter", resource: "One bonus action; limited uses", source: "2024 core rules", effect: "Regain Hit Points using 1d10 plus your Fighter level, or use a tactical benefit granted by a subclass." },
    { id: "ba-paladin-sense", group: "Class features", name: "Divine Sense", requirement: "Paladin", resource: "Bonus action; limited uses", source: "2024 core rules", effect: "Sense the location of Celestials, Fiends, and Undead within 60 feet that are not behind total cover." },
    { id: "ba-cleric-spiritual", group: "Bonus action spells", name: "Spiritual Weapon", requirement: "Cleric spell known or prepared", resource: "One bonus action; concentration", source: "2024 / 2014 core rules", effect: "Create a floating weapon and attack with it using a bonus action on subsequent turns." },
    { id: "ba-cleric-healing", group: "Bonus action spells", name: "Bonus action healing spell", requirement: "Cleric or another prepared spellcaster", resource: "Bonus action; spell slot", source: "2024 / 2014 core rules", effect: "Cast a spell marked for a bonus action, such as Healing Word, instead of taking another bonus action." },
    { id: "ba-druid-spell", group: "Bonus action spells", name: "Bonus action spell", requirement: "Druid", resource: "Bonus action; spell slot", source: "2024 / 2014 core rules", effect: "Cast a spell with a bonus action casting time. If you cast a leveled spell, follow the spellcasting action limitations for that turn." },
    { id: "ba-ranger-spell", group: "Bonus action spells", name: "Bonus action damage or utility spell", requirement: "Ranger", resource: "Bonus action; spell slot", source: "2024 / 2014 core rules", effect: "Cast a bonus action spell for damage, healing, utility, or battlefield control." },
    { id: "ba-wizard-spell", group: "Bonus action spells", name: "Bonus action spell", requirement: "Wizard", resource: "Bonus action; spell slot", source: "2024 / 2014 core rules", effect: "Cast a Wizard spell with a bonus action casting time and follow the normal limits on leveled spells cast on the turn." },
    { id: "ba-warlock-spell", group: "Bonus action spells", name: "Bonus action spell", requirement: "Warlock", resource: "Bonus action; spell slot or pact magic", source: "2024 / 2014 core rules", effect: "Cast a Warlock spell with a bonus action casting time." },
    { id: "ba-warlock-pact", group: "Class features", name: "Pact of the Blade", requirement: "Pact of the Blade Warlock", resource: "Bonus action to summon or shift pact weapon", source: "2014 core rules", effect: "Conjure or dismiss your pact weapon, or summon a magical weapon into it." },
    { id: "ba-warlock-chain", group: "Class features", name: "Investment of the Chain Master", requirement: "Investment of the Chain Master invocation", resource: "Bonus action for the familiar", source: "2014 core rules", effect: "Command or enhance your familiar, including giving it a bonus action attack in appropriate forms." },
    { id: "ba-light-weapon", group: "Weapons", name: "Two-Weapon Fighting", requirement: "Two Light weapons", resource: "One bonus action", source: "2024 / 2014 core rules", effect: "Make one extra attack with the other Light weapon after taking the Attack action. The 2014 rules do not add your ability modifier unless a feature grants it." },
    { id: "ba-nick", group: "Weapons", name: "Nick Weapon Mastery", requirement: "Nick mastery and Light weapons", resource: "No bonus action cost", source: "2024 core rules", effect: "When you make the extra attack from Light property weapons, treat the extra attack as part of the Attack action instead of using a bonus action." },
    { id: "ba-polearm", group: "Weapons", name: "Polearm Master Bonus Attack", requirement: "Polearm Master feat", resource: "One bonus action", source: "2014 / 2024 core rules", effect: "After taking the Attack action with the haft/hilt of a qualifying glaive, halberd, pike, quarterstaff, or spear, make a bonus action attack for 1d4 damage." },
    { id: "ba-chef", group: "Feats", name: "Chef", requirement: "Chef feat", resource: "Bonus action; Chef cooking times", source: "2014 / 2024 core rules", effect: "Feed a creature special snacks to grant Temporary Hit Points." },
    { id: "ba-durable", group: "Feats", name: "Durable", requirement: "Durable feat", resource: "One bonus action; Hit Dice", source: "2014 core rules", effect: "Use Hit Dice to heal yourself as a bonus action." },
    { id: "ba-keen-observant", group: "Feats", name: "Keen Mind / Observant", requirement: "Keen Mind or Observant feat", resource: "One bonus action", source: "2014 core rules", effect: "Turn the Study or Search action into a bonus action." },
    { id: "ba-telekinetic", group: "Feats", name: "Telekinetic", requirement: "Telekinetic feat", resource: "One bonus action", source: "2014 / 2024 core rules", effect: "Cast Mage Hand or use the feat to shove a creature away with a bonus action where the rules permit." }
  ];
  function normalizeReaction(reaction, index = 0) {
    if (!reaction || typeof reaction !== "object") return null;
    const fields = reaction;
    const name = String(fields.name || "").trim();
    if (!name) return null;
    return {
      id: String(fields.id || `reaction-normalized-${index}`),
      name,
      trigger: String(fields.trigger || "").trim(),
      effect: String(fields.effect || "").trim(),
      resource: String(fields.resource || "").trim(),
      requirement: String(fields.requirement || "").trim(),
      source: String(fields.source || "").trim()
    };
  }
  function normalizeReactionList(raw) {
    let values = raw;
    if (typeof values === "string") {
      try {
        values = JSON.parse(values);
      } catch {
        values = [];
      }
    }
    return (Array.isArray(values) ? values : []).map(normalizeReaction).filter((reaction) => reaction !== null);
  }
  function reactionPresetSearchText() {
    const ids = ["sf-class", "sf-subclass", "sf-species", "sf-subrace", "sf-features", "sf-feats", "sf-racial-traits"];
    const sheetText = ids.map((id) => String(getElementByIdAs(id)?.value || "")).join(" ");
    const spellText = editingSpells.map((spell) => spell.name).join(" ");
    return `${sheetText} ${spellText}`.toLowerCase();
  }
  function appendReactionPresetOption(parent, preset) {
    const option = document.createElement("option");
    option.value = preset.id;
    option.textContent = `${preset.name} \u2014 ${preset.requirement}`;
    parent.appendChild(option);
  }
  function renderReactionPresetOptions() {
    const select = getElementById("reaction-preset-select");
    select.innerHTML = '<option value="">Choose a reaction...</option>';
    const searchText = reactionPresetSearchText();
    const suggested = REACTION_PRESETS.filter((preset) => preset.alwaysSuggested || (preset.suggestedTags || []).some((tag) => searchText.includes(tag)));
    if (suggested.length) {
      const group = document.createElement("optgroup");
      group.label = "Suggested for this sheet";
      suggested.forEach((preset) => appendReactionPresetOption(group, preset));
      select.appendChild(group);
    }
    REACTION_PRESET_GROUPS.forEach((groupName) => {
      const presets = REACTION_PRESETS.filter((preset) => preset.group === groupName);
      if (!presets.length) return;
      const group = document.createElement("optgroup");
      group.label = groupName;
      presets.forEach((preset) => appendReactionPresetOption(group, preset));
      select.appendChild(group);
    });
    applyPresetSearch("reaction-preset-select", "reaction-preset-search");
  }
  function renderBonusActionPresetOptions() {
    const search = getElementById("bonus-action-preset-search");
    const list = getElementById("bonus-action-preset-list");
    const select = getElementById("bonus-action-preset-select");
    const query = search.value.trim().toLowerCase();
    const sheetText = `${String(getElementById("sf-class")?.value || "")} ${String(getElementById("sf-subclass")?.value || "")} ${String(getElementById("sf-feats")?.value || "")}`.toLowerCase();
    list.innerHTML = "";
    const orderedGroups = ["Suggested for this sheet", ...BONUS_ACTION_PRESET_GROUPS];
    let matches = 0;
    orderedGroups.forEach((groupName) => {
      const presets = groupName === "Suggested for this sheet" ? BONUS_ACTION_PRESETS.filter((preset) => sheetText.includes(preset.requirement.toLowerCase().split(" ")[0])) : BONUS_ACTION_PRESETS.filter((preset) => preset.group === groupName);
      const filtered = presets.filter((preset) => {
        const text = `${preset.name} ${preset.requirement} ${preset.resource} ${preset.effect} ${preset.source} ${preset.group}`.toLowerCase();
        return !query || text.includes(query);
      });
      if (!filtered.length) return;
      matches += filtered.length;
      const heading = document.createElement("div");
      heading.className = "bonus-action-preset-group";
      heading.textContent = groupName;
      list.appendChild(heading);
      filtered.forEach((preset) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "bonus-action-preset-option";
        button.setAttribute("role", "option");
        button.dataset.presetId = preset.id;
        const detail = [preset.requirement, preset.resource].filter(Boolean).join(" \xB7 ");
        button.innerHTML = `<strong>${escapeHtml(preset.name)}</strong>${detail ? `<small>${escapeHtml(detail)}</small>` : ""}`;
        button.onmousedown = (event) => event.preventDefault();
        button.onclick = () => {
          select.value = preset.id;
          search.value = preset.name;
          list.classList.add("hidden");
          search.setAttribute("aria-expanded", "false");
        };
        list.appendChild(button);
      });
    });
    if (!matches) {
      list.innerHTML = '<div class="bonus-action-preset-group">No matching presets</div>';
    }
  }
  function initializeBonusActionPresetControls() {
    const search = getElementById("bonus-action-preset-search");
    const combobox = getElementById("bonus-action-combobox");
    const list = getElementById("bonus-action-preset-list");
    renderBonusActionPresetOptions();
    const openList = () => {
      renderBonusActionPresetOptions();
      list.classList.remove("hidden");
      search.setAttribute("aria-expanded", "true");
    };
    search.onfocus = openList;
    search.onclick = openList;
    search.oninput = openList;
    combobox.onkeydown = (event) => {
      if (event.key === "Escape") {
        list.classList.add("hidden");
        search.setAttribute("aria-expanded", "false");
      }
    };
    document.addEventListener("mousedown", (event) => {
      if (!combobox.contains(event.target)) {
        list.classList.add("hidden");
        search.setAttribute("aria-expanded", "false");
      }
    });
    getElementById("bonus-action-preset-add").onclick = () => {
      const select = getElementById("bonus-action-preset-select");
      const preset = BONUS_ACTION_PRESETS.find((entry) => entry.id === select.value);
      if (!preset) return showToast("Choose a bonus action preset first.");
      const textarea = getElementById("sf-bonus-actions");
      const line = `${preset.name}${preset.resource ? ` \u2014 ${preset.resource}` : ""}: ${preset.effect}`;
      const current = textarea.value.trim();
      if (current.split(/\n+/).some((entry) => entry.toLowerCase().startsWith(`${preset.name.toLowerCase()} \u2014`))) {
        return showToast(`${preset.name} is already on the sheet.`);
      }
      textarea.value = current ? `${current}
${line}` : line;
      select.value = "";
      search.value = "";
      renderBonusActionPresetOptions();
      list.classList.add("hidden");
      search.setAttribute("aria-expanded", "false");
    };
  }
  function initializeReactionPresetControls() {
    applyPresetSearch("reaction-preset-select", "reaction-preset-search");
    getElementById("reaction-add-btn").onclick = () => openReactionForm(null);
    getElementById("reaction-form-cancel").onclick = closeReactionForm;
    getElementById("reaction-preset-load").onclick = () => {
      const preset = REACTION_PRESETS.find((entry) => entry.id === getElementById("reaction-preset-select").value);
      if (!preset) return showToast("Choose a reaction preset first.");
      populateReactionForm(preset);
    };
    getElementById("reaction-form-save").onclick = () => {
      const name = getElementById("reaction-form-name").value.trim();
      if (!name) return showToast("Give the reaction a name first.");
      const value = normalizeReaction({
        id: editingReactionId || `reaction-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        trigger: getElementById("reaction-form-trigger").value,
        effect: getElementById("reaction-form-effect").value,
        resource: getElementById("reaction-form-resource").value,
        requirement: getElementById("reaction-form-requirement").value,
        source: getElementById("reaction-form-source").value
      });
      if (editingReactionId) {
        const index = editingReactions.findIndex((entry) => entry.id === editingReactionId);
        if (index !== -1) editingReactions[index] = value;
      } else {
        editingReactions.push(value);
      }
      closeReactionForm();
      renderReactionEditor();
    };
  }
  function populateReactionForm(value = {}) {
    getElementById("reaction-form-name").value = value.name || "";
    getElementById("reaction-form-trigger").value = value.trigger || "";
    getElementById("reaction-form-effect").value = value.effect || "";
    getElementById("reaction-form-resource").value = value.resource || "";
    getElementById("reaction-form-requirement").value = value.requirement || "";
    getElementById("reaction-form-source").value = value.source || "";
  }
  function openReactionForm(value) {
    editingReactionId = value?.id || null;
    renderReactionPresetOptions();
    getElementById("reaction-preset-select").value = "";
    getElementById("reaction-add-form").classList.remove("hidden");
    populateReactionForm(value || {});
    getElementById("reaction-form-name").focus();
  }
  function closeReactionForm() {
    editingReactionId = null;
    getElementById("reaction-add-form").classList.add("hidden");
  }
  function renderReactionEditor() {
    const list = getElementById("reaction-list");
    list.innerHTML = "";
    if (!editingReactions.length) {
      list.innerHTML = '<p class="sidebar-help">No reactions configured yet. Add one or start from a preset.</p>';
      return;
    }
    editingReactions.forEach((value) => {
      const card = document.createElement("article");
      card.className = "reaction-list-item";
      const metadata = [value.requirement, value.resource, value.source].filter(Boolean);
      card.innerHTML = `
      <div class="reaction-list-title">
        <strong>${escapeHtml(value.name)}</strong>
        <span class="reaction-list-actions">
          <button type="button" class="edit" title="Edit reaction" aria-label="Edit ${escapeHtml(value.name)}">\u270E</button>
          <button type="button" class="del" title="Remove reaction" aria-label="Remove ${escapeHtml(value.name)}">\xD7</button>
        </span>
      </div>
      ${metadata.length ? `<div class="reaction-list-meta">${metadata.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>` : ""}
      ${value.trigger ? `<p><b>Trigger</b>${escapeHtml(value.trigger)}</p>` : ""}
      ${value.effect ? `<p><b>Response</b>${escapeHtml(value.effect)}</p>` : ""}
    `;
      const edit = card.querySelector(".edit");
      const remove = card.querySelector(".del");
      edit.disabled = !editingCanEdit;
      remove.disabled = !editingCanEdit;
      edit.onclick = () => openReactionForm(value);
      remove.onclick = () => {
        editingReactions = editingReactions.filter((entry) => entry.id !== value.id);
        renderReactionEditor();
      };
      list.appendChild(card);
    });
  }
  const SPELL_LEVEL_NAMES = ["Cantrip", "Level 1", "Level 2", "Level 3", "Level 4", "Level 5", "Level 6", "Level 7", "Level 8", "Level 9"];
  const HUMBLEWOOD_SPELL_PRESETS = [
    {
      name: "Ambush Prey",
      level: 2,
      school: "Illusion",
      range: "Self",
      castingTime: "1 action",
      duration: "1 hour",
      components: "S, M (a broken twig)",
      attack: "First attack against an unaware target",
      damage: "+1d6",
      source: "Humblewood",
      effect: "Become invisible while you remain within 5 feet of where you cast the spell. Your first attack against a target unaware of you deals extra damage and ends the spell. The bonus damage rises by 1d6 per slot level above 2nd."
    },
    {
      name: "Elevated Sight",
      level: 1,
      school: "Divination",
      range: "Self",
      castingTime: "1 action",
      duration: "Concentration, up to 1 minute",
      components: "V, S",
      attack: "None",
      damage: "",
      source: "Humblewood",
      effect: "See through a movable invisible sensor up to 120 feet above you with a 360-degree view. You are blind while looking through the sensor."
    },
    {
      name: "Feathered Reach",
      level: 3,
      school: "Transmutation",
      range: "Self",
      castingTime: "1 action",
      duration: "1 minute",
      components: "S, M (a small feather)",
      attack: "None",
      damage: "",
      source: "Humblewood",
      effect: "Your arms become wings. You gain bonus-action flight up to twice your speed but must land, an upward boost, reaction gliding, and improved jumping. Your hands must be free of shields and heavy weapons, and you cannot be encumbered."
    },
    {
      name: "Globe of Twilight",
      level: 3,
      school: "Conjuration",
      range: "Self (15-foot radius, 15 feet high)",
      castingTime: "1 action",
      duration: "Concentration, up to 10 minutes",
      components: "V, S, M (pitch and glittering sand)",
      attack: "Wisdom save",
      damage: "",
      source: "Humblewood",
      effect: "Create a lightly obscured twilight sphere. Chosen creatures can hide and have advantage on Stealth. Other creatures have disadvantage on Perception and can be blinded until the end of their turn on a failed save."
    },
    {
      name: "Gust Barrier",
      level: 0,
      school: "Evocation",
      range: "Self",
      castingTime: "1 action",
      duration: "1 round",
      components: "S",
      attack: "Constitution save after a melee hit",
      damage: "",
      source: "Humblewood",
      effect: "Ranged attacks against you have disadvantage until the end of your next turn. A melee attacker that hits must save or be pushed up to 10 feet away and knocked prone."
    },
    {
      name: "Invoke the Amaranthine",
      level: 3,
      school: "Divination",
      range: "Self; affects a visible creature within 60 feet",
      castingTime: "10 minutes",
      duration: "24 hours",
      components: "V, S, M (a holy symbol of the Amaranthine)",
      attack: "None",
      damage: "",
      source: "Humblewood",
      effect: "Roll and record two d20s, assigning each to attacks, checks, or saves. For 24 hours, use a reaction to replace a matching roll made by a visible ally or enemy within 60 feet before the outcome is known."
    },
    {
      name: "Shape Plants",
      level: 4,
      school: "Transmutation",
      range: "Touch",
      castingTime: "1 action",
      duration: "Instantaneous; shaped form normally lasts 1 hour",
      components: "V, S",
      attack: "None",
      damage: "2d4 piercing per 5 feet moved",
      source: "Humblewood",
      effect: "Reshape plant life in a 5-foot cube. Brambles or thorny plants can become damaging difficult terrain. A plant may agree to keep the new form; the affected cube grows by 5 feet per slot level above 4th."
    },
    {
      name: "Spiny Shield",
      level: 1,
      school: "Abjuration",
      range: "Self",
      castingTime: "1 reaction",
      duration: "1 round",
      components: "V, S, M (a small quill)",
      attack: "Triggers when hit by a melee attack",
      damage: "2d4 piercing",
      source: "Humblewood",
      effect: "Reduce the triggering melee damage by 2d4 and deal the same amount to the attacker. The barrier also grants +2 AC against ranged attacks. Both dice effects rise by 1d4 per slot level above 1st."
    },
    {
      name: "Stellar Bodies",
      level: 4,
      school: "Evocation",
      range: "Special; star attack reaches 120 feet",
      castingTime: "1 action",
      duration: "1 minute",
      components: "V, S",
      attack: "Ranged spell attack; Wisdom and Constitution saves",
      damage: "4d8 radiant",
      source: "Humblewood",
      effect: "Create two orbiting stars. Nearby melee attackers can take 1d8 radiant damage per star on a failed Wisdom save. Once per round, expend a star as a ranged spell attack; on a hit the target takes damage and can be blinded on a failed Constitution save."
    },
    {
      name: "Veil of Dusk",
      level: 1,
      school: "Abjuration",
      range: "60 feet",
      castingTime: "1 bonus action",
      duration: "Concentration, up to 10 minutes",
      components: "V, S, M (a pinch of soot)",
      attack: "None",
      damage: "",
      source: "Humblewood",
      effect: "Cloak one creature in shadow and silence. The target gains +1 AC and has advantage on Stealth checks for the duration."
    }
  ];
  function allSpellPresets() {
    const presets = [
      ...HUMBLEWOOD_SPELL_PRESETS,
      ...window.HumblewoodPhbSpellPresets?.PHB_SPELL_PRESETS || [],
      ...creationPresets.STANDARD_SPELL_PRESETS
    ];
    return presets.map(normalizeSpell).filter((spell) => spell !== null);
  }
  function normalizeSpell(spell, index = 0) {
    if (!spell || typeof spell !== "object") return null;
    const source = spell;
    const name = String(source.name || "").trim();
    if (!name) return null;
    const normalized = {
      id: String(source.id || `spell-normalized-${index}`),
      name,
      level: Math.max(0, Math.min(9, Number(source.level) || 0)),
      school: String(source.school || "").trim(),
      range: String(source.range || "").trim(),
      castingTime: String(source.castingTime || "").trim(),
      duration: String(source.duration || "").trim(),
      components: String(source.components || "").trim(),
      attack: String(source.attack || "").trim(),
      damage: String(source.damage || "").trim(),
      effect: String(source.effect ?? source.description ?? "").trim(),
      source: String(source.source || "").trim()
    };
    if (typeof source.prepared === "boolean") normalized.prepared = source.prepared;
    if (source.alwaysPrepared === true) normalized.alwaysPrepared = true;
    return normalized;
  }
  function normalizeSpellList(raw) {
    let list = Array.isArray(raw) ? raw : null;
    if (typeof raw === "string" && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      } catch (err) {
      }
    }
    return (list || []).map(normalizeSpell).filter((spell) => spell !== null);
  }
  function migrateLegacySpellText(fields) {
    const migrated = [];
    for (let level = 0; level <= 9; level += 1) {
      const text = String(fields?.[`spells-${level}`] || "").trim();
      if (!text) continue;
      text.split(/\n|;/).flatMap((line) => {
        const trimmed = line.trim();
        return trimmed.includes(",") && !/\d+d\d+/i.test(trimmed) ? trimmed.split(",") : [trimmed];
      }).map((name) => name.trim()).filter(Boolean).forEach((name) => {
        migrated.push(normalizeSpell({ id: `spell-migrated-${level}-${migrated.length}`, name, level }, migrated.length));
      });
    }
    return migrated;
  }
  function syncSpellListField() {
    getElementById("sf-spell-list").value = JSON.stringify(editingSpells);
  }
  function renderSpellListEditor() {
    const container = getElementById("spell-list");
    container.innerHTML = "";
    if (!editingSpells.length) {
      container.innerHTML = '<p class="sidebar-help">No spells added yet.</p>';
      syncSpellListField();
      return;
    }
    const preparesSpells = characterRules.preparedSpellCount(
      getElementById("sf-class").value,
      getElementById("sf-level").value,
      10
    ) !== null;
    const byLevel = /* @__PURE__ */ new Map();
    editingSpells.forEach((spell) => {
      const level = Math.max(0, Math.min(9, Number(spell.level) || 0));
      if (!byLevel.has(level)) byLevel.set(level, []);
      byLevel.get(level).push(spell);
    });
    [...byLevel.keys()].sort((a, b) => a - b).forEach((level) => {
      const group = document.createElement("div");
      group.className = "spell-level-group";
      const title = document.createElement("div");
      title.className = "spell-level-group-title";
      title.textContent = SPELL_LEVEL_NAMES[level];
      group.appendChild(title);
      byLevel.get(level).forEach((spell) => {
        const row = document.createElement("div");
        row.className = "spell-list-item";
        const main = document.createElement("div");
        main.className = "spell-list-item-main";
        const name = document.createElement("div");
        name.className = "spell-list-item-name";
        name.textContent = spell.name;
        if (spell.source) {
          const source = document.createElement("span");
          source.className = "spell-source-badge";
          source.textContent = spell.source;
          name.appendChild(source);
        }
        if (spell.alwaysPrepared || preparesSpells && spell.level > 0 && spell.prepared === true) {
          const prepared = document.createElement("span");
          prepared.className = `spell-prepared-badge${spell.alwaysPrepared ? " always" : ""}`;
          prepared.textContent = spell.alwaysPrepared ? "Always prepared" : "Prepared";
          name.appendChild(prepared);
        }
        main.appendChild(name);
        const metadata = [
          spell.school,
          spell.range ? `Range: ${spell.range}` : "",
          spell.attack && !/^none$/i.test(spell.attack) ? `Attack/save: ${spell.attack}` : "",
          spell.damage ? `Damage: ${spell.damage}` : ""
        ].filter(Boolean);
        if (metadata.length) {
          const meta = document.createElement("div");
          meta.className = "spell-list-item-meta";
          metadata.forEach((value) => {
            const item = document.createElement("span");
            item.textContent = value;
            meta.appendChild(item);
          });
          main.appendChild(meta);
        }
        if (spell.effect) {
          const desc = document.createElement("div");
          desc.className = "spell-list-item-desc";
          desc.textContent = spell.effect;
          main.appendChild(desc);
        }
        row.appendChild(main);
        const actions = document.createElement("div");
        actions.className = "spell-list-item-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "edit";
        edit.textContent = "\u270E";
        edit.title = "Edit spell";
        edit.disabled = !editingCanEdit;
        edit.onclick = () => openSpellForm(spell);
        const del = document.createElement("button");
        del.type = "button";
        del.className = "del";
        del.textContent = "\xD7";
        del.title = "Remove spell";
        del.disabled = !editingCanEdit;
        del.onclick = () => {
          editingSpells = editingSpells.filter((entry) => entry.id !== spell.id);
          renderSpellListEditor();
        };
        actions.append(edit, del);
        row.appendChild(actions);
        group.appendChild(row);
      });
      container.appendChild(group);
    });
    syncSpellListField();
  }
  function populateSpellForm(spell = {}) {
    const form = getElementById("spell-add-form");
    const normalized = normalizeSpell({ ...spell, name: spell.name || " " });
    form.dataset.spellSource = normalized.source || "";
    getElementById("spell-form-name").value = spell.name || "";
    getElementById("spell-form-level").value = String(normalized.level);
    getElementById("spell-form-school").value = normalized.school || "";
    getElementById("spell-form-range").value = normalized.range || "";
    getElementById("spell-form-casting-time").value = normalized.castingTime || "";
    getElementById("spell-form-duration").value = normalized.duration || "";
    getElementById("spell-form-components").value = normalized.components || "";
    getElementById("spell-form-attack").value = normalized.attack || "";
    getElementById("spell-form-damage").value = normalized.damage || "";
    getElementById("spell-form-effect").value = normalized.effect || "";
    getElementById("spell-form-always-prepared").checked = !!normalized.alwaysPrepared;
  }
  function openSpellForm(spell) {
    const form = getElementById("spell-add-form");
    form.classList.remove("hidden");
    editingSpellId = spell ? spell.id : null;
    getElementById("spell-preset-select").value = "";
    populateSpellForm(spell || {});
    getElementById("spell-form-name").focus();
  }
  const spellPresetSelect = getElementById("spell-preset-select");
  ["Humblewood", "Player's Handbook (2014)"].forEach((source) => {
    const group = document.createElement("optgroup");
    group.label = source;
    allSpellPresets().filter((spell) => spell.source === source).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)).forEach((spell) => {
      const option = document.createElement("option");
      option.value = `${source}::${spell.name}`;
      option.textContent = `${SPELL_LEVEL_NAMES[spell.level]} \xB7 ${spell.name}`;
      group.appendChild(option);
    });
    spellPresetSelect.appendChild(group);
  });
  applyPresetSearch("spell-preset-select", "spell-preset-search");
  function selectedSpellPreset() {
    const [source, ...nameParts] = spellPresetSelect.value.split("::");
    const name = nameParts.join("::");
    return allSpellPresets().find((spell) => spell.source === source && spell.name === name);
  }
  function addSpellNames(raw) {
    const names = String(raw || "").split(/[,;\n]/).map((name) => name.trim()).filter(Boolean);
    if (!names.length) return showToast("Enter at least one spell name.");
    let added = 0;
    names.forEach((name) => {
      if (editingSpells.some((existing) => existing.name.toLowerCase() === name.toLowerCase())) return;
      const preset = creationPresets.findSpellPreset(name, allSpellPresets());
      editingSpells.push(normalizeSpell({
        ...preset || {},
        id: `spell-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: preset?.name || name,
        level: preset?.level || 0,
        source: preset?.source || "Custom list"
      }));
      added += 1;
    });
    renderSpellListEditor();
    getElementById("spell-bulk-list").value = "";
    showToast(added ? `Added ${added} spell${added === 1 ? "" : "s"}.` : "Those spells are already on the sheet.");
  }
  getElementById("spell-preset-load").onclick = () => {
    const preset = selectedSpellPreset();
    if (!preset) return showToast("Choose a spell preset first.");
    populateSpellForm(preset);
  };
  getElementById("spell-bulk-add").onclick = () => addSpellNames(getElementById("spell-bulk-list").value);
  getElementById("spell-add-btn").onclick = () => openSpellForm(null);
  getElementById("spell-form-cancel").onclick = () => {
    getElementById("spell-add-form").classList.add("hidden");
    editingSpellId = null;
  };
  getElementById("spell-form-save").onclick = () => {
    const name = getElementById("spell-form-name").value.trim();
    if (!name) return alert("Give the spell a name first.");
    const existing = editingSpells.find((entry) => entry.id === editingSpellId);
    const spell = normalizeSpell({
      id: editingSpellId || `spell-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      level: getElementById("spell-form-level").value,
      school: getElementById("spell-form-school").value,
      range: getElementById("spell-form-range").value,
      castingTime: getElementById("spell-form-casting-time").value,
      duration: getElementById("spell-form-duration").value,
      components: getElementById("spell-form-components").value,
      attack: getElementById("spell-form-attack").value,
      damage: getElementById("spell-form-damage").value,
      effect: getElementById("spell-form-effect").value,
      source: getElementById("spell-add-form").dataset.spellSource || "",
      prepared: existing?.prepared,
      alwaysPrepared: getElementById("spell-form-always-prepared").checked
    });
    if (editingSpellId) {
      const index = editingSpells.findIndex((entry) => entry.id === editingSpellId);
      if (index !== -1) editingSpells[index] = spell;
    } else {
      editingSpells.push(spell);
    }
    editingSpellId = null;
    getElementById("spell-add-form").classList.add("hidden");
    renderSpellListEditor();
  };
  getElementById("sf-portrait").onchange = (event) => {
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    pendingPortraitFile = input?.files?.[0] || null;
    if (!pendingPortraitFile) return renderPortraitPreview(editingPortraitUrl);
    const reader = new FileReader();
    reader.onload = () => renderPortraitPreview(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(pendingPortraitFile);
  };
  function renderPortraitPreview(url) {
    const preview = getElementById("portrait-preview");
    preview.innerHTML = "";
    if (!url) {
      preview.textContent = "\u{1F343}";
      return;
    }
    const image = document.createElement("img");
    image.src = url;
    image.alt = "Character portrait";
    preview.appendChild(image);
  }
  function collectCharacterFields() {
    const fields = {};
    document.querySelectorAll('#sheet-form [id^="sf-"]').forEach((input) => {
      if (input instanceof HTMLInputElement && input.type === "file") return;
      const key = input.id.slice(3);
      fields[key] = input instanceof HTMLInputElement && input.type === "checkbox" ? input.checked : input.value;
    });
    return fields;
  }
  getElementById("save-sheet-btn").onclick = async () => {
    if (!editingCanEdit) return;
    refreshCharacterCalculations(false);
    let fields = collectCharacterFields();
    const name = String(fields.name || "").trim();
    const isNpc = !!editingNpcSheetId;
    if (!name) return alert(`Every ${isNpc ? "NPC" : "character"} needs a name.`);
    if (!isNpc) {
      const constrainedCharacter = { fields };
      const validationError = characterRules.validatePlayerCharacter(constrainedCharacter);
      if (validationError) return alert(validationError);
      characterRules.applyPlayerCharacterConstraints(constrainedCharacter);
      fields = constrainedCharacter.fields;
    }
    const saveButton = getElementById("save-sheet-btn");
    saveButton.disabled = true;
    saveButton.textContent = "Saving\u2026";
    try {
      if (pendingPortraitFile) editingPortraitUrl = await uploadFile(pendingPortraitFile);
    } catch (error) {
      showToast("The portrait could not be uploaded. Please try again.");
      saveButton.disabled = false;
      saveButton.textContent = isNpc ? "Save NPC" : "Save character";
      return;
    }
    const num = (key, fallback = 0) => Number(fields[key]) || fallback;
    const sheet = {
      name,
      pronouns: String(fields.pronouns || "").trim(),
      _originalName: editingOriginalName,
      portraitUrl: editingPortraitUrl,
      species: fields.species || "",
      race: fields.species || "",
      subrace: fields.subrace || "",
      charClass: fields.class || "",
      subclass: fields.subclass || "",
      level: Math.max(1, Math.min(20, num("level", 1))),
      hp: num("hp"),
      maxHp: num("maxhp"),
      tempHp: num("temphp"),
      ac: num("ac", 10),
      initiativeModifier: num("initiative"),
      speed: fields.speed || "",
      abilities: Object.fromEntries(ABILITIES.map((ability) => [ability, num(ability, 10)])),
      saves: Object.fromEntries(ABILITIES.map((ability) => [ability, {
        proficient: !!fields[`save-${ability}-prof`],
        modifier: num(`save-${ability}`)
      }])),
      skills: Object.fromEntries(Object.keys(SKILL_ABILITIES).map((skill) => [skill, {
        proficient: !!fields[`skill-${skill}-prof`],
        modifier: num(`skill-${skill}`)
      }])),
      attacks: editingAttacks.map((attack) => ({ ...attack })),
      reactions: editingReactions.map((reaction) => ({ ...reaction })),
      spellcasting: {
        className: fields["spell-class"] || "",
        ability: fields["spell-ability"] || "",
        saveDc: num("spell-dc"),
        attackBonus: num("spell-attack")
      },
      inventory: editingInventory.map((item) => ({ ...item })),
      notes: fields.notes || "",
      combat: isNpc ? void 0 : {
        featureUses: editingFeatureUses.map((feature) => ({ ...feature })),
        spellSlots: Object.fromEntries(Array.from({ length: 9 }, (_, index) => {
          const level = index + 1;
          const total = Math.max(0, Number(fields[`spell-slots-${level}`]) || 0);
          const used = Math.max(0, Math.min(total, Number(fields[`spell-used-${level}`]) || 0));
          return [level, { total, used }];
        }))
      },
      fields
    };
    if (isNpc) {
      const existing = editingNpcSheetId === "__new__" ? null : state.npcs?.[editingNpcSheetId];
      const spellSlots = {};
      for (let level = 1; level <= 9; level += 1) {
        const total = Math.max(0, Number(fields[`spell-slots-${level}`]) || 0);
        spellSlots[level] = {
          total,
          used: Math.max(0, Math.min(total, Number(fields[`spell-used-${level}`]) || 0))
        };
      }
      const npcPayload = {
        ...existing ? { id: existing.id } : {},
        name,
        pronouns: sheet.pronouns,
        imageUrl: editingPortraitUrl,
        hp: num("hp", 10),
        maxHp: Math.max(1, num("maxhp", 10)),
        tempHp: Math.max(0, num("temphp")),
        ac: num("ac", 10),
        initiativeModifier: num("initiative"),
        attacks: sheet.attacks,
        reactions: sheet.reactions,
        spells: editingSpells.map((spell) => ({ ...spell })),
        spellcasting: sheet.spellcasting,
        notes: fields["attacks-notes"] || fields.notes || "",
        combat: {
          ...existing?.combat || {},
          featureUses: editingFeatureUses.map((feature) => ({ ...feature })),
          spellSlots
        },
        sheet: {
          ...sheet,
          portraitUrl: editingPortraitUrl,
          challenge: getElementById("sheet-form").dataset.npcChallenge || existing?.sheet?.challenge || "",
          spells: editingSpells.map((spell) => ({ ...spell }))
        }
      };
      socket.emit(existing ? "npc:update" : "npc:create", npcPayload);
    } else {
      socket.emit("character:save", sheet);
      getElementById("sheet-editor").classList.add("hidden");
    }
    saveButton.disabled = false;
    saveButton.textContent = isNpc ? "Save NPC" : "Save character";
    if (!isNpc) showToast(`${name} saved.`);
  };
  getElementById("delete-sheet-btn").onclick = () => {
    if (editingNpcSheetId) {
      if (editingNpcSheetId !== "__new__" && confirm(`Delete ${state.npcs?.[editingNpcSheetId]?.name || "this NPC"}?`)) {
        socket.emit("npc:delete", { id: editingNpcSheetId });
      } else if (editingNpcSheetId !== "__new__") {
        return;
      }
      editingNpcSheetId = null;
      getElementById("sheet-editor").classList.add("hidden");
      return;
    }
    if (editingOriginalName && confirm(`Delete ${editingOriginalName}?`)) {
      socket.emit("character:remove", { name: editingOriginalName });
    } else if (editingOriginalName) {
      return;
    }
    getElementById("sheet-editor").classList.add("hidden");
  };
  function abilityModifier(score) {
    return Math.floor(((Number(score) || 10) - 10) / 2);
  }
  function proficiencyBonus(level) {
    return 2 + Math.floor((Math.max(1, Math.min(20, Number(level) || 1)) - 1) / 4);
  }
  function updateSpellSlotsForLevel() {
    const className = getElementById("sf-class").value;
    const subclass = getElementById("sf-subclass").value;
    const level = getElementById("sf-level").value;
    const slots = characterRules.spellSlotsFor(className, subclass, level);
    for (let spellLevel = 1; spellLevel <= 9; spellLevel += 1) {
      const maximum = slots[spellLevel - 1] || 0;
      const maximumInput = getElementById(`sf-spell-slots-${spellLevel}`);
      const usedInput = getElementById(`sf-spell-used-${spellLevel}`);
      maximumInput.value = String(maximum);
      usedInput.value = String(Math.min(maximum, Math.max(0, Number(usedInput.value) || 0)));
    }
  }
  function refreshArmorClass() {
    const methodInput = getElementById("sf-ac-method");
    const armorClassInput = getElementById("sf-ac");
    const baseInput = getElementById("sf-ac-base");
    const method = methodInput.value;
    const calculated = characterRules.armorClass({
      method,
      base: baseInput.value,
      bonus: getElementById("sf-ac-bonus").value,
      dex: getElementById("sf-dex").value,
      con: getElementById("sf-con").value,
      wis: getElementById("sf-wis").value
    });
    const automatic = calculated !== null;
    armorClassInput.readOnly = automatic;
    baseInput.readOnly = !["light", "medium", "heavy"].includes(method);
    if (automatic) armorClassInput.value = String(calculated);
    const notes = {
      manual: "Manual AC remains unchanged.",
      unarmored: "10 + Dexterity modifier + the shield/other bonus.",
      light: "Armor base + Dexterity modifier + the shield/other bonus.",
      medium: "Armor base + Dexterity modifier (maximum +2) + the shield/other bonus.",
      heavy: "Armor base + the shield/other bonus; Dexterity does not apply.",
      barbarian: "10 + Dexterity modifier + Constitution modifier + the shield/other bonus.",
      monk: "10 + Dexterity modifier + Wisdom modifier + other bonuses. Monk Unarmored Defense does not allow a shield.",
      hedge: "14 + Dexterity modifier + the shield/other bonus. Hedges cannot wear armor.",
      "hedge-curled": "19 + the shield/other bonus while curled up; Dexterity does not apply."
    };
    getElementById("ac-calculation-note").textContent = notes[method] || notes.manual;
  }
  function refreshCharacterCalculations(force, recalculateSpell = false) {
    const level = getElementById("sf-level");
    const bonus = proficiencyBonus(level.value);
    getElementById("sf-prof-bonus").value = String(bonus);
    ABILITIES.forEach((ability) => {
      const modifier = abilityModifier(getElementById(`sf-${ability}`).value);
      getElementById(`mod-${ability}`).textContent = signed(modifier);
      const saveInput = getElementById(`sf-save-${ability}`);
      const saveValue = modifier + (getElementById(`sf-save-${ability}-prof`).checked ? bonus : 0);
      if (force || saveInput.value === "") saveInput.value = String(saveValue);
    });
    Object.entries(SKILL_ABILITIES).forEach(([skill, ability]) => {
      const input = getElementById(`sf-skill-${skill}`);
      const value = abilityModifier(getElementById(`sf-${ability}`).value) + (getElementById(`sf-skill-${skill}-prof`).checked ? bonus : 0);
      if (force || input.value === "") input.value = String(value);
    });
    const initiativeInput = getElementById("sf-initiative");
    if (!initiativeManuallyEdited && (force || initiativeInput.value === "")) {
      initiativeInput.value = String(abilityModifier(getElementById("sf-dex").value));
    }
    const passive = getElementById("sf-passive-perception");
    if (force || passive.value === "") passive.value = String(10 + Number(getElementById("sf-skill-perception").value || 0));
    const spellAbility = getElementById("sf-spell-ability").value.toLowerCase();
    if (isAbilityKey(spellAbility)) {
      const calculated = characterRules.spellcastingValues(
        getElementById(`sf-${spellAbility}`).value,
        level.value
      );
      const spellDc = getElementById("sf-spell-dc");
      const spellAttack = getElementById("sf-spell-attack");
      if (recalculateSpell || spellDc.value === "") spellDc.value = String(calculated.saveDc);
      if (recalculateSpell || spellAttack.value === "") spellAttack.value = String(calculated.attackBonus);
    }
    const className = getElementById("sf-class").value;
    const subclass = getElementById("sf-subclass").value;
    const preparedAbility = characterRules.spellcastingAbilityFor(className, subclass) || spellAbility;
    const prepared = characterRules.preparedSpellCount(
      className,
      level.value,
      isAbilityKey(preparedAbility) ? getElementById(`sf-${preparedAbility}`).value : 10
    );
    getElementById("sf-spells-prepared").value = prepared === null ? "" : String(prepared);
    refreshArmorClass();
  }
  ABILITIES.forEach((ability) => getElementById(`sf-${ability}`).addEventListener("input", () => {
    const spellAbility = getElementById("sf-spell-ability").value.toLowerCase();
    if (ability === "con") refreshNewCharacterHitPoints();
    refreshCharacterCalculations(true, ability === spellAbility);
  }));
  getElementById("sf-level").addEventListener("input", () => {
    refreshCharacterCalculations(true, true);
    syncAutomaticClassFeatures(true);
    renderSpellListEditor();
  });
  getElementById("sf-initiative").addEventListener("input", () => {
    initiativeManuallyEdited = true;
  });
  ABILITIES.forEach((ability) => getElementById(`sf-save-${ability}-prof`).addEventListener("change", () => refreshCharacterCalculations(true)));
  Object.keys(SKILL_ABILITIES).forEach((skill) => getElementById(`sf-skill-${skill}-prof`).addEventListener("change", () => refreshCharacterCalculations(true)));
  getElementById("sf-spell-ability").addEventListener("change", () => refreshCharacterCalculations(false, true));
  getElementById("sf-ac-method").addEventListener("change", () => {
    acMethodManuallySelected = true;
    refreshArmorClass();
  });
  getElementById("sf-ac-base").addEventListener("input", refreshArmorClass);
  getElementById("sf-ac-bonus").addEventListener("input", refreshArmorClass);
  const levelUpRules = characterRules;
  function isAbilityKey(value) {
    return ABILITIES.some((ability) => ability === value);
  }
  function formatSpellSlots(slots) {
    const parts = slots.map((count, index) => count ? `${index + 1}st${index ? "" : ""}: ${count}` : "").filter(Boolean);
    return parts.length ? parts.join(", ").replace(/2st/g, "2nd").replace(/3st/g, "3rd").replace(/([4-9])st/g, "$1th") : "none";
  }
  function abilitySelectMarkup(className) {
    return `<select class="${className}"><option value="">Choose an ability...</option>${ABILITIES.map(
      (ability) => `<option value="${ability}">${ABILITY_LABELS[ability]} (${getElementById(`sf-${ability}`).value})</option>`
    ).join("")}</select>`;
  }
  function closeLevelUpDialog(resetLevel = true) {
    const overlay = getElementById("level-up-overlay");
    if (resetLevel && pendingLevelUp) {
      suppressLevelUpPrompt = true;
      getElementById("sf-level").value = String(pendingLevelUp.fromLevel);
      suppressLevelUpPrompt = false;
      refreshCharacterCalculations(true, true);
    }
    syncAutomaticClassFeatures(true);
    pendingLevelUp = null;
    overlay.classList.add("hidden");
    overlay.setAttribute("aria-hidden", "true");
  }
  function renderLevelUpDialog() {
    if (!pendingLevelUp) return;
    const { fromLevel, toLevel, className, subclass, species } = pendingLevelUp;
    const hitDie = levelUpRules.hitDieFor(className);
    const average = levelUpRules.averageHitDieRoll(className);
    const constitutionModifier = levelUpRules.abilityModifier(getElementById("sf-con").value);
    const gains = levelUpRules.levelUpGains({ className, subclass, species, fromLevel, toLevel });
    getElementById("level-up-title").textContent = `${className} level ${fromLevel} \u2192 ${toLevel}`;
    getElementById("level-up-intro").textContent = `Complete the choices below, then apply the milestone level-up. No experience points are required.`;
    const hpContainer = getElementById("level-up-hp-rows");
    hpContainer.innerHTML = gains.map((gain) => `
    <div class="level-up-hp-row" data-level="${gain.level}">
      <strong>Level ${gain.level}</strong>
      <label><input type="radio" name="hp-method-${gain.level}" value="average" checked> Fixed ${average} ${signed(constitutionModifier)} CON</label>
      <label><input type="radio" name="hp-method-${gain.level}" value="roll"> Roll or enter d${hitDie}</label>
      <input class="level-up-hp-roll" type="number" min="1" max="${hitDie}" placeholder="1-${hitDie}" aria-label="Hit die result for level ${gain.level}">
      <button type="button" class="btn-ghost level-up-roll-btn">Roll d${hitDie}</button>
    </div>
  `).join("");
    hpContainer.querySelectorAll(".level-up-hp-row").forEach((row) => {
      const rollInput = row.querySelector(".level-up-hp-roll");
      row.querySelector(".level-up-roll-btn").addEventListener("click", () => {
        rollInput.value = String(Math.floor(Math.random() * hitDie) + 1);
        row.querySelector('input[value="roll"]').checked = true;
      });
      rollInput.addEventListener("input", () => {
        row.querySelector('input[value="roll"]').checked = true;
      });
    });
    const asiLevels = gains.filter((gain) => gain.asi).map((gain) => gain.level);
    const asiCard = getElementById("level-up-asi-card");
    const asiContainer = getElementById("level-up-asi-rows");
    asiCard.classList.toggle("hidden", !asiLevels.length);
    asiContainer.innerHTML = asiLevels.map((level) => `
    <div class="level-up-asi-row" data-level="${level}">
      <div class="level-up-asi-row-header"><strong>Level ${level}</strong><span>Ability Score Improvement</span></div>
      <select class="level-up-asi-mode">
        <option value="">Choose improvement...</option>
        <option value="plus-two">+2 to one ability</option>
        <option value="split">+1 to two abilities</option>
        <option value="feat">Take a feat instead</option>
      </select>
      <div class="level-up-asi-controls single hidden" data-asi-controls="plus-two">${abilitySelectMarkup("level-up-asi-plus-two")}</div>
      <div class="level-up-asi-controls hidden" data-asi-controls="split">${abilitySelectMarkup("level-up-asi-plus-one-a")}${abilitySelectMarkup("level-up-asi-plus-one-b")}</div>
      <div class="level-up-asi-controls single hidden" data-asi-controls="feat"><input type="text" class="level-up-feat-name" placeholder="Feat name"></div>
    </div>
  `).join("");
    asiContainer.querySelectorAll(".level-up-asi-row").forEach((row) => {
      const mode = row.querySelector(".level-up-asi-mode");
      mode.addEventListener("change", () => {
        row.querySelectorAll("[data-asi-controls]").forEach((control) => {
          control.classList.toggle("hidden", control.dataset.asiControls !== mode.value);
        });
      });
    });
    const summary = getElementById("level-up-summary");
    summary.innerHTML = gains.map((gain) => {
      const items = ["Increase maximum HP and gain one Hit Die"];
      if (gain.asi) {
        items.push("Choose an Ability Score Improvement or a feat");
        if (levelUpRules.spellcastingAbilityFor(className, subclass)) items.push("A class cantrip may be replaced with another cantrip from the same class");
      }
      if (gain.proficiencyIncrease) items.push(`Proficiency bonus increases to +${levelUpRules.proficiencyBonus(gain.level)}`);
      items.push(...gain.classFeatures.map((feature) => `Class: ${feature}`));
      items.push(...gain.subclassFeatures.map((feature) => `Subclass: ${feature}`));
      items.push(...gain.speciesFeatures.map((feature) => `Species: ${feature}`));
      if (gain.cantripIncrease) items.push("Damaging cantrips gain another damage die where their spell description says so");
      if (levelUpRules.spellcastingAbilityFor(className, subclass)) items.push("Review spells known or prepared and any spell replacement allowed at this class level");
      if (className === "Wizard") items.push("Add two wizard spells to the spellbook");
      items.push("Confirm class-table resource counts and scaling values for this level");
      return `<article class="level-up-summary-level"><h4>Level ${gain.level}</h4><ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></article>`;
    }).join("");
    const oldSlots = levelUpRules.spellSlotsFor(className, subclass, fromLevel);
    const newSlots = levelUpRules.spellSlotsFor(className, subclass, toLevel);
    const slotsChanged = oldSlots.some((count, index) => count !== newSlots[index]);
    const automaticParts = [
      "Proficiency bonus, proficient saves and skills, initiative, passive Perception, spell attack, and spell save DC will recalculate.",
      `Hit Dice become ${toLevel}d${hitDie}.`
    ];
    if (slotsChanged) automaticParts.push(`Spell slots change from ${formatSpellSlots(oldSlots)} to ${formatSpellSlots(newSlots)}.`);
    if (levelUpRules.preparedSpellCount(className, toLevel, 10) !== null) automaticParts.push("The prepared-spell limit will recalculate from the final spellcasting ability score.");
    automaticParts.push("AC will recalculate only when an automatic AC method is selected on the sheet.");
    getElementById("level-up-automatic-summary").textContent = automaticParts.join(" ");
    const overlay = getElementById("level-up-overlay");
    overlay.classList.remove("hidden");
    overlay.setAttribute("aria-hidden", "false");
  }
  function requestLevelUp(targetLevel) {
    if (suppressLevelUpPrompt || !editingCanEdit) return;
    const target = Math.max(1, Math.min(20, Number(targetLevel) || editingBaseLevel));
    if (target <= editingBaseLevel) return;
    const className = levelUpRules.canonicalClass(getElementById("sf-class").value);
    if (!className) {
      getElementById("sf-level").value = String(editingBaseLevel);
      refreshCharacterCalculations(true, true);
      return showToast("Choose a class before leveling up.");
    }
    pendingLevelUp = {
      fromLevel: editingBaseLevel,
      toLevel: target,
      className,
      subclass: getElementById("sf-subclass").value,
      species: getElementById("sf-species").value,
      oldConstitution: Number(getElementById("sf-con").value) || 10,
      oldMaximumHp: Number(getElementById("sf-maxhp").value) || 0,
      oldCurrentHp: Number(getElementById("sf-hp").value) || 0,
      oldHitDiceLeft: Math.max(0, Number(getElementById("sf-hitdice-left").value) || 0)
    };
    renderLevelUpDialog();
  }
  function collectLevelUpAbilityChoices() {
    const scores = Object.fromEntries(ABILITIES.map((ability) => [ability, Number(getElementById(`sf-${ability}`).value) || 10]));
    const feats = [];
    for (const row of document.querySelectorAll(".level-up-asi-row")) {
      const level = Number(row.dataset.level);
      const mode = row.querySelector(".level-up-asi-mode").value;
      if (!mode) return { error: `Choose the improvement for level ${level}.` };
      if (mode === "plus-two") {
        const ability = row.querySelector(".level-up-asi-plus-two").value;
        if (!isAbilityKey(ability)) return { error: `Choose an ability for the level ${level} improvement.` };
        if (scores[ability] >= 20) return { error: `${ABILITY_LABELS[ability]} is already 20.` };
        scores[ability] = Math.min(20, scores[ability] + 2);
      } else if (mode === "split") {
        const first = row.querySelector(".level-up-asi-plus-one-a").value;
        const second = row.querySelector(".level-up-asi-plus-one-b").value;
        if (!isAbilityKey(first) || !isAbilityKey(second)) return { error: `Choose two abilities for the level ${level} improvement.` };
        if (first === second) return { error: `Choose two different abilities at level ${level}.` };
        if (scores[first] >= 20 || scores[second] >= 20) return { error: "An ability score cannot be increased above 20." };
        scores[first] += 1;
        scores[second] += 1;
      } else {
        const feat = row.querySelector(".level-up-feat-name").value.trim();
        if (!feat) return { error: `Enter the feat chosen at level ${level}.` };
        feats.push(feat);
      }
    }
    return { scores, feats };
  }
  function applyLevelUp() {
    if (!pendingLevelUp) return;
    const { className, fromLevel, toLevel, oldConstitution, oldMaximumHp, oldCurrentHp, oldHitDiceLeft } = pendingLevelUp;
    const hitDie = levelUpRules.hitDieFor(className);
    const average = levelUpRules.averageHitDieRoll(className);
    const hitDieResults = [];
    for (const row of document.querySelectorAll(".level-up-hp-row")) {
      const method = row.querySelector('input[type="radio"]:checked')?.value || "average";
      const result = method === "average" ? average : Number(row.querySelector(".level-up-hp-roll").value);
      if (!Number.isInteger(result) || result < 1 || result > hitDie) {
        return showToast(`Enter a d${hitDie} result from 1 to ${hitDie} for level ${row.dataset.level}.`);
      }
      hitDieResults.push(result);
    }
    const choices = collectLevelUpAbilityChoices();
    if ("error" in choices) return showToast(choices.error);
    ABILITIES.forEach((ability) => {
      if (isAbilityKey(ability)) getElementById(`sf-${ability}`).value = String(choices.scores[ability]);
    });
    if (choices.feats.length) {
      const featField = getElementById("sf-feats");
      const existing = featField.value.trim();
      const additions = choices.feats.filter((feat) => !new RegExp(`(^|\\n)${feat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\n|$)`, "i").test(existing));
      featField.value = [existing, additions.join("\n\n")].filter(Boolean).join("\n\n");
    }
    const hpIncrease = levelUpRules.levelUpHitPointIncrease(
      className,
      oldConstitution,
      choices.scores.con,
      toLevel,
      hitDieResults
    );
    const newMaximumHp = Math.max(1, oldMaximumHp + hpIncrease);
    getElementById("sf-maxhp").value = String(newMaximumHp);
    getElementById("sf-hp").value = String(getElementById("level-up-current-hp").checked ? Math.min(newMaximumHp, oldCurrentHp + hpIncrease) : Math.min(newMaximumHp, oldCurrentHp));
    getElementById("sf-hitdice").value = `${toLevel}d${hitDie}`;
    getElementById("sf-hitdice-left").value = String(Math.min(toLevel, oldHitDiceLeft + (toLevel - fromLevel)));
    getElementById("sf-level").value = String(toLevel);
    updateSpellSlotsForLevel();
    initiativeManuallyEdited = false;
    refreshCharacterCalculations(true, true);
    editingBaseLevel = toLevel;
    closeLevelUpDialog(false);
    showToast(`Level ${toLevel} applied. Review the listed features and save the character.`);
  }
  getElementById("sf-level").addEventListener("change", () => requestLevelUp(getElementById("sf-level").value));
  getElementById("level-up-btn").addEventListener("click", () => {
    if (editingBaseLevel >= 20) return showToast("This character is already level 20.");
    const target = Math.max(editingBaseLevel + 1, Number(getElementById("sf-level").value) || editingBaseLevel + 1);
    getElementById("sf-level").value = String(Math.min(20, target));
    requestLevelUp(getElementById("sf-level").value);
  });
  getElementById("level-up-close-btn").addEventListener("click", () => closeLevelUpDialog(true));
  getElementById("level-up-cancel-btn").addEventListener("click", () => closeLevelUpDialog(true));
  getElementById("level-up-apply-btn").addEventListener("click", applyLevelUp);
  const audioEl = getElementById("audio-el");
  const trackPresetSelect = getElementById("track-preset-select");
  const trackTitleInput = getElementById("track-title");
  const trackUrlInput = getElementById("track-url");
  const trackFileInput = getElementById("track-file");
  const addTrackButton = getElementById("add-track-btn");
  const jukeboxVolumeInput = getElementById("jukebox-volume");
  const jukeboxVolumeValue = getElementById("jukebox-volume-value");
  const jukeboxVolumeIcon = getElementById("jukebox-volume-icon");
  const JUKEBOX_VOLUME_STORAGE_KEY = "humblewood:jukebox-volume";
  let availableMusicTracks = [];
  function normalizedJukeboxVolume(value) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? Math.max(0, Math.min(100, Math.round(numeric))) : 100;
  }
  function storedJukeboxVolume() {
    try {
      const stored = localStorage.getItem(JUKEBOX_VOLUME_STORAGE_KEY);
      return stored === null ? 100 : normalizedJukeboxVolume(stored);
    } catch {
      return 100;
    }
  }
  function applyLocalJukeboxVolume(value, persist = false) {
    const percent = normalizedJukeboxVolume(value);
    audioEl.volume = percent / 100;
    jukeboxVolumeInput.value = String(percent);
    jukeboxVolumeInput.setAttribute("aria-valuetext", `${percent} percent`);
    jukeboxVolumeValue.textContent = `${percent}%`;
    jukeboxVolumeIcon.textContent = percent === 0 ? "\u{1F507}" : percent < 50 ? "\u{1F509}" : "\u{1F50A}";
    if (persist) {
      try {
        localStorage.setItem(JUKEBOX_VOLUME_STORAGE_KEY, String(percent));
      } catch {
      }
    }
  }
  applyLocalJukeboxVolume(storedJukeboxVolume());
  jukeboxVolumeInput.addEventListener("input", () => applyLocalJukeboxVolume(jukeboxVolumeInput.value, true));
  window.addEventListener("storage", (event) => {
    if (event.key === JUKEBOX_VOLUME_STORAGE_KEY && event.newValue !== null) {
      applyLocalJukeboxVolume(event.newValue);
    }
  });
  function renderMusicTrackOptions() {
    trackPresetSelect.innerHTML = '<option value="">Choose an existing track\u2026</option>';
    const storedList = getElementById("stored-track-list");
    storedList.innerHTML = "";
    if (!availableMusicTracks.length) {
      storedList.textContent = "No server tracks stored.";
      return;
    }
    availableMusicTracks.forEach((track, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = `${track.title} \xB7 ${track.source}`;
      trackPresetSelect.appendChild(option);
      const row = document.createElement("div");
      row.className = "stored-track-row";
      row.innerHTML = `<span>${escapeHtml(track.title)}</span><button class="btn-danger-soft" type="button">Delete</button>`;
      row.querySelector("button").onclick = async () => {
        if (!confirm(`Delete ${track.title} from the server?`)) return;
        const parts = track.url.split("/");
        const source = parts[1];
        const filename = parts.slice(2).join("/");
        try {
          const response = await fetch(`/api/music/${source}/${filename}`, { method: "DELETE" });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.error || "The track could not be deleted.");
          await loadMusicTracks();
          showToast("Track deleted from the server.");
        } catch (error) {
          alert(error.message || "The track could not be deleted.");
        }
      };
      storedList.appendChild(row);
    });
    applyPresetSearch("track-preset-select", "track-preset-search");
  }
  async function loadMusicTracks() {
    try {
      const response = await fetch("/api/music");
      if (!response.ok) throw new Error("Music list unavailable");
      const payload = await response.json();
      availableMusicTracks = Array.isArray(payload.tracks) ? payload.tracks.filter((track) => !!track && typeof track === "object" && "title" in track && "url" in track && "source" in track && typeof track.title === "string" && typeof track.url === "string" && typeof track.source === "string") : [];
      renderMusicTrackOptions();
    } catch (error) {
      availableMusicTracks = [];
      renderMusicTrackOptions();
    }
  }
  socket.on("state:full", () => {
    void loadMusicTracks();
  });
  trackPresetSelect.onchange = () => {
    if (!trackPresetSelect.value) return;
    const track = availableMusicTracks[Number(trackPresetSelect.value)];
    if (!track) return;
    trackTitleInput.value = track.title;
    trackUrlInput.value = track.url;
    trackFileInput.value = "";
  };
  trackFileInput.onchange = () => {
    const file = trackFileInput.files[0];
    if (!file) return;
    const selectedPreset = trackPresetSelect.value ? availableMusicTracks[Number(trackPresetSelect.value)] : null;
    trackPresetSelect.value = "";
    trackUrlInput.value = "";
    if (!trackTitleInput.value.trim() || selectedPreset?.title === trackTitleInput.value.trim()) {
      trackTitleInput.value = file.name.replace(/\.mp3$/i, "").replace(/[_-]+/g, " ");
    }
  };
  addTrackButton.onclick = async () => {
    const file = trackFileInput.files[0];
    let title = trackTitleInput.value.trim();
    let url = trackUrlInput.value.trim();
    if (!file && !url) return alert("Choose an existing track, upload an MP3, or add an audio URL.");
    addTrackButton.disabled = true;
    try {
      if (file) {
        const uploaded = await uploadAudioFile(file);
        url = uploaded.url;
        if (!title) title = uploaded.name.replace(/\.mp3$/i, "").replace(/[_-]+/g, " ");
      }
      if (!title) return alert("Give the track a name.");
      const existingIndex = state.jukebox.playlist.findIndex((track) => track.url === url);
      const playlist = existingIndex === -1 ? [...state.jukebox.playlist, { id: "m" + Date.now(), title, url }] : state.jukebox.playlist.map((track, index) => index === existingIndex ? { ...track, title } : track);
      socket.emit("jukebox:setPlaylist", playlist);
      trackTitleInput.value = "";
      trackUrlInput.value = "";
      trackFileInput.value = "";
      trackPresetSelect.value = "";
      if (file) {
        await loadMusicTracks();
        showToast(existingIndex === -1 ? "Track saved on the server." : "Server track restored.");
      }
    } catch (error) {
      alert(error.message || "The MP3 could not be uploaded.");
    } finally {
      addTrackButton.disabled = false;
    }
  };
  getElementById("jb-playpause").onclick = () => {
    if (state.jukebox.isPlaying) {
      socket.emit("jukebox:pause");
    } else if (state.jukebox.currentIndex === -1 && state.jukebox.playlist.length) {
      socket.emit("jukebox:play", { index: 0 });
    } else {
      socket.emit("jukebox:resume");
    }
  };
  getElementById("jb-next").onclick = () => {
    const next = (state.jukebox.currentIndex + 1) % Math.max(1, state.jukebox.playlist.length);
    socket.emit("jukebox:play", { index: next });
  };
  getElementById("jb-prev").onclick = () => {
    const prev = (state.jukebox.currentIndex - 1 + state.jukebox.playlist.length) % Math.max(1, state.jukebox.playlist.length);
    socket.emit("jukebox:play", { index: prev });
  };
  function renderJukebox() {
    const j = state.jukebox;
    const list = getElementById("playlist");
    list.innerHTML = "";
    j.playlist.forEach((track, i) => {
      const row = document.createElement("div");
      row.className = "playlist-item" + (i === j.currentIndex ? " playing" : "");
      row.innerHTML = `<span>${i === j.currentIndex ? "\u{1F3B6} " : ""}${escapeHtml(track.title)}</span><span class="del dm-only">\xD7</span>`;
      row.querySelector("span").onclick = () => socket.emit("jukebox:play", { index: i });
      row.querySelector(".del").onclick = (e) => {
        e.stopPropagation();
        const playlist = j.playlist.filter((_, idx) => idx !== i);
        socket.emit("jukebox:setPlaylist", playlist);
      };
      list.appendChild(row);
    });
    const current = j.playlist[j.currentIndex];
    getElementById("now-playing").textContent = current ? current.title : "Nothing playing";
    getElementById("now-playing-sub").textContent = current ? "from the Humblewood jukebox" : "add a track below to begin";
    getElementById("jukebox-art").classList.toggle("spinning", j.isPlaying);
    const playPauseButton = getElementById("jb-playpause");
    playPauseButton.setAttribute("aria-label", j.isPlaying ? "Pause" : "Play");
    playPauseButton.innerHTML = j.isPlaying ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"></rect><rect x="14" y="4" width="4" height="16" rx="1"></rect></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4 20 12 7 20Z"></path></svg>';
    if (current) {
      if (audioEl.src !== location.origin + current.url && audioEl.src !== current.url) {
        const safeTrackUrl = safeAssetUrl(current.url, ["music", "uploads"]);
        if (!safeTrackUrl) {
          audioEl.pause();
          audioEl.removeAttribute("src");
          return;
        }
        audioEl.src = safeTrackUrl;
      }
      const elapsed = j.isPlaying ? (Date.now() - j.startedAt) / 1e3 : j.seek;
      if (Math.abs((audioEl.currentTime || 0) - elapsed) > 1.5) {
        audioEl.currentTime = elapsed;
      }
      if (j.isPlaying) audioEl.play().catch(() => {
      });
      else audioEl.pause();
    } else {
      audioEl.pause();
      audioEl.removeAttribute("src");
    }
  }
  audioEl.onended = () => {
    if (state.jukebox.playlist.length > 1) {
      getElementById("jb-next").click();
    } else {
      socket.emit("jukebox:pause");
    }
  };
  getRequiredButton("dm-private-roll-toggle").onclick = () => {
    if (myRole !== "dm") return;
    dmPrivateRollsEnabled = !dmPrivateRollsEnabled;
    renderDmPrivateRollMode();
    showToast(dmPrivateRollsEnabled ? "Private DM mode is on. Rolls on this screen are hidden from players." : "Shared rolls are on. New rolls on this screen will be visible to everyone.");
  };
  function renderDmPrivateRollMode() {
    const active = myRole === "dm" && dmPrivateRollsEnabled;
    const toggle = getElementById("dm-private-roll-toggle");
    const banner = getElementById("dm-private-roll-banner");
    const panel = document.querySelector(".dice-panel");
    if (toggle) {
      toggle.classList.toggle("active", active);
      toggle.setAttribute("aria-pressed", String(active));
      toggle.textContent = active ? "\u{1F512} DM mode: private" : "Shared rolls";
    }
    if (banner) banner.classList.toggle("hidden", !active);
    if (panel) panel.classList.toggle("dm-private-mode", active);
  }
  function privateDiceRollActive() {
    return myRole === "dm" && dmPrivateRollsEnabled && getElementById("view-dice")?.classList.contains("active");
  }
  function setPendingDiceRollMode(mode = "normal") {
    pendingDiceRollMode = mode === "advantage" || mode === "disadvantage" ? mode : "normal";
    document.querySelectorAll(".dice-roll-mode-btn").forEach((button) => {
      const active = button.dataset.mode === pendingDiceRollMode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const hint = getElementById("dice-roll-mode-hint");
    if (hint) {
      hint.textContent = pendingDiceRollMode === "normal" ? "" : `${pendingDiceRollMode === "advantage" ? "Advantage" : "Disadvantage"} is on for one roll.`;
    }
  }
  function consumePendingDiceRollMode() {
    const mode = pendingDiceRollMode;
    setPendingDiceRollMode("normal");
    return mode;
  }
  document.querySelectorAll(".dice-roll-mode-btn").forEach((button) => {
    button.onclick = () => {
      const requested = button.dataset.mode;
      setPendingDiceRollMode(pendingDiceRollMode === requested ? "normal" : requested);
    };
  });
  function rollDiceFromDiceScreen(count, sides, modifier, options = {}) {
    rollDice(count, sides, modifier, {
      ...options,
      mode: consumePendingDiceRollMode()
    });
  }
  document.querySelectorAll(".die-btn").forEach((btn) => {
    btn.onclick = () => rollDiceFromDiceScreen(1, Number(btn.dataset.sides), 0, { label: `Quick d${btn.dataset.sides}` });
  });
  getRequiredButton("roll-custom-btn").onclick = () => {
    rollDiceFromDiceScreen(
      Number(getRequiredInput("dice-count").value) || 1,
      Number(getRequiredInput("dice-sides").value) || 20,
      Number(getRequiredInput("dice-mod").value) || 0,
      { label: "Custom roll" }
    );
  };
  function rollDice(count, sides, modifier, options = {}) {
    socket.emit("roll:make", {
      name: options.name || myName,
      count,
      sides,
      modifier,
      mode: options.mode || "normal",
      label: options.label || "",
      characterName: options.characterName || null,
      npcId: options.npcId || null,
      initiativeName: options.initiativeName || null,
      tokenId: options.tokenId || null,
      targetDc: options.targetDc || null,
      concentrationFor: options.concentrationFor || null,
      private: options.private ?? privateDiceRollActive()
    });
  }
  function rollPopupText(entry, privateRoll = false) {
    const roller = String(entry.name || "Someone").trim() || "Someone";
    const rollLabel = String(entry.label || entry.expression || "a roll").trim() || "a roll";
    const showOutcome = entry.targetDc && !/\b(?:attack|damage)\b/i.test(entry.label || "");
    const outcome = showOutcome ? entry.success ? " \u2014 success" : " \u2014 failed" : "";
    return `${privateRoll ? "\u{1F512} " : ""}${roller} rolled ${rollLabel}: ${entry.total}${outcome}`;
  }
  socket.on("roll:made", (entry) => {
    if (!state.rollLog) state.rollLog = [];
    state.rollLog.unshift(entry);
    state.rollLog = state.rollLog.slice(0, 15);
    if (entry.characterName && entry.targetDc) pendingConcentrationChecks.delete(entry.characterName);
    renderRollLog();
    showToast(rollPopupText(entry));
  });
  socket.on("roll:private", (entry) => {
    if (myRole !== "dm") return;
    privateRollLog.unshift({ ...entry, private: true });
    privateRollLog = privateRollLog.slice(0, 15);
    renderRollLog();
    showToast(rollPopupText(entry, true));
  });
  function rollBreakdownText(entry) {
    const modifier = entry.modifier ? ` ${entry.modifier > 0 ? "+" : ""}${entry.modifier}` : "";
    if (entry.mode && entry.mode !== "normal" && Array.isArray(entry.rollSets) && entry.rollSets.length === 2) {
      const sets = entry.rollSets.map((set) => `[${set.join(", ")}]`);
      const keptRolls = Array.isArray(entry.keptRolls) ? entry.keptRolls : entry.rollSets[Number(entry.keptSetIndex) || 0];
      return `${sets[0]} vs ${sets[1]} \u2192 kept [${keptRolls.join(", ")}]${modifier}`;
    }
    const rolls = Array.isArray(entry.rolls) ? entry.rolls : [];
    const kept = Number.isFinite(Number(entry.kept)) ? Number(entry.kept) : rolls.length === 1 ? rolls[0] : null;
    return `[${rolls.join(", ")}]${entry.mode && entry.mode !== "normal" ? ` \u2192 kept ${kept}` : ""}${modifier}`;
  }
  function renderRollLog() {
    const log = getElementById("roll-log");
    if (!log) return;
    log.innerHTML = "";
    const entries = [
      ...state && state.rollLog || [],
      ...myRole === "dm" ? privateRollLog : []
    ].sort((a, b) => Number(b.ts) - Number(a.ts)).slice(0, 15);
    entries.forEach((entry) => {
      const row = document.createElement("div");
      const rolls = Array.isArray(entry.rolls) ? entry.rolls : [];
      const kept = Number.isFinite(Number(entry.kept)) ? Number(entry.kept) : rolls.length === 1 ? rolls[0] : null;
      const keptDice = Array.isArray(entry.keptRolls) && entry.keptRolls.length ? entry.keptRolls : rolls.length === 1 ? rolls : [kept];
      const isSingleD20 = Number(entry.count) === 1 && Number(entry.sides) === 20 || !entry.count && /(?:^|\()1d20\b|^2d20/.test(entry.expression || "");
      const isCrit = isSingleD20 && keptDice.length === 1 && keptDice[0] === 20;
      const isFumble = isSingleD20 && keptDice.length === 1 && keptDice[0] === 1;
      row.className = "roll-entry" + (entry.private ? " private" : "") + (isCrit ? " crit" : "") + (isFumble ? " fumble" : "");
      row.innerHTML = `
      <div>
        <span class="who">${escapeHtml(entry.name)}</span>${entry.private ? '<span class="private-roll-badge">DM only</span>' : ""}
        <span class="expr">${entry.label ? escapeHtml(entry.label) + " \xB7 " : ""}${escapeHtml(entry.expression)}</span><br>
        <span class="breakdown">${escapeHtml(rollBreakdownText(entry))}</span>
        ${entry.targetDc && !/\b(?:attack|damage)\b/i.test(entry.label || "") ? `<span class="roll-outcome ${entry.success ? "success" : "failure"}">DC ${entry.targetDc} \xB7 ${entry.success ? "Success" : "Failure"}</span>` : ""}
      </div>
      <div class="total">${entry.total}</div>
    `;
      log.appendChild(row);
    });
  }
  getRequiredSelect("dice-character").onchange = renderCharacterRollOptions;
  function rollableCharacters() {
    const all = Object.values(state?.characters || {}).sort((a, b) => a.name.localeCompare(b.name));
    if (myRole === "dm") return all;
    return all.filter((character) => character.canManage);
  }
  function openCharacterRoller(name) {
    switchView("dice");
    refreshCharacterRoller(name);
    getElementById("character-roller-title").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function refreshCharacterRoller(preferredName = "") {
    if (!state) return;
    const select = getElementById("dice-character");
    const characters = rollableCharacters();
    const npcs = myRole === "dm" ? Object.values(state.npcs || {}).sort((a, b) => a.name.localeCompare(b.name)) : [];
    const previous = preferredName || select.value;
    select.innerHTML = "";
    if (characters.length) {
      const group = document.createElement("optgroup");
      group.label = "Characters";
      characters.forEach((character) => {
        const option = document.createElement("option");
        option.value = character.name;
        option.textContent = `${character.name} \xB7 Level ${character.level || 1} ${character.charClass || ""}`.trim();
        group.appendChild(option);
      });
      select.appendChild(group);
    }
    if (npcs.length) {
      const group = document.createElement("optgroup");
      group.label = "NPCs";
      npcs.forEach((npc) => {
        const option = document.createElement("option");
        option.value = `npc:${npc.id}`;
        option.textContent = npc.name;
        group.appendChild(option);
      });
      select.appendChild(group);
    }
    const validSelections = [
      ...characters.map((character) => character.name),
      ...npcs.map((npc) => `npc:${npc.id}`)
    ];
    if (validSelections.includes(previous)) select.value = previous;
    renderCharacterRollOptions();
  }
  function renderCharacterRollOptions() {
    const container = getElementById("character-roll-options");
    container.innerHTML = "";
    const selected = getElementById("dice-character").value;
    if (myRole === "dm" && selected.startsWith("npc:")) {
      const npc = state?.npcs?.[selected.slice(4)];
      if (npc) return renderNpcRollOptions(container, npc);
    }
    const character = state?.characters?.[selected];
    if (!character) {
      container.innerHTML = '<p class="empty-roll-options">Create or claim a character sheet, or create an NPC, to use automatic modifiers.</p>';
      return;
    }
    const combatButtons = createDiceRollGroup(container, "Combat");
    appendRollButton(combatButtons, "Initiative", characterInitiativeModifier(character), () => rollCharacterInitiative(character));
    const spellAttack = character.spellcasting?.attackBonus ?? character.fields?.["spell-attack"];
    if (spellAttack !== "" && spellAttack !== void 0 && spellAttack !== null) {
      appendRollButton(combatButtons, "Spell attack", Number(spellAttack) || 0, () => rollCharacterD20(character, "Spell attack", Number(spellAttack) || 0));
    }
    (character.attacks || []).forEach((attack) => {
      const bonusMatch = String(attack.bonus || "").match(/[+-]?\d+/);
      if (attack.name && bonusMatch) {
        appendRollButton(combatButtons, `${attack.name} to hit`, Number(bonusMatch[0]), () => rollCharacterD20(character, `${attack.name} attack`, Number(bonusMatch[0])));
      }
      const damage = parseDiceExpression(attack.damage);
      if (attack.name && damage) {
        appendRollButton(combatButtons, `${attack.name} damage`, damage.modifier, () => {
          rollDiceFromDiceScreen(damage.count, damage.sides, damage.modifier, {
            name: characterRollName(character),
            characterName: character.name,
            label: `${attack.name} damage`
          });
        }, true, damage.expression);
      }
    });
    const abilityButtons = createDiceRollGroup(container, "Ability checks");
    ABILITIES.forEach((ability) => {
      const modifier = abilityModifier(character.abilities?.[ability]);
      appendRollButton(abilityButtons, ABILITY_LABELS[ability], modifier, () => rollCharacterD20(character, `${ABILITY_LABELS[ability]} check`, modifier));
    });
    const saveButtons = createDiceRollGroup(container, "Saving throws");
    ABILITIES.forEach((ability) => {
      const modifier = characterSaveModifier(character, ability);
      appendRollButton(saveButtons, ABILITY_LABELS[ability], modifier, () => rollCharacterD20(character, `${ABILITY_LABELS[ability]} save`, modifier));
    });
    const skillButtons = createDiceRollGroup(container, "Skills");
    Object.keys(SKILL_ABILITIES).forEach((skill) => {
      const modifier = characterSkillModifier(character, skill);
      appendRollButton(skillButtons, SKILL_LABELS[skill], modifier, () => rollCharacterD20(character, `${SKILL_LABELS[skill]} check`, modifier));
    });
  }
  function renderNpcRollOptions(container, npc) {
    const combatButtons = createDiceRollGroup(container, "Combat");
    appendRollButton(combatButtons, "Initiative", Number(npc.initiativeModifier) || 0, () => rollNpcSheetInitiative(npc));
    const spellAttack = npc.spellcasting?.attackBonus ?? npc.sheet?.spellcasting?.attackBonus ?? npc.sheet?.fields?.["spell-attack"];
    const hasSpellAttack = spellAttack !== "" && spellAttack !== void 0 && spellAttack !== null;
    if (hasSpellAttack) {
      appendRollButton(combatButtons, "Spell attack", Number(spellAttack) || 0, () => rollNpcSheetD20(npc, "Spell attack", Number(spellAttack) || 0));
    }
    (npc.attacks || []).forEach((attack) => {
      const bonusMatch = String(attack.bonus || "").match(/[+-]?\d+/);
      if (attack.name && bonusMatch) {
        const modifier = Number(bonusMatch[0]);
        appendRollButton(combatButtons, `${attack.name} to hit`, modifier, () => rollNpcSheetD20(npc, `${attack.name} attack`, modifier));
      }
      const damage = parseDiceExpression(attack.damage);
      if (attack.name && damage) {
        appendRollButton(combatButtons, `${attack.name} damage`, damage.modifier, () => {
          rollDiceFromDiceScreen(damage.count, damage.sides, damage.modifier, {
            npcId: npc.id,
            label: `${attack.name} damage`
          });
        }, true, damage.expression);
      }
    });
    const spells = normalizeSpellList(npc.spells || npc.sheet?.spells);
    if (spells.length) {
      const spellButtons = createDiceRollGroup(container, "Spells");
      spells.forEach((spell) => {
        if (hasSpellAttack && /\bspell attack\b/i.test(spell.attack || "")) {
          const modifier = Number(spellAttack) || 0;
          appendRollButton(spellButtons, `${spell.name} attack`, modifier, () => rollNpcSheetD20(npc, `${spell.name} spell attack`, modifier));
        }
        const damage = parseDiceExpression(spell.damage || spell.effect || spell.name);
        if (damage) {
          appendRollButton(spellButtons, `${spell.name} damage`, damage.modifier, () => {
            rollDiceFromDiceScreen(damage.count, damage.sides, damage.modifier, {
              npcId: npc.id,
              label: `${spell.name} damage`
            });
          }, true, damage.expression);
        }
      });
      if (!spellButtons.children.length) {
        spellButtons.innerHTML = '<span class="empty-roll-options">No spell attack or damage dice are configured.</span>';
      }
    }
    const abilityButtons = createDiceRollGroup(container, "Ability checks");
    ABILITIES.forEach((ability) => {
      const modifier = abilityModifier(npcAbilityScore(npc, ability));
      appendRollButton(abilityButtons, ABILITY_LABELS[ability], modifier, () => rollNpcSheetD20(npc, `${ABILITY_LABELS[ability]} check`, modifier));
    });
    const saveButtons = createDiceRollGroup(container, "Saving throws");
    ABILITIES.forEach((ability) => {
      const modifier = npcSaveModifier(npc, ability);
      appendRollButton(saveButtons, ABILITY_LABELS[ability], modifier, () => rollNpcSheetD20(npc, `${ABILITY_LABELS[ability]} save`, modifier));
    });
    const skillButtons = createDiceRollGroup(container, "Skills");
    Object.keys(SKILL_ABILITIES).forEach((skill) => {
      const modifier = npcSkillModifier(npc, skill);
      appendRollButton(skillButtons, SKILL_LABELS[skill], modifier, () => rollNpcSheetD20(npc, `${SKILL_LABELS[skill]} check`, modifier));
    });
  }
  function createDiceRollGroup(container, title) {
    const group = document.createElement("section");
    group.className = "roll-group";
    const heading = document.createElement("h4");
    heading.textContent = title;
    const buttons = document.createElement("div");
    buttons.className = "modifier-buttons";
    group.append(heading, buttons);
    container.appendChild(group);
    return buttons;
  }
  function appendRollButton(container, label, modifier, onclick, damage = false, valueLabel = null) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "modifier-roll-btn" + (damage ? " damage" : "");
    button.innerHTML = `${escapeHtml(label)} <strong>${escapeHtml(valueLabel || signed(Number(modifier) || 0))}</strong>`;
    button.onclick = onclick;
    container.appendChild(button);
  }
  function characterRollName(character) {
    return myName === character.name ? character.name : `${myName} as ${character.name}`;
  }
  function rollCharacterD20(character, label, modifier, extra = {}) {
    const mode = extra.mode || consumePendingDiceRollMode();
    rollDice(1, 20, modifier, {
      name: characterRollName(character),
      characterName: character.name,
      label,
      mode,
      ...extra
    });
  }
  function rollCharacterInitiative(character, forcedMode = null) {
    const token = state.tokens.find((entry) => entry.label.toLowerCase() === character.name.toLowerCase());
    rollDice(1, 20, characterInitiativeModifier(character), {
      name: characterRollName(character),
      characterName: character.name,
      label: `${character.name} initiative`,
      mode: forcedMode || consumePendingDiceRollMode(),
      initiativeName: character.name,
      tokenId: token?.id || null
    });
  }
  function rollNpcD20(token, label, modifier, mode = "normal", extra = {}) {
    rollDice(1, 20, modifier, {
      name: `${myName} as ${token.label}`,
      tokenId: token.id,
      label,
      mode,
      ...extra
    });
  }
  function rollNpcInitiative(token, mode = "normal") {
    const modifier = Number(token.initiativeModifier) || 0;
    rollNpcD20(token, `${token.label} initiative`, modifier, mode, {
      initiativeName: token.label
    });
  }
  function rollNpcSheetD20(npc, label, modifier, extra = {}) {
    const mode = extra.mode || consumePendingDiceRollMode();
    rollDice(1, 20, modifier, {
      npcId: npc.id,
      label,
      mode,
      ...extra
    });
  }
  function rollNpcSheetInitiative(npc) {
    const modifier = Number(npc.initiativeModifier) || 0;
    rollNpcSheetD20(npc, `${npc.name} initiative`, modifier, {
      initiativeName: npc.name
    });
  }
  function characterInitiativeModifier(character) {
    const stored = character.initiativeModifier ?? character.fields?.initiative;
    if (stored !== "" && stored !== void 0 && stored !== null) return Number(stored) || 0;
    return abilityModifier(character.abilities?.dex);
  }
  function characterSaveModifier(character, ability) {
    const saved = character.saves?.[ability]?.modifier ?? character.fields?.[`save-${ability}`];
    if (saved !== "" && saved !== void 0 && saved !== null) return Number(saved) || 0;
    return abilityModifier(character.abilities?.[ability]) + (character.saves?.[ability]?.proficient ? proficiencyBonus(character.level) : 0);
  }
  function characterSkillModifier(character, skill) {
    const saved = character.skills?.[skill]?.modifier ?? character.fields?.[`skill-${skill}`];
    if (saved !== "" && saved !== void 0 && saved !== null) return Number(saved) || 0;
    return abilityModifier(character.abilities?.[SKILL_ABILITIES[skill]]) + (character.skills?.[skill]?.proficient ? proficiencyBonus(character.level) : 0);
  }
  function npcAbilityScore(npc, ability) {
    return Number(npc.sheet?.abilities?.[ability] ?? npc.sheet?.fields?.[ability]) || 10;
  }
  function npcSaveModifier(npc, ability) {
    const saved = npc.sheet?.saves?.[ability]?.modifier ?? npc.sheet?.fields?.[`save-${ability}`];
    if (saved !== "" && saved !== void 0 && saved !== null) return Number(saved) || 0;
    return abilityModifier(npcAbilityScore(npc, ability));
  }
  function npcSkillModifier(npc, skill) {
    const saved = npc.sheet?.skills?.[skill]?.modifier ?? npc.sheet?.fields?.[`skill-${skill}`];
    if (saved !== "" && saved !== void 0 && saved !== null) return Number(saved) || 0;
    return abilityModifier(npcAbilityScore(npc, SKILL_ABILITIES[skill]));
  }
  function parseDiceExpression(value) {
    const match = String(value || "").replace(/\s+/g, "").match(/(\d*)d(\d+)([+-]\d+)?/i);
    if (!match) return null;
    const count = Math.max(1, Number(match[1]) || 1);
    const sides = Math.max(2, Number(match[2]) || 20);
    const modifier = Number(match[3]) || 0;
    return { count, sides, modifier, expression: `${count}d${sides}${modifier ? signed(modifier) : ""}` };
  }
  function openCombatManager(name) {
    const character = state?.characters?.[name];
    if (!character?.canManage) return showToast("You can only manage combat for your own character.");
    activeCombatTarget = { type: "character", id: name };
    const overlay = getElementById("combat-overlay");
    overlay.classList.remove("hidden");
    overlay.setAttribute("aria-hidden", "false");
    renderCombatManager();
  }
  function openNpcCombatManager(id) {
    const token = state?.tokens?.find((entry) => entry.id === id && entry.kind === "npc");
    if (myRole !== "dm" || !token) return showToast("Only the DM can manage NPC combat.");
    activeCombatTarget = { type: "npc", id };
    const overlay = getElementById("combat-overlay");
    overlay.classList.remove("hidden");
    overlay.setAttribute("aria-hidden", "false");
    renderCombatManager();
  }
  function closeCombatManager() {
    activeCombatTarget = null;
    const overlay = getElementById("combat-overlay");
    overlay.classList.add("hidden");
    overlay.setAttribute("aria-hidden", "true");
  }
  function combatAction(action, extra = {}) {
    if (!activeCombatTarget) return;
    if (action === "condition:toggle" && typeof extra.condition === "string") applyOptimisticConditionToggle(extra.condition);
    if (activeCombatTarget.type === "npc") socket.emit("token:combat:update", { id: activeCombatTarget.id, action, ...extra });
    else socket.emit("character:combat:update", { name: activeCombatTarget.id, action, ...extra });
  }
  function activeCombatEntity() {
    if (!activeCombatTarget) return null;
    if (activeCombatTarget.type === "npc") {
      const token = state?.tokens?.find((entry) => entry.id === activeCombatTarget.id && entry.kind === "npc");
      return token ? { type: "npc", entity: token } : null;
    }
    const character = state?.characters?.[activeCombatTarget.id];
    return character ? { type: "character", entity: character } : null;
  }
  function applyOptimisticConditionToggle(condition) {
    const target = activeCombatEntity();
    if (!target || !CONDITIONS.includes(condition)) return;
    const nextConditions = combatState.toggleCondition(target.entity, condition);
    if (target.type === "npc") {
      const npc = state?.npcs?.[target.entity.npcId];
      if (npc) combatState.setConditions(npc, nextConditions);
    } else {
      state.tokens.filter((token) => token.characterName === target.entity.name).forEach((token) => combatState.setConditionBadges(token, nextConditions));
    }
    renderCombatManager();
    renderMapTokens();
    renderTokenTray();
    renderCharacters();
    renderPlayerSidebar();
    renderNpcRoster();
    renderDmSidebarSummary();
  }
  function renderCombatManager() {
    const target = activeCombatEntity();
    if (!target) return closeCombatManager();
    const { type, entity } = target;
    const isNpc = type === "npc";
    const name = isNpc ? entity.label : entity.name;
    const combat = entity.combat || {
      conditions: [],
      concentration: false,
      exhaustion: 0,
      deathSaves: {},
      spellSlots: {},
      reactionAvailable: true
    };
    getElementById("combat-kicker").textContent = isNpc ? "NPC combat controls" : "Character combat controls";
    getElementById("combat-title").textContent = name;
    const portrait = getElementById("combat-portrait");
    const portraitUrl = isNpc ? entity.imageUrl : entity.portraitUrl;
    const safePortraitUrl = safeImageUrl(portraitUrl);
    portrait.innerHTML = safePortraitUrl ? `<img src="${escapeAttr(safePortraitUrl)}" alt="">` : isNpc ? "\u{1F98A}" : "\u{1F343}";
    getElementById("combat-hp").textContent = `${Number(entity.hp) || 0} / ${Number(entity.maxHp) || 0}`;
    getElementById("combat-temp-hp").textContent = String(Number(entity.tempHp) || 0);
    getElementById("combat-ac").textContent = String(Number(entity.ac) || 0);
    getElementById("combat-life-status").textContent = combat.dead ? "Dead" : combat.stable ? "Stable" : entity.hp <= 0 ? "Down" : "Ready";
    renderCombatRage(entity, isNpc);
    renderCombatFeatureUses(entity, isNpc);
    renderCombatMovement(entity, isNpc);
    const notes = getElementById("combat-notes");
    notes.classList.toggle("hidden", !isNpc || !entity.notes);
    notes.textContent = isNpc ? entity.notes || "" : "";
    getElementById("combat-death-section").classList.toggle("hidden", isNpc);
    const hasSpellSlots = Object.values(combat.spellSlots || {}).some((slot) => Number(slot.total) > 0);
    getElementById("combat-spell-slots-section").classList.toggle("hidden", isNpc && !hasSpellSlots);
    const preparesSpells = !isNpc && characterPreparationDetails(entity) !== null;
    getElementById("combat-long-rest-btn").textContent = isNpc ? "Restore NPC" : preparesSpells ? "Long rest & prepare spells" : "Complete long rest";
    renderCombatRolls(entity, isNpc);
    renderCombatBonusActions(entity, isNpc);
    renderCombatReactions(entity, isNpc);
    const concentration = getElementById("combat-concentration");
    concentration.checked = !!combat.concentration;
    concentration.disabled = !isNpc && !!combat.rage?.active;
    getElementById("combat-exhaustion").textContent = String(Number(combat.exhaustion) || 0);
    getElementById("combat-death-successes").textContent = `${Number(combat.deathSaves?.successes) || 0} / 3`;
    getElementById("combat-death-failures").textContent = `${Number(combat.deathSaves?.failures) || 0} / 3`;
    const conditions = getElementById("combat-conditions");
    conditions.innerHTML = "";
    CONDITIONS.forEach((condition) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "condition-chip" + ((combat.conditions || []).includes(condition) ? " active" : "");
      button.textContent = condition;
      button.onclick = () => combatAction("condition:toggle", { condition });
      conditions.appendChild(button);
    });
    const slots = getElementById("combat-spell-slots");
    slots.innerHTML = "";
    Object.entries(combat.spellSlots || {}).filter(([, slot]) => Number(slot.total) > 0).forEach(([level, slot]) => {
      const row = document.createElement("div");
      row.className = "combat-slot-row";
      const total = Number(slot.total) || 0;
      const used = Math.max(0, Math.min(total, Number(slot.used) || 0));
      const available = total - used;
      row.innerHTML = `
      <span class="slot-level">Level ${level}</span>
      <button class="counter-btn deduct-slot" type="button" title="Deduct one available slot" ${available <= 0 ? "disabled" : ""}>\u2212</button>
      <strong>${available} / ${total} available</strong>
      <button class="counter-btn restore-slot" type="button" title="Restore one available slot" ${available >= total ? "disabled" : ""}>+</button>
    `;
      row.querySelector(".deduct-slot").onclick = () => combatAction("spellSlot", { level: Number(level), delta: 1 });
      row.querySelector(".restore-slot").onclick = () => combatAction("spellSlot", { level: Number(level), delta: -1 });
      slots.appendChild(row);
    });
    if (!slots.children.length) slots.innerHTML = '<p class="empty-roll-options">No spell slots are configured on this sheet.</p>';
    const check = isNpc ? null : pendingConcentrationChecks.get(entity.name);
    const checkButton = getElementById("combat-concentration-roll");
    checkButton.classList.toggle("hidden", !check);
    if (check) checkButton.textContent = `Roll Constitution save \xB7 DC ${check.dc}`;
  }
  function renderCombatMovement(entity, isNpc = false) {
    const container = getElementById("combat-movement");
    if (!container) return;
    const fields = isNpc ? entity.sheet?.fields || {} : entity.fields || {};
    const speed = entity.speed || fields.speed || entity.sheet?.speed || "";
    const movementSources = [
      fields["racial-traits"],
      fields.feats,
      fields.features,
      entity.racialTraits,
      entity.feats,
      entity.features
    ];
    const movementPattern = /\b(speed|movement|move|glide|flying|flight|fly|burrow|climb|swim|jump|leap|terrain|dash|teleport)\b/i;
    const abilities = [...new Set(movementSources.flatMap((value) => String(value || "").split(/\n|;/)).map((value) => value.trim()).filter((value) => value && movementPattern.test(value)))];
    container.innerHTML = "";
    if (speed) {
      const speedValue = document.createElement("strong");
      speedValue.className = "combat-movement-speed";
      speedValue.textContent = `Speed ${speed}`;
      container.appendChild(speedValue);
    }
    abilities.forEach((ability) => {
      const detail = document.createElement("span");
      detail.className = "combat-movement-ability";
      detail.textContent = ability;
      container.appendChild(detail);
    });
    if (!container.children.length) container.innerHTML = '<p class="empty-roll-options">No movement details are listed on the sheet.</p>';
  }
  function barbarianClass(character) {
    return String(character?.charClass || character?.fields?.class || "").trim().toLowerCase() === "barbarian";
  }
  function barbarianRageMaxUses(level) {
    const value = Number(level) || 1;
    if (value >= 17) return 6;
    if (value >= 12) return 5;
    if (value >= 6) return 4;
    if (value >= 3) return 3;
    return 2;
  }
  function barbarianRageDamageBonus(level) {
    const value = Number(level) || 1;
    return value >= 16 ? 4 : value >= 9 ? 3 : 2;
  }
  function characterWearsHeavyArmor(character) {
    return String(character.fields?.["ac-method"] || "").toLowerCase() === "heavy";
  }
  function renderCombatRage(character, isNpc = false) {
    const section = getElementById("combat-rage-section");
    if (!section) return;
    const available = !isNpc && barbarianClass(character);
    section.classList.toggle("hidden", !available);
    if (!available) return;
    const rage = character.combat?.rage || {};
    const active = !!rage.active;
    const maxUses = barbarianRageMaxUses(character.level || character.fields?.level);
    const used = Math.min(maxUses, Math.max(0, Number(rage.used) || 0));
    const remaining = maxUses - used;
    const stateLabel = getElementById("combat-rage-state");
    const usesLabel = getElementById("combat-rage-uses");
    const toggle = getElementById("combat-rage-toggle");
    const note = getElementById("combat-rage-note");
    stateLabel.textContent = active ? "Active" : "Inactive";
    stateLabel.classList.toggle("active", active);
    usesLabel.textContent = `${remaining} / ${maxUses} uses remaining`;
    toggle.textContent = active ? "End rage" : "Enter rage";
    toggle.disabled = !active && (remaining <= 0 || characterWearsHeavyArmor(character));
    note.textContent = characterWearsHeavyArmor(character) ? "Rage benefits are unavailable while wearing heavy armor." : active ? `Strength checks and saves have advantage, melee Strength attacks deal +${barbarianRageDamageBonus(character.level)} damage, and bludgeoning, piercing, and slashing damage is resisted.` : "Rage lasts until you end it manually or it ends under the normal rules.";
    toggle.onclick = () => combatAction("rage:toggle", { active: !active });
  }
  function renderCombatFeatureUses(character, isNpc = false) {
    const section = getElementById("combat-feature-uses-section");
    const container = getElementById("combat-feature-uses");
    if (!section || !container) return;
    const features = isNpc ? character.combat?.featureUses || [] : character.combat?.featureUses || [];
    section.classList.toggle("hidden", !features.length);
    container.innerHTML = "";
    features.forEach((feature) => {
      const row = document.createElement("div");
      row.className = "combat-feature-use";
      const name = document.createElement("strong");
      name.textContent = feature.name;
      const reset = document.createElement("span");
      reset.textContent = feature.reset === "short-rest" ? "Short rest" : feature.reset === "manual" ? "Manual" : "Long rest";
      const controls = document.createElement("div");
      const spend = document.createElement("button");
      spend.type = "button";
      spend.className = "counter-btn";
      spend.textContent = "\u2212";
      spend.disabled = feature.remaining <= 0;
      spend.onclick = () => combatAction("featureUse", { featureId: feature.id, delta: -1 });
      const count = document.createElement("strong");
      count.textContent = `${feature.remaining}/${feature.max}`;
      const restore = document.createElement("button");
      restore.type = "button";
      restore.className = "counter-btn";
      restore.textContent = "+";
      restore.disabled = feature.remaining >= feature.max;
      restore.onclick = () => combatAction("featureUse", { featureId: feature.id, delta: 1 });
      controls.append(spend, count, restore);
      row.append(name, reset, controls);
      container.appendChild(row);
    });
  }
  function renderCombatRolls(character, isNpc = false) {
    const mode = () => getElementById("combat-roll-mode").value;
    const initiativeButton = getElementById("combat-initiative-roll");
    const initiativeModifier = isNpc ? Number(character.initiativeModifier) || 0 : characterInitiativeModifier(character);
    initiativeButton.textContent = `Initiative ${signed(initiativeModifier)}`;
    initiativeButton.onclick = () => isNpc ? rollNpcInitiative(character, mode()) : rollCharacterInitiative(character, mode());
    const spellAttackValue = character.spellcasting?.attackBonus ?? character.fields?.["spell-attack"];
    const hasSpellAttack = spellAttackValue !== "" && spellAttackValue !== void 0 && spellAttackValue !== null;
    const spellAttackButton = getElementById("combat-spell-attack-roll");
    const rageActive = !isNpc && barbarianClass(character) && character.combat?.rage?.active && !characterWearsHeavyArmor(character);
    spellAttackButton.classList.toggle("hidden", !hasSpellAttack || rageActive);
    if (hasSpellAttack) {
      const spellModifier = Number(spellAttackValue) || 0;
      spellAttackButton.textContent = `Spell attack ${signed(spellModifier)}`;
      spellAttackButton.onclick = () => {
        if (isNpc) rollNpcD20(character, "Spell attack", spellModifier, mode());
        else rollCharacterD20(character, "Spell attack", spellModifier, { mode: mode(), spell: true });
      };
    }
    const spellDcValue = character.spellcasting?.saveDc ?? character.fields?.["spell-dc"];
    const spellDc = getElementById("combat-spell-dc");
    const hasSpellDc = spellDcValue !== "" && spellDcValue !== void 0 && spellDcValue !== null;
    spellDc.classList.toggle("hidden", !hasSpellDc || rageActive);
    if (hasSpellDc) spellDc.textContent = `Spell save DC ${Number(spellDcValue) || 0}`;
    const strengthCheck = getElementById("combat-strength-check");
    const strengthSave = getElementById("combat-strength-save");
    const showRageRolls = rageActive;
    strengthCheck.classList.toggle("hidden", !showRageRolls);
    strengthSave.classList.toggle("hidden", !showRageRolls);
    if (showRageRolls) {
      const strengthModifier = abilityModifier(character.abilities?.str ?? character.fields?.str);
      strengthCheck.textContent = `Strength check ${signed(strengthModifier)} \xB7 Rage advantage`;
      strengthSave.textContent = `Strength save ${signed(characterSaveModifier(character, "str"))} \xB7 Rage advantage`;
      strengthCheck.onclick = () => rollCharacterD20(character, "Strength check", strengthModifier, { mode: "advantage" });
      strengthSave.onclick = () => rollCharacterD20(character, "Strength save", characterSaveModifier(character, "str"), { mode: "advantage" });
    }
    const attacks = getElementById("combat-attacks");
    attacks.innerHTML = "";
    const rageBonus = rageActive ? barbarianRageDamageBonus(character.level) : 0;
    const rageAttackMode = mode() === "disadvantage" ? "normal" : rageActive ? "advantage" : mode();
    const rageAttackLabel = rageActive ? " \xB7 Rage advantage" : "";
    (character.attacks || []).filter((attack) => attack.name).forEach((attack) => {
      const row = document.createElement("div");
      row.className = "combat-roll-row";
      const name = document.createElement("span");
      name.className = "combat-roll-name";
      name.textContent = attack.name;
      if (attack.details) name.title = attack.details;
      row.appendChild(name);
      const bonusMatch = String(attack.bonus || "").match(/[+-]?\d+/);
      if (bonusMatch) {
        const modifier = Number(bonusMatch[0]);
        const rageEligible = rageActive && isRageMeleeStrengthAttack(attack);
        row.appendChild(makeCombatRollButton(`Hit ${signed(modifier)}${rageEligible ? rageAttackLabel : ""}`, () => {
          if (isNpc) rollNpcD20(character, `${attack.name} attack`, modifier, mode());
          else rollCharacterD20(character, `${attack.name} attack`, modifier, { mode: rageEligible ? rageAttackMode : mode() });
        }));
      }
      const damage = parseDiceExpression(attack.damage);
      if (damage) {
        const rageEligible = rageActive && isRageMeleeStrengthAttack(attack);
        const damageModifier = damage.modifier + (rageEligible ? rageBonus : 0);
        const damageLabel = formatDiceExpression(damage.count, damage.sides, damageModifier);
        row.appendChild(makeCombatRollButton(damageLabel, () => rollDice(damage.count, damage.sides, damageModifier, {
          characterName: isNpc ? null : character.name,
          tokenId: isNpc ? character.id : null,
          label: `${attack.name} damage`
        }), true));
      }
      attacks.appendChild(row);
    });
    if (!attacks.children.length) attacks.innerHTML = '<p class="empty-roll-options">No attacks are configured.</p>';
    const spells = getElementById("combat-spells");
    spells.innerHTML = "";
    if (rageActive) {
      spells.innerHTML = '<p class="empty-roll-options">Spells cannot be cast while raging.</p>';
      return;
    }
    (isNpc ? normalizeSpellList(character.spells) : characterSpellEntries(character)).forEach((spell) => {
      const row = document.createElement("div");
      row.className = "combat-roll-row combat-spell-card";
      const info = document.createElement("div");
      info.className = "combat-spell-info";
      const heading = document.createElement("div");
      heading.className = "combat-spell-heading";
      const name = document.createElement("span");
      name.className = "combat-roll-name";
      name.textContent = spell.name;
      const level = document.createElement("small");
      level.textContent = [spell.level === 0 ? "Cantrip" : `Level ${spell.level}`, spell.school, spell.source].filter(Boolean).join(" \xB7 ");
      heading.append(name, level);
      info.appendChild(heading);
      const metadata = [
        spell.castingTime ? `Cast: ${spell.castingTime}` : "",
        spell.range ? `Range: ${spell.range}` : "",
        spell.duration ? `Duration: ${spell.duration}` : "",
        spell.attack && !/^none$/i.test(spell.attack) ? `Attack/save: ${spell.attack}` : "",
        spell.damage ? `Damage: ${spell.damage}` : ""
      ].filter(Boolean);
      if (metadata.length) {
        const meta = document.createElement("div");
        meta.className = "combat-spell-meta";
        metadata.forEach((value) => {
          const detail = document.createElement("span");
          detail.textContent = value;
          meta.appendChild(detail);
        });
        info.appendChild(meta);
      }
      if (spell.effect) {
        const effect = document.createElement("p");
        effect.className = "combat-spell-effect";
        effect.textContent = spell.effect;
        info.appendChild(effect);
      }
      row.appendChild(info);
      const actions = document.createElement("div");
      actions.className = "combat-spell-actions";
      if (hasSpellAttack && /\bspell attack\b/i.test(spell.attack)) {
        const modifier = Number(spellAttackValue) || 0;
        actions.appendChild(makeCombatRollButton(`Attack ${signed(modifier)}`, () => {
          if (isNpc) rollNpcD20(character, `${spell.name} spell attack`, modifier, mode());
          else rollCharacterD20(character, `${spell.name} spell attack`, modifier, { mode: mode(), spell: true });
        }));
      }
      const damage = parseDiceExpression(spell.damage || spell.effect || spell.name);
      if (damage) {
        actions.appendChild(makeCombatRollButton(`Roll ${damage.expression}`, () => rollDice(damage.count, damage.sides, damage.modifier, {
          characterName: isNpc ? null : character.name,
          tokenId: isNpc ? character.id : null,
          label: `${spell.name} damage`,
          spell: true
        }), true));
      }
      if (actions.children.length) row.appendChild(actions);
      spells.appendChild(row);
    });
    if (!spells.children.length) spells.innerHTML = '<p class="empty-roll-options">No spells are listed on the sheet.</p>';
  }
  function isRageMeleeStrengthAttack(attack) {
    const details = String(attack.details || "").toLowerCase();
    if (/ranged weapon attack|ranged attack|ammunition|range\s+\d|\d+\/\d+\s*ft/.test(details)) return false;
    if (/using dexterity|dexterity-based|finesse/.test(details)) return false;
    return /melee weapon attack|melee attack|reach \d|strength/.test(details) || !details;
  }
  function formatDiceExpression(count, sides, modifier) {
    return `${count}d${sides}${modifier ? modifier > 0 ? `+${modifier}` : modifier : ""}`;
  }
  function renderCombatBonusActions(character, isNpc = false) {
    const copy = getElementById("combat-bonus-actions-copy");
    if (!copy) return;
    const bonusActions = isNpc ? character.sheet?.fields?.["bonus-actions"] || "" : character.fields?.["bonus-actions"] || "";
    copy.textContent = String(bonusActions || "").trim() || "No bonus actions are configured on this sheet.";
    copy.classList.toggle("empty", !String(bonusActions || "").trim());
  }
  function renderCombatReactions(character, isNpc = false) {
    const section = getElementById("combat-reactions-section");
    const container = getElementById("combat-reactions");
    const stateLabel = getElementById("combat-reaction-state");
    const refreshButton = getElementById("combat-reaction-refresh-btn");
    if (!section || !container || !stateLabel || !refreshButton) return;
    const reactions = normalizeReactionList(
      isNpc ? character.reactions || state?.npcs?.[character.npcId]?.reactions : character.reactions
    );
    const available = character.combat?.reactionAvailable !== false;
    stateLabel.textContent = available ? "Available" : "Spent this turn";
    stateLabel.classList.toggle("spent", !available);
    refreshButton.disabled = available;
    refreshButton.textContent = available ? "Reaction ready" : "Refresh reaction";
    container.innerHTML = "";
    if (!reactions.length) {
      container.innerHTML = '<p class="empty-roll-options">No reactions are configured. Add them from the character sheet.</p>';
      return;
    }
    reactions.forEach((reaction) => {
      const card = document.createElement("article");
      card.className = "combat-reaction-card";
      const heading = document.createElement("div");
      heading.className = "combat-reaction-heading";
      const title = document.createElement("h4");
      title.textContent = reaction.name;
      heading.appendChild(title);
      const meta = [reaction.requirement, reaction.resource, reaction.source].filter(Boolean);
      if (meta.length) {
        const metaLine = document.createElement("div");
        metaLine.className = "combat-reaction-meta";
        metaLine.textContent = meta.join(" \xB7 ");
        heading.appendChild(metaLine);
      }
      card.appendChild(heading);
      if (reaction.trigger) {
        const trigger = document.createElement("p");
        trigger.className = "combat-reaction-copy";
        trigger.innerHTML = "<strong>Trigger:</strong> ";
        trigger.append(document.createTextNode(reaction.trigger));
        card.appendChild(trigger);
      }
      if (reaction.effect) {
        const effect = document.createElement("p");
        effect.className = "combat-reaction-copy";
        effect.innerHTML = "<strong>Response:</strong> ";
        effect.append(document.createTextNode(reaction.effect));
        card.appendChild(effect);
      }
      const actions = document.createElement("div");
      actions.className = "combat-reaction-actions";
      const useButton = document.createElement("button");
      useButton.type = "button";
      useButton.className = "btn-primary";
      useButton.textContent = available ? "Use reaction" : "Reaction spent";
      useButton.disabled = !available;
      useButton.onclick = () => combatAction("reaction:use", { reactionId: reaction.id });
      actions.appendChild(useButton);
      card.appendChild(actions);
      container.appendChild(card);
    });
  }
  function makeCombatRollButton(label, onclick, damage = false) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `combat-roll-button${damage ? " damage" : ""}`;
    button.textContent = label;
    button.onclick = onclick;
    return button;
  }
  function characterKnownSpellEntries(character) {
    const structured = normalizeSpellList(character.fields?.["spell-list"]);
    if (structured.length) {
      return structured.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
    }
    const entries = [];
    for (let level = 0; level <= 9; level += 1) {
      const text = String(character.fields?.[`spells-${level}`] || "").trim();
      if (!text) continue;
      text.split(/\n|;/).flatMap((line) => {
        const trimmed = line.trim();
        return trimmed.includes(",") && !/\d+d\d+/i.test(trimmed) ? trimmed.split(",") : [trimmed];
      }).map((name) => name.trim()).filter(Boolean).forEach((name) => {
        const spell = normalizeSpell({ level, name }, entries.length);
        if (spell) entries.push(spell);
      });
    }
    return entries;
  }
  function characterPreparationDetails(character) {
    if (!character) return null;
    const fields = character.fields || {};
    const className = character.charClass || fields.class || "";
    const subclass = character.subclass || fields.subclass || "";
    const level = character.level || fields.level || 1;
    const requestedAbility = characterRules.spellcastingAbilityFor(className, subclass);
    const ability = typeof requestedAbility === "string" && isAbilityKey(requestedAbility) ? requestedAbility : null;
    const abilityScore = ability ? character.abilities?.[ability] ?? fields[ability] ?? 10 : 10;
    const limit = characterRules.preparedSpellCount(className, level, abilityScore);
    if (limit === null) return null;
    const maximumSpellLevel = characterRules.maximumSpellLevelFor(className, subclass, level);
    const available = characterKnownSpellEntries(character).filter((spell) => spell.level > 0 && spell.level <= maximumSpellLevel).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
    const alwaysPrepared = available.filter((spell) => spell.alwaysPrepared);
    const selectable = available.filter((spell) => !spell.alwaysPrepared);
    return {
      className: characterRules.canonicalClass(className) || className,
      maximumSpellLevel,
      limit,
      available,
      alwaysPrepared,
      selectable,
      target: Math.min(limit, selectable.length)
    };
  }
  function characterSpellEntries(character) {
    const known = characterKnownSpellEntries(character);
    const preparation = characterPreparationDetails(character);
    if (!preparation) return known;
    const hasSavedPreparation = preparation.available.some((spell) => spell.alwaysPrepared || typeof spell.prepared === "boolean");
    if (!hasSavedPreparation) return known;
    return known.filter((spell) => spell.level === 0 || spell.level <= preparation.maximumSpellLevel && (spell.alwaysPrepared || spell.prepared === true));
  }
  function closeSpellPreparation() {
    pendingSpellPreparation = null;
    const overlay = getElementById("spell-preparation-overlay");
    overlay.classList.add("hidden");
    overlay.setAttribute("aria-hidden", "true");
  }
  function updateSpellPreparationCount() {
    if (!pendingSpellPreparation) return;
    const { selected, target, alwaysPrepared } = pendingSpellPreparation;
    const valid = selected.size === target;
    const count = getElementById("spell-preparation-count");
    count.textContent = `${selected.size} / ${target} selected${alwaysPrepared.length ? ` \xB7 ${alwaysPrepared.length} always prepared` : ""}`;
    count.classList.toggle("invalid", !valid);
    getElementById("spell-preparation-complete-btn").disabled = !valid;
  }
  function renderSpellPreparationList() {
    if (!pendingSpellPreparation) return;
    const container = getElementById("spell-preparation-list");
    const query = getElementById("spell-preparation-search").value.trim().toLowerCase();
    const visible = pendingSpellPreparation.available.filter((spell) => !query || [spell.name, spell.school, spell.source].some((value) => String(value || "").toLowerCase().includes(query)));
    container.innerHTML = "";
    if (!visible.length) {
      container.innerHTML = `<p class="spell-preparation-empty">${query ? "No available spells match that search." : "No leveled spells on this sheet are available at the character\u2019s current level."}</p>`;
      updateSpellPreparationCount();
      return;
    }
    const byLevel = /* @__PURE__ */ new Map();
    visible.forEach((spell) => {
      if (!byLevel.has(spell.level)) byLevel.set(spell.level, []);
      byLevel.get(spell.level).push(spell);
    });
    [...byLevel.entries()].forEach(([level, spells]) => {
      const group = document.createElement("section");
      group.className = "spell-preparation-level";
      const title = document.createElement("h3");
      title.textContent = `Level ${level}`;
      const options = document.createElement("div");
      options.className = "spell-preparation-options";
      spells.forEach((spell) => {
        const option = document.createElement("label");
        option.className = `spell-preparation-option${spell.alwaysPrepared ? " always" : ""}`;
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = spell.alwaysPrepared || pendingSpellPreparation.selected.has(spell.id);
        checkbox.disabled = spell.alwaysPrepared;
        checkbox.setAttribute("aria-label", spell.alwaysPrepared ? `${spell.name}, always prepared` : `Prepare ${spell.name}`);
        checkbox.onchange = () => {
          if (checkbox.checked && pendingSpellPreparation.selected.size >= pendingSpellPreparation.target) {
            checkbox.checked = false;
            showToast(`You can prepare ${pendingSpellPreparation.target} spell${pendingSpellPreparation.target === 1 ? "" : "s"}.`);
            return;
          }
          if (checkbox.checked) pendingSpellPreparation.selected.add(spell.id);
          else pendingSpellPreparation.selected.delete(spell.id);
          updateSpellPreparationCount();
        };
        const copy = document.createElement("span");
        copy.className = "spell-preparation-option-copy";
        const name = document.createElement("strong");
        name.textContent = spell.name;
        const details = document.createElement("small");
        details.textContent = spell.alwaysPrepared ? ["Always prepared", spell.school, spell.source].filter(Boolean).join(" \xB7 ") : [spell.school, spell.source].filter(Boolean).join(" \xB7 ");
        copy.append(name);
        if (details.textContent) copy.append(details);
        option.append(checkbox, copy);
        options.appendChild(option);
      });
      group.append(title, options);
      container.appendChild(group);
    });
    updateSpellPreparationCount();
  }
  function openSpellPreparation(character, preparation = characterPreparationDetails(character)) {
    if (!preparation) return false;
    const current = preparation.selectable.filter((spell) => spell.prepared === true).map((spell) => spell.id);
    const hasSavedPreparation = preparation.selectable.some((spell) => typeof spell.prepared === "boolean");
    const selected = new Set(current.slice(0, preparation.target));
    if (!hasSavedPreparation && preparation.selectable.length <= preparation.target) {
      preparation.selectable.forEach((spell) => selected.add(spell.id));
    }
    pendingSpellPreparation = { characterName: character.name, ...preparation, selected };
    getElementById("spell-preparation-title").textContent = `Prepare ${character.name}\u2019s spells`;
    getElementById("spell-preparation-intro").textContent = `${preparation.className} level ${character.level || character.fields?.level || 1} can prepare ${preparation.limit} spell${preparation.limit === 1 ? "" : "s"} of level ${preparation.maximumSpellLevel} or lower. Choose ${preparation.target} from the spells currently on the sheet.`;
    getElementById("spell-preparation-note").textContent = preparation.alwaysPrepared.length ? "Cantrips and always-prepared spells remain available without using this limit." : "Cantrips are always available and do not need to be prepared.";
    getElementById("spell-preparation-search").value = "";
    const overlay = getElementById("spell-preparation-overlay");
    overlay.classList.remove("hidden");
    overlay.setAttribute("aria-hidden", "false");
    renderSpellPreparationList();
    getElementById("spell-preparation-search").focus();
    return true;
  }
  getElementById("combat-close-btn").onclick = closeCombatManager;
  getElementById("combat-overlay").addEventListener("mousedown", (event) => {
    if (event.target instanceof Element && event.target.id === "combat-overlay") closeCombatManager();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (pendingSpellPreparation) closeSpellPreparation();
    else if (activeCombatTarget) closeCombatManager();
  });
  getElementById("combat-damage-btn").onclick = () => combatAction("damage", {
    amount: Number(getElementById("combat-amount").value) || 0,
    damageType: getElementById("combat-damage-type").value
  });
  getElementById("combat-heal-btn").onclick = () => combatAction("heal", { amount: Number(getElementById("combat-amount").value) || 0 });
  getElementById("combat-temp-btn").onclick = () => combatAction("tempHp", { amount: Number(getElementById("combat-amount").value) || 0 });
  getElementById("combat-concentration").onchange = (event) => {
    if (event.target instanceof HTMLInputElement) combatAction("concentration:set", { value: event.target.checked });
  };
  document.querySelectorAll("[data-combat-action]").forEach((button) => {
    button.onclick = () => {
      const actions = {
        "exhaustion-down": ["exhaustion", { delta: -1 }],
        "exhaustion-up": ["exhaustion", { delta: 1 }],
        "success-down": ["deathSave", { kind: "successes", delta: -1 }],
        "success-up": ["deathSave", { kind: "successes", delta: 1 }],
        "failure-down": ["deathSave", { kind: "failures", delta: -1 }],
        "failure-up": ["deathSave", { kind: "failures", delta: 1 }]
      };
      const actionEntry = button.dataset.combatAction ? actions[button.dataset.combatAction] : void 0;
      if (!actionEntry) return;
      const [action, extra] = actionEntry;
      combatAction(action, extra);
    };
  });
  getElementById("combat-restore-slots-btn").onclick = () => combatAction("restoreAllSlots");
  getElementById("combat-reaction-refresh-btn").onclick = () => combatAction("reaction:refresh");
  getElementById("combat-long-rest-btn").onclick = () => {
    const target = activeCombatEntity();
    if (!target) return;
    const name = target.type === "npc" ? target.entity.label : target.entity.name;
    if (target.type === "npc") {
      if (confirm(`Restore ${name} to full HP?`)) combatAction("longRest");
      return;
    }
    const preparation = characterPreparationDetails(target.entity);
    if (preparation?.available.length) {
      openSpellPreparation(target.entity, preparation);
      return;
    }
    if (confirm(`Give ${name} a long rest? This restores HP and all spell slots.`)) combatAction("longRest");
  };
  getElementById("spell-preparation-close-btn").onclick = closeSpellPreparation;
  getElementById("spell-preparation-overlay").addEventListener("mousedown", (event) => {
    if (event.target instanceof Element && event.target.id === "spell-preparation-overlay") closeSpellPreparation();
  });
  getElementById("spell-preparation-search").addEventListener("input", renderSpellPreparationList);
  getElementById("spell-preparation-complete-btn").onclick = () => {
    if (!pendingSpellPreparation || pendingSpellPreparation.selected.size !== pendingSpellPreparation.target) return;
    const characterName = pendingSpellPreparation.characterName;
    const preparedSpellIds = [...pendingSpellPreparation.selected];
    closeSpellPreparation();
    socket.emit("character:combat:update", { name: characterName, action: "longRest", preparedSpellIds });
  };
  getElementById("combat-concentration-roll").onclick = () => {
    if (activeCombatTarget?.type !== "character") return;
    const character = state?.characters?.[activeCombatTarget.id];
    const check = pendingConcentrationChecks.get(activeCombatTarget.id);
    if (!character || !check) return;
    rollCharacterD20(character, `Concentration save (DC ${check.dc})`, characterSaveModifier(character, "con"), {
      targetDc: check.dc,
      concentrationFor: character.name,
      mode: "normal"
    });
  };
  getRequiredButton("init-add-btn").onclick = () => {
    const nameInput2 = getRequiredInput("init-name");
    const valueInput = getRequiredInput("init-value");
    const name = nameInput2.value.trim();
    const value = Number(valueInput.value);
    if (!name || !Number.isFinite(value)) return showToast("Add a name and initiative value.");
    const token = state.tokens.find((entry) => entry.label.toLowerCase() === name.toLowerCase());
    socket.emit("initiative:add", { name, value, tokenId: token?.id || null });
    nameInput2.value = "";
    valueInput.value = "";
  };
  getRequiredButton("init-next-btn").onclick = () => socket.emit("initiative:next");
  getRequiredButton("init-reset-btn").onclick = () => {
    if (confirm("Clear the turn order and return to round 1?")) socket.emit("initiative:reset");
  };
  function currentInitiativeEntry() {
    const initiative = state?.initiative;
    if (!initiative || initiative.currentIndex < 0) return null;
    return initiative.entries[initiative.currentIndex] || null;
  }
  function renderInitiative() {
    if (!state) return;
    const initiative = state.initiative || { entries: [], round: 1, currentIndex: -1 };
    getRequiredElement("#init-round").textContent = String(initiative.round || 1);
    getRequiredElement("#initiative-count").textContent = String(initiative.entries.length);
    const list = getRequiredElement("#initiative-list");
    list.innerHTML = "";
    if (!initiative.entries.length) {
      const empty = document.createElement("p");
      empty.className = "empty-roll-options";
      empty.textContent = "No combatants yet. Roll initiative from the Dice tab or add one here.";
      list.appendChild(empty);
    }
    initiative.entries.forEach((entry, index) => {
      const row = document.createElement("div");
      row.className = "initiative-item" + (index === initiative.currentIndex ? " current-turn" : "");
      row.dataset.initiativeId = entry.id;
      if (myRole === "dm") {
        const dragHandle = document.createElement("span");
        dragHandle.className = "initiative-drag-handle";
        dragHandle.textContent = "\u22EE\u22EE";
        dragHandle.title = "Drag to reorder";
        dragHandle.draggable = true;
        dragHandle.ondragstart = (event) => {
          draggedInitiativeId = entry.id;
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", entry.id);
          row.classList.add("dragging");
        };
        dragHandle.ondragend = () => {
          draggedInitiativeId = null;
          document.querySelectorAll(".initiative-item").forEach((item) => item.classList.remove("dragging", "drag-over"));
        };
        row.appendChild(dragHandle);
      }
      const value = document.createElement(myRole === "dm" ? "input" : "div");
      value.className = "init-value" + (myRole === "dm" ? " init-value-edit" : "");
      if (value instanceof HTMLInputElement) {
        value.type = "number";
        value.value = String(entry.value);
        value.title = `Edit ${entry.name}'s initiative`;
        value.onchange = () => socket.emit("initiative:edit", { id: entry.id, value: Number(value.value) });
      } else {
        value.textContent = String(entry.value);
      }
      const name = document.createElement("div");
      name.className = "init-name";
      name.textContent = entry.name;
      if (index === initiative.currentIndex) {
        const meta = document.createElement("span");
        meta.className = "init-meta";
        meta.textContent = "Current turn";
        name.appendChild(meta);
      }
      row.append(value, name);
      const character = state.characters[entry.name];
      const npcToken = entry.tokenId ? state.tokens.find((token) => token.id === entry.tokenId && token.kind === "npc") : null;
      if (character?.canManage || myRole === "dm" && npcToken) {
        const combatButton = document.createElement("button");
        combatButton.type = "button";
        combatButton.className = "initiative-combat-btn";
        combatButton.textContent = "\u2694";
        combatButton.title = `Open combat controls for ${entry.name}`;
        combatButton.onclick = () => npcToken ? openNpcCombatManager(npcToken.id) : openCombatManager(entry.name);
        row.appendChild(combatButton);
      }
      if (myRole === "dm") {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "del";
        remove.textContent = "\xD7";
        remove.title = `Remove ${entry.name}`;
        remove.onclick = () => socket.emit("initiative:remove", { id: entry.id });
        row.appendChild(remove);
        row.ondragover = (event) => {
          if (!draggedInitiativeId || draggedInitiativeId === entry.id) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          row.classList.add("drag-over");
        };
        row.ondragleave = () => row.classList.remove("drag-over");
        row.ondrop = (event) => {
          event.preventDefault();
          const draggedId = draggedInitiativeId || event.dataTransfer.getData("text/plain");
          row.classList.remove("drag-over");
          if (!draggedId || draggedId === entry.id) return;
          const orderedIds = initiative.entries.map((item) => item.id).filter((id) => id !== draggedId);
          const targetIndex = orderedIds.indexOf(entry.id);
          const rect = row.getBoundingClientRect();
          const insertAfter = event.clientY > rect.top + rect.height / 2;
          orderedIds.splice(Math.max(0, targetIndex + (insertAfter ? 1 : 0)), 0, draggedId);
          socket.emit("initiative:reorder", { orderedIds });
        };
      }
      list.appendChild(row);
    });
    renderInitiativeQuickAdd();
  }
  function renderInitiativeQuickAdd() {
    const container = getRequiredElement("#init-quick-add");
    container.innerHTML = "";
    if (myRole !== "dm") return;
    const label = document.createElement("span");
    label.className = "quick-add-label";
    label.textContent = "Roll initiative:";
    container.appendChild(label);
    Object.values(state.characters).forEach((character) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn-ghost quick-add-chip";
      button.textContent = `\u{1F3B2} ${character.name}`;
      button.onclick = () => rollCharacterInitiative(character, "normal");
      container.appendChild(button);
    });
    state.tokens.filter((token) => token.kind !== "item" && !state.characters[token.label]).forEach((token) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn-ghost quick-add-chip";
      button.textContent = token.label;
      button.onclick = () => {
        if (token.kind === "npc") rollNpcInitiative(token, "normal");
        else {
          getRequiredInput("init-name").value = token.label;
          getRequiredInput("init-value").focus();
        }
      };
      container.appendChild(button);
    });
  }
  function signed(value) {
    const number = Number(value) || 0;
    return number >= 0 ? `+${number}` : String(number);
  }
  function initializeSmoothDetails(duration = 360) {
    document.querySelectorAll("details").forEach((detailsElement) => {
      const details = detailsElement;
      const summary = details.querySelector(":scope > summary");
      if (!summary || details.dataset.smoothDetailsInitialized === "true") return;
      details.dataset.smoothDetailsInitialized = "true";
      details.style.overflow = "hidden";
      summary.addEventListener("click", (event) => {
        event.preventDefault();
        if (details.dataset.smoothAnimating === "true") return;
        const summaryHeight = summary.getBoundingClientRect().height + parseFloat(getComputedStyle(details).paddingTop || "0") + parseFloat(getComputedStyle(details).paddingBottom || "0");
        if (details.open) {
          details.dataset.smoothAnimating = "true";
          details.style.height = `${details.getBoundingClientRect().height}px`;
          details.style.transition = `height ${duration}ms cubic-bezier(.22, 1, .36, 1)`;
          requestAnimationFrame(() => {
            details.style.height = `${summaryHeight}px`;
          });
          window.setTimeout(() => {
            details.open = false;
            details.style.height = "";
            details.style.transition = "";
            details.dataset.smoothAnimating = "false";
          }, duration);
        } else {
          details.open = true;
          details.dataset.smoothAnimating = "true";
          const targetHeight = details.getBoundingClientRect().height;
          details.style.height = `${summaryHeight}px`;
          details.style.transition = `height ${duration}ms cubic-bezier(.22, 1, .36, 1)`;
          requestAnimationFrame(() => {
            details.style.height = `${targetHeight}px`;
          });
          window.setTimeout(() => {
            details.style.height = "";
            details.style.transition = "";
            details.dataset.smoothAnimating = "false";
          }, duration);
        }
      });
    });
  }
  function escapeHtml(value) {
    const escapedCharacters = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };
    return String(value ?? "").replace(/[&<>"']/g, (character) => escapedCharacters[character]);
  }
  function escapeAttr(value) {
    return escapeHtml(value);
  }
  function getElementById(id) {
    return document.getElementById(id);
  }
  function getElementByIdAs(id) {
    return document.getElementById(id);
  }
  function getRequiredElement(selector, root = document) {
    const element = root.querySelector(selector);
    if (!element) throw new Error(`Required element not found: ${selector}`);
    return element;
  }
  function getOptionalElement(selector, root = document) {
    return root.querySelector(selector);
  }
  function getRequiredButton(id) {
    return getRequiredElement(`#${CSS.escape(id)}`);
  }
  function getRequiredInput(id) {
    return getRequiredElement(`#${CSS.escape(id)}`);
  }
  function getRequiredSelect(id) {
    return getRequiredElement(`#${CSS.escape(id)}`);
  }
  function safeAssetUrl(value, prefixes = ["uploads", "images"]) {
    const url = String(value ?? "").trim();
    const prefixPattern = prefixes.map((prefix) => String(prefix).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    return new RegExp(`^/(?:${prefixPattern})/[A-Za-z0-9._~%()+-]+$`).test(url) ? url : "";
  }
  function safeImageUrl(value) {
    const url = String(value ?? "").trim();
    if (/^data:image\/(?:gif|jpe?g|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(url)) return url;
    return safeAssetUrl(url, ["uploads", "images"]);
  }
  function applyPresetSearch(selectId, searchId) {
    const select = getElementById(selectId);
    const search = getElementById(searchId);
    if (!select || !search) return;
    select.classList.add("hidden");
    select.setAttribute("tabindex", "-1");
    const combobox = search.closest(".preset-combobox");
    if (!combobox) return;
    if (combobox.dataset.presetSearchInitialized === "true") return;
    combobox.dataset.presetSearchInitialized = "true";
    let list = combobox.querySelector(".preset-combobox-list");
    if (!list) {
      list = document.createElement("div");
      list.className = "preset-combobox-list hidden";
      list.setAttribute("role", "listbox");
      combobox.appendChild(list);
    }
    const openList = () => {
      renderList();
      list.classList.remove("hidden");
      search.setAttribute("aria-expanded", "true");
    };
    const closeList = () => {
      list.classList.add("hidden");
      search.setAttribute("aria-expanded", "false");
    };
    const renderList = () => {
      const query = search.value.trim().toLowerCase();
      list.innerHTML = "";
      let matches = 0;
      Array.from(select.querySelectorAll(":scope > optgroup")).forEach((group) => {
        const filtered = Array.from(group.querySelectorAll(":scope > option")).filter((option) => {
          const text = `${option.textContent || ""} ${group.getAttribute("label") || ""}`.toLowerCase();
          return !query || text.includes(query);
        });
        if (!filtered.length) return;
        matches += filtered.length;
        const heading = document.createElement("div");
        heading.className = "preset-combobox-group";
        heading.textContent = group.getAttribute("label") || "";
        list.appendChild(heading);
        filtered.forEach((option) => appendOption(option));
      });
      Array.from(select.options).filter(
        (option) => !option.parentElement?.matches("optgroup") && !!option.value && (!query || `${option.textContent || ""}`.toLowerCase().includes(query))
      ).forEach((option) => appendOption(option));
      if (!matches && !list.children.length) {
        list.innerHTML = '<div class="preset-combobox-group">No matching presets</div>';
      }
    };
    const appendOption = (option) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "preset-combobox-option";
      button.setAttribute("role", "option");
      button.textContent = option.textContent || "";
      button.onmousedown = (event) => event.preventDefault();
      button.onclick = () => {
        select.value = option.value;
        search.value = option.textContent || "";
        select.dispatchEvent(new Event("change", { bubbles: true }));
        closeList();
      };
      list.appendChild(button);
    };
    search.onfocus = openList;
    search.onclick = openList;
    search.oninput = openList;
    combobox.onkeydown = (event) => {
      if (event.key === "Escape") closeList();
    };
    document.addEventListener("mousedown", (event) => {
      if (!combobox.contains(event.target)) closeList();
    });
    const observer = new MutationObserver(() => {
      if (!list.classList.contains("hidden")) renderList();
    });
    observer.observe(select, { childList: true, subtree: true });
    renderList();
  }
  function showToast(message) {
    const toast = getElementById("toast");
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
  }
  async function uploadFile(file) {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: form });
    if (!res.ok) throw new Error("Upload failed");
    const data = await res.json();
    if (typeof data.url !== "string") throw new Error("Upload response did not include a file URL.");
    return data.url;
  }
  async function uploadAudioFile(file) {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/upload/audio", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = data && typeof data === "object" && "error" in data && typeof data.error === "string" ? data.error : "The MP3 could not be uploaded.";
      throw new Error(message);
    }
    if (!data || typeof data !== "object" || !("url" in data) || typeof data.url !== "string" || !("name" in data) || typeof data.name !== "string") {
      throw new Error("Upload response did not include track details.");
    }
    return { url: data.url, name: data.name };
  }
  async function uploadLibraryFile(file) {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/upload/library", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = data && typeof data === "object" && "error" in data && typeof data.error === "string" ? data.error : "The file could not be uploaded.";
      throw new Error(message);
    }
    if (!data || typeof data !== "object" || !("url" in data) || typeof data.url !== "string" || !("name" in data) || typeof data.name !== "string" || !("mimeType" in data) || typeof data.mimeType !== "string" || !("size" in data) || typeof data.size !== "number") {
      throw new Error("Upload response did not include file details.");
    }
    return { url: data.url, name: data.name, mimeType: data.mimeType, size: data.size };
  }
  initializeCharacterRuleControls();
  initializeFeatureUsageControls();
  initializeFeatPresetControls();
  initializeAttackPresetControls();
  initializeReactionPresetControls();
  initializeBonusActionPresetControls();
  initializeNpcPresetControls();
  initializeSmoothDetails();
  socket.connect();
})();
//# sourceMappingURL=app.js.map
