const {
  applyPlayerCharacterConstraints,
  canonicalClass,
  maximumSpellLevelFor,
  preparedSpellCount,
  spellcastingAbilityFor,
  validatePlayerCharacter
} = require('../../../public/js/character-rules');

function normalizedCharacterSpells(character) {
  const fields = character?.fields || {};
  let spells = [];
  try {
    const parsed = JSON.parse(String(fields['spell-list'] || '[]'));
    if (Array.isArray(parsed)) spells = parsed;
  } catch { /* Fall through to legacy level-by-level spell fields. */ }
  if (!spells.length) {
    for (let level = 0; level <= 9; level += 1) {
      const text = String(fields[`spells-${level}`] || '').trim();
      if (!text) continue;
      text.split(/\n|;/).flatMap(line => {
        const trimmed = line.trim();
        return trimmed.includes(',') && !/\d+d\d+/i.test(trimmed) ? trimmed.split(',') : [trimmed];
      }).map(name => name.trim()).filter(Boolean).forEach(name => {
        spells.push({ name, level });
      });
    }
  }
  return spells.slice(0, 300).filter(spell => spell && typeof spell === 'object' && String(spell.name || '').trim()).map((spell, index) => ({
    ...spell,
    id: String(spell.id || `spell-normalized-${index}`).slice(0, 140),
    name: String(spell.name || '').trim().slice(0, 100),
    level: Math.max(0, Math.min(9, Number(spell.level) || 0)),
    alwaysPrepared: spell.alwaysPrepared === true,
    ...(typeof spell.prepared === 'boolean' ? { prepared: spell.prepared } : {})
  }));
}

function prepareSpellsForLongRest(character, requestedIds) {
  const fields = character.fields || {};
  const className = character.charClass || fields.class || '';
  const subclass = character.subclass || fields.subclass || '';
  const level = character.level || fields.level || 1;
  const ability = spellcastingAbilityFor(className, subclass);
  const abilityScore = ability ? (character.abilities?.[ability] ?? fields[ability] ?? 10) : 10;
  const limit = preparedSpellCount(className, level, abilityScore);
  if (limit === null) return null;

  const maximumSpellLevel = maximumSpellLevelFor(className, subclass, level);
  const spells = normalizedCharacterSpells(character);
  const selectable = spells.filter(spell => (
    spell.level > 0 && spell.level <= maximumSpellLevel && !spell.alwaysPrepared
  ));
  const target = Math.min(limit, selectable.length);
  const selectedIds = new Set((Array.isArray(requestedIds) ? requestedIds : []).map(id => String(id).slice(0, 140)));
  const selectableIds = new Set(selectable.map(spell => spell.id));
  if (selectedIds.size !== target || [...selectedIds].some(id => !selectableIds.has(id))) {
    const classLabel = canonicalClass(className) || 'This character';
    return `${classLabel} must prepare exactly ${target} spell${target === 1 ? '' : 's'} from the available list before completing the long rest.`;
  }

  spells.forEach(spell => {
    if (spell.level === 0) spell.prepared = true;
    else if (spell.alwaysPrepared) spell.prepared = spell.level <= maximumSpellLevel;
    else spell.prepared = selectedIds.has(spell.id);
  });
  character.fields['spell-list'] = JSON.stringify(spells);
  return null;
}

