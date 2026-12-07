# Humblewood MySQL schema finalization

This document finalizes the target model for moving the app from its current
single-room SQLite/libSQL JSON state to MySQL and supporting multiple rooms.
It records the agreed design before implementation; it does not change runtime
behavior.

## Design decisions

- A `Room` is the tenancy boundary. Every campaign-owned record is associated
  with a room directly or through its parent scene/statblock.
- Users join rooms through `RoomUser`; role (`PLAYER` or `GM`) is room-scoped.
- One seeded DM/system `User` uses reserved ID `1` and username `__dm__`.
  The row is created before imported users and marked `is_system = true`.
  Its password fields are null because DM authentication continues to use the
  configured PIN. All rooms managed by this DM associate it through
  `RoomUser` with role `GM`.
- Player password data retains the existing scrypt hash and salt in
  `password_hash` and `password_salt`. Session tokens are stored only as
  `token_hash`; all existing sessions expire at cutover.
- `Statblock` represents player characters and NPCs. `is_player` remains the
  player-character flag; nullable `user_id` is the controlling player, while
  `created_by` records the creating user (including the seeded DM).
- `Action` is a reusable definition/preset. `StatblockAction` links a
  definition to any number of statblocks and carries instance ordering and
  optional per-statblock overrides. `Ability` stays statblock-specific for
  this migration.
- Saved scenes and the live setup are both `Scene` records. The room's
  `current_scene_id` points at the imported live scene.
- Structured, independently queried data is relational. Small scene/room
  settings remain JSON with an explicit schema version.

## Tables

### Identity and room membership

- `User`: unique username; nullable `password_hash` and `password_salt` for
  the system DM; `is_system`; timestamps.
- `Session`: `user_id`, unique `token_hash`, creation and expiry timestamps.
- `Room`: name, description, image/banner, `created_by`, nullable
  `current_scene_id`, optional active jukebox song, JSON `settings`,
  `settings_version`, timestamps.
- `RoomUser`: `(room_id, user_id)` primary key and room role (`PLAYER`, `GM`).
- `RoomInvite`: room, normalized invite token hash, role, creator, expiry,
  optional use limit and usage count. Invites support adding players/DMs to
  additional rooms without making accounts globally room-bound.

### Characters, creatures and reusable rules

- `Statblock`: room, `is_player`, nullable controlling `user_id`, required
  `created_by`, all character/NPC sheet fields from the proposed diagram.
- `Skill` and `SavingThrow`: shared lookup definitions.
- `StatblockSkill` and `StatblockSavingThrow`: statblock proficiencies.
- `CharacterClass`, `Subclass`, `StatblockCharacterClass`: classes and
  per-statblock class/subclass levels.
- `Action`: reusable preset definition, with visibility (`PRIVATE`, `ROOM`,
  `GLOBAL`), nullable room scope, creator, definition fields, optional damage
  type and timestamps. A private preset is visible to its creator; a room
  preset is visible to room members; a global preset is visible to all users.
- `StatblockAction`: `(statblock_id, action_id)` relationship, order and
  optional JSON overrides. Editing a shared definition updates the preset;
  a statblock-specific variation is stored as an override or copied to a new
  private definition.
- `Ability`: statblock-specific feature with charges/reset policy and order.
- `SpellcastingDetail` and `Spell`: statblock spellcasting state and spells.
- `Item` and `StatblockItem`: item definitions and inventory quantity,
  container/location, charges, and usage state. Item definitions support
  global, room, and creator scope as for action presets.
- `DamageType`, `Condition`, and statblock vulnerability/resistance/immunity
  join tables.

### Scenes and tabletop state

- `Scene`: room, name, map URL, grid/time-of-day settings, fog/doodle paths,
  creator and timestamps. Scene-level structured settings are represented by
  typed columns; variable path collections remain JSON columns.
- `SceneEntity`: room-scoped token/entity position and presentation fields,
  optional statblock or item reference, creator and timestamps.
- `SceneSceneEntity`: scene/entity membership and initiative ordering.
- `InitiativeState`: one row per scene with round and current entity/index.
  Initiative belongs to a scene so saved scenes restore their own turn state.
- `DiceRoll`: room, user, display name/description, expression, raw dice,
  result and timestamp.

### Other active room features

- `RoomFile`: room-owned folder/file tree, with relative file path, type,
  parent folder, creator and timestamps. Physical uploads remain in persistent
  storage; records reference them by stable relative path.
- `JukeboxSong`: room-owned playlist entry, title/artist/file URL, creator and
  timestamps. `Room` stores current song and playback state (playing, start
  time, seek) in explicit columns or a versioned playback JSON object.
