function registerRollHandlers(socket, room) {
  const {
    deny, emitCharacterUpdate, isDm, markSceneDirty, normalizeCharacter,
    ownsCharacter, persistRoll, syncCharacterTokens, syncCombatFields,
    upsertInitiativeEntry
  } = room;
  const { io, state } = room;

  socket.on('roll:make', async (payload = {}) => {
    if (!socket.data.identified) return deny(socket, 'Join the table before rolling.');
    const privateRoll = payload.private === true;
    if (privateRoll && !isDm(socket)) return deny(socket, 'Only the Dungeon Master can make private rolls.');
    const character = payload.characterName ? state.characters[String(payload.characterName)] : null;
    const npc = payload.npcId ? state.npcs[String(payload.npcId)] : null;
    const rollToken = payload.tokenId
      ? state.tokens.find(token => token.id === String(payload.tokenId))
      : null;
    if (payload.characterName && !ownsCharacter(socket, character)) {
      return deny(socket, 'You cannot roll for another player’s character.');
    }
    if (payload.npcId && (!isDm(socket) || !npc)) {
      return deny(socket, 'You cannot roll for that NPC.');
    }
    const validCharacterToken = !!character && !!rollToken && rollToken.kind === 'pc' &&
      rollToken.characterName === character.name && ownsCharacter(socket, character);
    const validNpcToken = isDm(socket) && rollToken?.kind === 'npc';
    if (payload.tokenId && !validCharacterToken && !validNpcToken) {
      return deny(socket, 'You cannot roll for that token.');
    }
    if (character?.combat?.rage?.active && (payload.spell === true || /\bspell\b/i.test(String(payload.label || '')))) {
      return deny(socket, 'You cannot cast spells while raging.');
    }

    const count = Math.max(1, Math.min(20, Number(payload.count) || 1));
    const sides = Math.max(2, Math.min(1000, Number(payload.sides) || 20));
    const modifier = Math.max(-1000, Math.min(1000, Number(payload.modifier) || 0));
    const mode = ['advantage', 'disadvantage'].includes(payload.mode) ? payload.mode : 'normal';
    const makeRollSet = () => Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
    const rollSets = mode === 'normal' ? [makeRollSet()] : [makeRollSet(), makeRollSet()];
    const rollSetTotals = rollSets.map(set => set.reduce((total, roll) => total + roll, 0));
    const keptSetIndex = mode === 'advantage'
      ? (rollSetTotals[0] >= rollSetTotals[1] ? 0 : 1)
      : mode === 'disadvantage' ? (rollSetTotals[0] <= rollSetTotals[1] ? 0 : 1) : null;
    const keptRolls = keptSetIndex === null ? null : rollSets[keptSetIndex];
    const diceTotal = keptSetIndex === null ? rollSetTotals[0] : rollSetTotals[keptSetIndex];
    const rolls = rollSets.flat();
    const kept = keptSetIndex === null ? null : diceTotal;
    const total = diceTotal + modifier;
    const expression = mode === 'normal'
      ? `${count}d${sides}${modifier ? (modifier > 0 ? `+${modifier}` : modifier) : ''}`
      : `2×(${count}d${sides}) ${mode === 'advantage' ? 'keep higher' : 'keep lower'}${modifier ? ` ${modifier > 0 ? '+' : ''}${modifier}` : ''}`;
    const rollerName = String(socket.data.name || 'Someone').slice(0, 80);
    const entry = {
      id: `r${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
      name: rollToken
        ? `${rollerName} as ${rollToken.label}`
        : (npc
          ? `${rollerName} as ${npc.name}`
          : (character && rollerName !== character.name
          ? `${rollerName} as ${character.name}`
          : (character?.name || rollerName))),
      characterName: character?.name || null,
      npcId: npc?.id || rollToken?.npcId || null,
      label: String(payload.label || '').slice(0, 140),
      expression,
      count,
      sides,
      rolls,
      rollSets,
      rollSetTotals,
      keptRolls,
      keptSetIndex,
      kept,
      mode,
      modifier,
      total,
      ts: Date.now()
    };
    const hasTargetDc = payload.targetDc !== null && payload.targetDc !== undefined &&
      payload.targetDc !== '' && Number.isFinite(Number(payload.targetDc));
    if (hasTargetDc) {
      entry.targetDc = Math.max(1, Math.min(1000, Number(payload.targetDc)));
      entry.success = total >= entry.targetDc;
    }
    if (privateRoll) {
      entry.private = true;
      socket.emit('roll:private', entry);
      return;
    }
    try {
      await persistRoll(entry, socket.data.userId || null);
    } catch (error) {
      console.error('Could not save roll:', error.message);
      return deny(socket, 'That roll could not be saved right now. Please try again.');
    }
    if (payload.initiativeName && sides === 20 && (isDm(socket) || payload.initiativeName === character?.name)) {
      const initiativeToken = rollToken || state.tokens.find(item => (
        npc ? item.npcId === npc.id : item.characterName === payload.initiativeName
      ));
      const initiativeEntry = upsertInitiativeEntry({
        name: payload.initiativeName,
        value: total,
        tokenId: initiativeToken?.id || null
      });
      if (initiativeEntry) {
        markSceneDirty();
        room.broadcastToRoom('initiative:update', state.initiative);
      }
    }
    if (payload.concentrationFor && character?.name === payload.concentrationFor && entry.targetDc && !entry.success) {
      normalizeCharacter(character);
      character.combat.concentration = false;
      syncCombatFields(character);
      emitCharacterUpdate(character);
      syncCharacterTokens(character);
    }
    room.broadcastToRoom('roll:made', entry);
  });
}

module.exports = { registerRollHandlers };