function registerCharacterHandlers(socket, room) {
  const {
    CONDITIONS, deny, emitCharacterUpdate, emitToken, isDm, normalizeCharacter,
    ownsCharacter, persistState, removeInitiativeForTokenIds, syncCharacterTokens,
    syncCombatFields, resetLongRestItemUsage, resetLongRestFeatureUses, barbarianCharacter,
    characterWearsHeavyArmor, STATE_LIMITS
  } = room;
  const { io, state } = room;

  socket.on('character:save', (requested = {}) => {
    if (!socket.data.identified || !requested || typeof requested !== 'object') return;
    const name = String(requested.name || '').trim().slice(0, 100);
    if (!name) return;
    const originalName = String(requested._originalName || name).trim().slice(0, 100);
    const original = state.characters[originalName];
    const destination = state.characters[name];
    if (!original && !destination && Object.keys(state.characters).length >= STATE_LIMITS.characters) {
      return deny(socket, 'The character limit has been reached. Delete an old character first.');
    }
    if (!isDm(socket) && (
      (original && !ownsCharacter(socket, original)) ||
      (destination && destination !== original && !ownsCharacter(socket, destination))
    )) {
      return deny(socket, `You cannot edit ${name}.`);
    }
    const sheet = { ...requested };
    delete sheet._originalName;
    delete sheet.ownerId;
    delete sheet.ownerUsername;
    delete sheet.canManage;
    delete sheet.claimed;
    sheet.name = name;
    const validationError = validatePlayerCharacter(sheet);
    if (validationError) return deny(socket, validationError);
    applyPlayerCharacterConstraints(sheet);
    sheet.owner = isDm(socket)
      ? String(sheet.fields?.player || original?.owner || destination?.owner || 'Dungeon Master')
      : socket.data.name;
    sheet.ownerUsername = original?.ownerUsername || destination?.ownerUsername || (isDm(socket) ? null : socket.data.username);
    sheet.ownerId = isDm(socket) ? (original?.ownerId || destination?.ownerId || null) : null;
    if (original?.combat && !sheet.combat) {
      sheet.combat = {
        conditions: original.combat.conditions,
        concentration: original.combat.concentration,
        exhaustion: original.combat.exhaustion,
        stable: original.combat.stable,
        dead: original.combat.dead,
        reactionAvailable: original.combat.reactionAvailable !== false,
        spellSlots: original.combat.spellSlots
      };
    }
    if (sheet.combat && typeof sheet.combat === 'object') {
      const previousSlots = sheet.combat.spellSlots && typeof sheet.combat.spellSlots === 'object'
        ? sheet.combat.spellSlots
        : original?.combat?.spellSlots || {};
      sheet.combat.spellSlots = Object.fromEntries(Array.from({ length: 9 }, (_, index) => {
        const level = index + 1;
        const fromPrevious = previousSlots[level] || previousSlots[String(level)] || {};
        const totalKey = `spell-slots-${level}`;
        const usedKey = `spell-used-${level}`;
        const total = Object.prototype.hasOwnProperty.call(sheet.fields || {}, totalKey)
          ? Math.max(0, Number(sheet.fields[totalKey]) || 0)
          : Math.max(0, Number(fromPrevious.total) || 0);
        const used = Object.prototype.hasOwnProperty.call(sheet.fields || {}, usedKey)
          ? Math.max(0, Number(sheet.fields[usedKey]) || 0)
          : Math.max(0, Number(fromPrevious.used) || 0);
        return [level, { total, used: Math.min(total, used) }];
      }));
    }
    normalizeCharacter(sheet);
    if (originalName !== name && original) {
      delete state.characters[originalName];
      state.tokens
        .filter(token => token.characterName === originalName)
        .forEach(token => { token.characterName = name; });
      room.broadcastToRoom('character:remove', { name: originalName });
    }
    state.characters[name] = sheet;
    syncCharacterTokens(sheet);
    persistState();
    emitCharacterUpdate(sheet);
  });

  socket.on('character:remove', ({ name } = {}) => {
    const existing = state.characters[name];
    if (!ownsCharacter(socket, existing)) return deny(socket, `You cannot delete ${name || 'that character'}.`);
    delete state.characters[name];
    const removedTokenIds = state.tokens.filter(token => token.characterName === name).map(token => token.id);
    state.tokens = state.tokens.filter(token => token.characterName !== name);
    removeInitiativeForTokenIds(removedTokenIds);
    persistState();
    room.broadcastToRoom('character:remove', { name });
    removedTokenIds.forEach(id => room.broadcastToRoom('token:remove', { id }));
    room.broadcastToRoom('initiative:update', state.initiative);
  });

  socket.on('character:claim', ({ name } = {}) => {
    const character = state.characters[name];
    if (!character || isDm(socket) || character.ownerUsername || !ownsCharacter(socket, character)) {
      return deny(socket, 'That character cannot be claimed by this player.');
    }
    character.ownerUsername = socket.data.username;
    character.ownerId = null;
    character.owner = socket.data.name;
    syncCharacterTokens(character);
    persistState();
    emitCharacterUpdate(character);
  });

  socket.on('character:ownership:release', ({ name } = {}) => {
    const character = state.characters[name];
    if (!isDm(socket) || !character) return deny(socket, 'Only the Dungeon Master can release character ownership.');
    character.ownerId = null;
    character.ownerUsername = null;
    state.tokens.filter(token => token.characterName === name).forEach(token => {
      token.ownerId = null;
      token.ownerUsername = null;
      emitToken('token:update', token);
    });
    persistState();
    emitCharacterUpdate(character);
  });

  socket.on('character:combat:update', (payload = {}) => {
    const character = state.characters[String(payload.name || '')];
    if (!ownsCharacter(socket, character)) return deny(socket, 'You can only manage combat for your own character.');
    normalizeCharacter(character);
    const combat = character.combat;
    const amount = Math.max(0, Math.min(9999, Number(payload.amount) || 0));
    if (payload.action === 'damage' && amount) {
      const damageType = String(payload.damageType || '').toLowerCase();
      const raging = combat.rage?.active && barbarianCharacter(character) && !characterWearsHeavyArmor(character);
      const effectiveAmount = raging && ['bludgeoning', 'piercing', 'slashing'].includes(damageType)
        ? Math.floor(amount / 2)
        : amount;
      const absorbed = Math.min(character.tempHp, effectiveAmount);
      character.tempHp -= absorbed;
      character.hp = Math.max(0, character.hp - (effectiveAmount - absorbed));
      if (character.hp <= 0) combat.rage.active = false;
      if (combat.concentration && effectiveAmount > 0) {
        const dc = Math.max(10, Math.floor(effectiveAmount / 2));
        for (const client of room.connectedSockets()) {
          if (ownsCharacter(client, character)) {
            client.emit('concentration:required', { name: character.name, damage: effectiveAmount, dc });
          }
        }
      }
    } else if (payload.action === 'heal' && amount) {
      character.hp = Math.min(character.maxHp, character.hp + amount);
      if (character.hp > 0) {
        combat.deathSaves = { successes: 0, failures: 0 };
        combat.stable = false;
        combat.dead = false;
      }
    } else if (payload.action === 'tempHp') {
      character.tempHp = amount;
    } else if (payload.action === 'condition:toggle' && CONDITIONS.has(payload.condition)) {
      combat.conditions = combat.conditions.includes(payload.condition)
        ? combat.conditions.filter(condition => condition !== payload.condition)
        : [...combat.conditions, payload.condition];
    } else if (payload.action === 'concentration:set') {
      if (payload.value && combat.rage?.active) return deny(socket, 'You cannot concentrate on spells while raging.');
      combat.concentration = !!payload.value;
    } else if (payload.action === 'rage:toggle') {
      if (!barbarianCharacter(character)) return deny(socket, 'Only Barbarians can enter Rage.');
      if (characterWearsHeavyArmor(character)) return deny(socket, 'You cannot enter Rage while wearing heavy armor.');
      if (payload.active === false) combat.rage.active = false;
      else if (combat.rage.active) return;
      else if (combat.rage.used >= combat.rage.maxUses) return deny(socket, 'You have no Rage uses remaining until a long rest.');
      else {
        combat.rage.active = true;
        combat.rage.used += 1;
        combat.concentration = false;
      }
    } else if (payload.action === 'exhaustion') {
      combat.exhaustion = Math.max(0, Math.min(6, combat.exhaustion + Math.sign(Number(payload.delta) || 0)));
    } else if (payload.action === 'deathSave') {
      const kind = payload.kind === 'failures' ? 'failures' : 'successes';
      combat.deathSaves[kind] = Math.max(
        0,
        Math.min(3, combat.deathSaves[kind] + Math.sign(Number(payload.delta) || 0))
      );
      combat.stable = combat.deathSaves.successes >= 3;
      combat.dead = combat.deathSaves.failures >= 3;
    } else if (payload.action === 'spellSlot') {
      const level = Math.max(1, Math.min(9, Number(payload.level) || 1));
      const slot = combat.spellSlots[level];
      slot.used = Math.max(0, Math.min(slot.total, slot.used + Math.sign(Number(payload.delta) || 0)));
    } else if (payload.action === 'restoreAllSlots') {
      Object.values(combat.spellSlots).forEach(slot => { slot.used = 0; });
    } else if (payload.action === 'featureUse') {
      const featureId = String(payload.featureId || '').slice(0, 140);
      const feature = (combat.featureUses || []).find(entry => entry.id === featureId);
      if (!feature) return deny(socket, 'That feature charge is not configured on this character.');
      feature.remaining = Math.max(0, Math.min(feature.max, feature.remaining + Math.sign(Number(payload.delta) || 0)));
    } else if (payload.action === 'restoreFeatureUses') {
      (combat.featureUses || []).forEach(feature => {
        if (String(payload.reset || 'all') === 'all' || feature.reset === payload.reset) {
          feature.remaining = feature.max;
        }
      });
    } else if (payload.action === 'reaction:use') {
      if (combat.reactionAvailable === false) return deny(socket, 'This character has already used a reaction this turn.');
      const reactionId = String(payload.reactionId || '').slice(0, 140);
      if (!character.reactions.some(reaction => reaction.id === reactionId)) {
        return deny(socket, 'That reaction is not configured on this character.');
      }
      combat.reactionAvailable = false;
    } else if (payload.action === 'reaction:refresh') {
      combat.reactionAvailable = true;
    } else if (payload.action === 'longRest') {
      const preparationError = prepareSpellsForLongRest(character, payload.preparedSpellIds);
      if (preparationError) return deny(socket, preparationError);
      character.hp = character.maxHp;
      character.tempHp = 0;
      combat.concentration = false;
      combat.deathSaves = { successes: 0, failures: 0 };
      combat.stable = false;
      combat.dead = false;
      combat.reactionAvailable = true;
      combat.rage.active = false;
      combat.rage.used = 0;
      combat.exhaustion = Math.max(0, combat.exhaustion - 1);
      Object.values(combat.spellSlots).forEach(slot => { slot.used = 0; });
      character.inventory = resetLongRestItemUsage(character.inventory);
      combat.featureUses = resetLongRestFeatureUses(combat.featureUses);
    } else {
      return;
    }
    syncCombatFields(character);
    syncCharacterTokens(character);
    persistState();
    emitCharacterUpdate(character);
  });
}

module.exports = { registerCharacterHandlers };