- `PuzzleState`: `(room_id, puzzle_key)` key, JSON value, update timestamp.
- `ShopStock`: `(room_id, item_key)` key, stock state and optional item
  reference; current custom stock data is retained as JSON per item.
- `Notification`: room, recipient/user if applicable, payload, creation and
  expiry timestamps. This preserves the current room notification feature;
  ephemeral records can be pruned by expiry.
- `Room.settings` JSON v1: only small room-level settings without independent
  query/relationship needs, including shop presentation/configuration and
  forward-compatible feature flags. It is not a container for characters,
  scenes, tokens, rolls, files, or other relational collections.

## Relationships and key constraints

- All foreign keys use InnoDB. Deleting a room cascades to its owned records;
  deleting a user sets nullable ownership/creator references to null where
  history should survive. Session and membership rows cascade with their user.
- The same `Statblock` may appear as a `SceneEntity` in multiple scenes.
- A scene and its entities must belong to the same room. Enforce this in the
  application or with composite room-aware foreign keys.
- `Room.current_scene_id` must reference a scene owned by that room.
- Usernames are unique and normalized to lowercase. Session token hashes,
  invite token hashes, and lookup keys have unique/indexed constraints.
- The reserved system user is inserted explicitly with ID 1 before account
  import; the auto-increment sequence is advanced above the highest imported
  ID afterward.

## Current-state mapping

| Current persisted data | Target |
| --- | --- |
| `player_accounts` | `User` (preserve scrypt hash/salt and creation time) |
| `auth_sessions` | Not imported; expire at cutover |
| `characters` | `Statblock` (`is_player = true`, owner mapped to `user_id`) |
| `npcs` | `Statblock` (`is_player = false`, `user_id = NULL`) |
| tokens/current map | Live `Scene`, `SceneEntity`, `SceneSceneEntity` |
| `savedScenes` | Additional `Scene` rows and their entities |
| `initiative` | Live scene `InitiativeState` and entity initiative entries |
| `rollLog` | `DiceRoll` |
| `library.folders/files` | `RoomFile` tree |
| jukebox playlist/current playback | `JukeboxSong` plus room playback state |
| puzzle states | `PuzzleState` |
| notifications | `Notification` |
| shop stock | `ShopStock` plus room settings as needed |
| grid, fog, doodles, time and scene display settings | `Scene` columns and JSON path collections |
| other compact room flags/settings | versioned `Room.settings` JSON |

The import creates one initial room for all existing campaign data and links
the existing accounts to it. Future rooms are created independently and gain
members through `RoomUser`/`RoomInvite`.

## Implementation progress

The initial schema migration seeds the reserved DM user at ID 1. The MySQL
runtime requires the latest schema migrations and the account, room, and feature
imports before `MYSQL_URL` is enabled. Existing sessions are intentionally
omitted. Runtime persistence has moved feature by feature to MySQL; the
compatibility snapshot is now an optional archival recovery aid and is not read
or written by the MySQL runtime. The MySQL runtime loads each existing room independently.

Docker Compose waits for MariaDB's health check before starting the app, and the
app retries transient MySQL connection failures during startup. A new empty
database still needs the schema migration and SQLite imports run once before the
app can start; startup does not silently create or import campaign data.
Sign-in and session restore require membership in the selected room. Players
can use a room invite while signing in to add an existing account to its room;
new accounts join through the same one-use invite flow.

Authenticated MySQL sockets join a room-specific Socket.IO channel. Shared
state broadcasts, presence, pointer updates, and per-user room updates are
limited to authenticated sockets in that channel. This establishes the event
isolation boundary used when members switch rooms.

At startup, the MySQL server now creates a room runtime and Socket.IO namespace
for each existing `Room`. Members can switch between rooms they belong to from
the top bar; the HTTP room cookie and selected socket namespace are both
validated against `RoomUser`. An invite can also select its own target room
when a player registers or signs in. The DM can create a room from the top bar;
creation transactionally adds its v1 settings, blank live scene, initiative
state, and GM membership, then registers its runtime immediately. A room starts
from the default state and overlays its relational room data. Room settings v1
now loads and persists the compact `legacyRoomFlags` values while preserving
unknown settings; the active scene dirty indicator and selected saved-scene
name are stored there.

The first room-data importer is `npm run import:room:mysql`. It creates the
initial campaign room, links imported users, imports characters/NPCs and their
combat/sheet payloads, creates live and saved scene records with token
entities and initiative state, and stores playlist entries relationally.
It records migration version `003_import_initial_room` transactionally and
preserves source character/NPC/token data in versioned-compatible JSON fields
so later normalization can be performed without losing source values.

`npm run import:features:mysql` imports dice rolls, the library tree and active
broadcast, puzzle states, notifications, shop stock, and compact legacy room
flags. It records version `004_import_room_features` transactionally.

`npm run validate:import:mysql` performs read-only parity checks between
`DATA_DIR/local.db` and `MYSQL_URL`. Run it after the MySQL app has started once,
so the runtime has completed its compatibility normalization of legacy
statblock data into relational actions, spells, proficiencies, and inventory
links. It compares counts and key relationships, exact account hashes and salts,
preserved statblock payloads, scene map/grid/fog/doodle values, token payloads
and positions, inventory ordering and container links, initiative entries, and
the imported roll, library, jukebox, puzzle, notification, and shop-stock
payloads. It reports match counts and never prints credentials or campaign
field values. Point it only at a clean validation database; it does not change
either database.

`npm run import:snapshot:mysql` can archive the original full room JSON in the
temporary `room_state_snapshots` table and records version
`005_import_room_state_snapshot`. The MySQL runtime no longer reads or writes
this table; runtime state is reconstructed from relational tables. Keep an
archive only when it is useful for manual recovery during rollout.

Roll history is now read from `dice_rolls` at startup in MySQL mode. New public
rolls are inserted into that table with the authenticated user's ID. Private DM
rolls remain ephemeral, matching current behavior. SQLite mode continues using
the original `rollLog` state field.

The library tree is now loaded from and transactionally synchronized to
`room_files` in MySQL mode. The app's file IDs are retained as `legacy_key`
values; parent folder links and the active broadcast file are stored as MySQL
relationships.

Puzzle states are now loaded from `puzzle_states` and upserted there before
the shared update is broadcast. Their file key and update timestamp remain
room-scoped.

Limited shop stock is now loaded from `shop_stock` in MySQL mode. A purchase
locks the room/item stock row and decrements it in a transaction before the
character inventory and wallet are updated; concurrent purchases therefore
cannot both consume the same last item.

Room notifications are now loaded from `notifications` in MySQL mode. New
questions and safety requests, read-state changes, and clears are transactionally
saved there before the DM receives an update. Writes are serialized per app
process because the current UI replaces the small room-scoped notification list
as a whole.

The jukebox playlist is now loaded from and written to `jukebox_songs`. Track
identity, ordering, title, URL, and source are stored per room; the selected
song is linked through `Room.active_jukebox_song_id`, while compact playback
timing remains in versioned-compatible `Room.jukebox_state`. Schema migration
`005_jukebox_source` adds the playlist source field. Playlist and playback writes
are serialized in-process.

The current live scene's initiative order, round, and active index now load from
and save to `initiative_states`. Scene turn-order writes update that row, and
other room changes keep it synchronized during the relational state flush.
Loading a saved scene waits for the relational live-scene, initiative, and
room-settings writes before broadcasting the completed switch. If a write
fails, the in-memory room state is restored and the clients are sent the
previous state.

Saved scenes now load from `scenes`, `scene_entities`, their link table, and
`initiative_states`. Saving replaces that saved scene's token entities and
initiative rows transactionally; deleting a saved scene removes its relational
scene data. NPC edits and deletion also refresh affected saved scene rows.

The linked current live scene now loads its map settings and tokens from
`Room.current_scene` and `scene_scene_entities`. State flushes update that
scene's columns, token entities, item references, turn order, and initiative
state in one transaction. The scene entity JSON retains the complete current
token payload while positions, visibility, names, and scene membership remain
queryable columns/relationships.

Character and NPC statblocks now load from `statblocks` in MySQL mode. Changes
are detected at state flush and upserted into standardized statblock columns,
the versioned flexible sheet/combat fields, and a versioned source payload for
values not yet projected. Character ownership follows `user_id`; new records
use the reserved DM account as `created_by`. Removed records are deleted, and
the live scene entities are synchronized afterward so they retain valid
statblock relationships.

Attack definitions now persist as room-visible `actions` presets linked through
`statblock_actions`. Identical definitions in different statblocks reuse the
same Action row; each statblock link retains its own attack ID and source label.
Changing an attack on one statblock links that statblock to a different
definition when needed, leaving other users of the original preset unchanged.
The existing attack editor and combat rolls continue using the same attack
shape reconstructed from the action link.

Character and NPC inventories now load from and save to `items` and
`statblock_items`. Reusable room item definitions can be linked to multiple
statblocks; amount, carried/backpack location, usage, list order, and container
parent remain specific to each statblock link. `statblock_items.ordering` and
the self-referencing `container_statblock_item_id` store order and container
relationships; migration `007_statblock_item_links` backfills them from the
previous `usage_state` JSON. Versioned `usage_state` now holds only the flexible
per-inventory item payload.

Character and NPC spellcasting now loads from and saves to
`spellcasting_details` and `spells`. Spell definitions, preparation flags,
spellcasting ability/DC/attack bonus, and slot totals/uses are stored in those
tables. MySQL startup removes the duplicate spell, spellcasting, and spell-slot
values from legacy statblock payloads and `combat_state`; the relational rows
are authoritative. SQLite persistence is unchanged.

Character and NPC feature-use counters now load from and save to `abilities`.
The ability rows store the feature ID, ordering, maximum charges, charges used,
and rest-reset rule; the app continues to expose its existing `featureUses`
shape to the client.

Skill and saving-throw proficiencies now load from and save to
`statblock_skills` and `statblock_saving_throws`, linked to shared `skills` and
`saving_throws` lookup rows. Modifier values remain in the existing sheet
fields; relational links store proficiency and expertise levels for querying.

The current class, subclass, and level now load from and save to
`character_classes`, `subclasses`, and `statblock_character_classes`. Class and
subclass definitions are room-scoped and reused by statblocks in the same room.
Migration `006_character_class_uniqueness` adds lookup uniqueness constraints.

Statblock damage vulnerabilities, resistances, immunities, and condition
immunities now load from and save to `statblock_damage_traits` and
`statblock_condition_immunities`. The import parser retains the original text in
the flexible sheet fields and the relational rows make recognized standard
damage types and conditions queryable.

NPC damage vulnerabilities, resistances, immunities, and condition immunities
now load from and save to the statblock trait relationship tables. The NPC
stat-block parser captures the corresponding standard text fields; the
original text is retained for qualifiers and display while known damage types
and conditions are made queryable.

## Schema conventions

- Use InnoDB, `utf8mb4`, UTC timestamps, and application-generated UUIDs or
  `BIGINT UNSIGNED AUTO_INCREMENT` IDs consistently. For this migration,
  auto-increment numeric IDs are retained for relational rows; externally
  supplied or legacy keys are stored in dedicated legacy-key columns where
  needed for traceability.
- JSON columns are used for genuinely variable nested values, not as a
  substitute for core relationships.
- Every JSON settings document has a companion integer version. Version 1 is
  written by the importer and validated when read.
- Uploaded-file paths are relative paths, never absolute host paths.

## JSON v1 contracts

These are the only JSON payload contracts in the initial schema. Their
relational identity and ownership remain in columns/tables.

- `rooms.settings` (version 1): object for compact room-level preferences and
  feature configuration. It must not duplicate scenes, characters, tokens,
  rolls, library entries, or other relational collections. It retains the
  selected saved-scene name and the transitional `legacyRoomFlags` object for
  the imported scene dirty flag and old fog value without making either a new
  nested data store.
- `rooms.jukebox_state`: `{ "currentIndex": -1, "isPlaying": false,
  "startedAt": 0, "seek": 0 }`. Playlist rows and selected song identity
  remain in `jukebox_songs` and `active_jukebox_song_id`.
- `statblocks.sheet_fields`: object of custom character-sheet fields, retaining
  the current flexible field names and boolean/string values. Standardized
  fields are also projected into columns when meaningful.
- `statblocks.combat_state`: conditions, concentration, death saves, stable /
  dead flags, reaction availability, rage uses, and feature uses. HP, AC,
  exhaustion, and ability scores remain in columns; spell slots are stored in
  `spellcasting_details`.
- `statblocks.reactions`: array of `{id,name,trigger,effect,resource,
  requirement,source}` records. They remain attached to the statblock in v1.
- `scene_entities.presentation`: only token-specific display overrides and
  legacy presentation properties. `entity_state` stores scene-specific combat
  values such as HP, temporary HP, AC, conditions, and token combat flags so a
  saved scene can restore its own state without overwriting the base statblock.
- `scene_entities.entity_state` has version 1 and preserves unknown token
  properties during import; known fields are normalized by the app.
- `puzzle_states.state`, `shop_stock.stock_state`, `notifications.payload`,
  `spells`/`items` usage and variable dice results retain their feature-specific
  nested values. Their room/entity/user relationships remain relational.
- `statblock_items.usage_state` (version 1): `{ "inventoryItem": { ... } }`
  preserves flexible inventory item values; order and container relationships
  live in relational columns on the link row.
- `statblocks.legacy_data` holds source fields not yet represented by a column
  or a named JSON contract. It is migration compatibility data, not a
  permanent replacement for modeling fields used by the application. MySQL
  runtime writes omit spell and spellcasting values stored in relational tables.

## DDL notes

The initial DDL is in `migrations/mysql/001_initial_schema.sql`, with later
changes in numbered migrations including `007_statblock_item_links`. It includes
the normalized fields found in the character and NPC normalizers, preserves
their flexible sheet fields and combat/reaction state, and uses composite
room-aware foreign keys for scene membership. The invite table supports
one-use player invitations; the DM account panel can create them, and players
can redeem them during registration or sign-in.
