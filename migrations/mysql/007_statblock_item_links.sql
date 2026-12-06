ALTER TABLE statblock_items
  DROP PRIMARY KEY,
  ADD COLUMN id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT FIRST,
  ADD PRIMARY KEY (id),
  ADD UNIQUE KEY uq_statblock_items_statblock_item (statblock_id, item_id),
  ADD COLUMN ordering INT NOT NULL DEFAULT 0 AFTER location,
  ADD COLUMN container_statblock_item_id BIGINT UNSIGNED NULL AFTER ordering,
  ADD KEY ix_statblock_items_container (container_statblock_item_id);

UPDATE statblock_items
SET ordering = GREATEST(0, COALESCE(
  CAST(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(usage_state, '$.ordering')), 'null') AS SIGNED), 0
));

UPDATE statblock_items child
JOIN statblock_items parent
  ON parent.statblock_id = child.statblock_id
  AND JSON_UNQUOTE(JSON_EXTRACT(child.usage_state, '$.containerId'))
    = JSON_UNQUOTE(JSON_EXTRACT(parent.usage_state, '$.inventoryItem.id'))
SET child.container_statblock_item_id = parent.id
WHERE JSON_UNQUOTE(JSON_EXTRACT(child.usage_state, '$.containerId')) IS NOT NULL
  AND JSON_UNQUOTE(JSON_EXTRACT(child.usage_state, '$.containerId')) <> 'null';

UPDATE statblock_items
SET usage_state = JSON_REMOVE(
  usage_state,
  '$.ordering',
  '$.containerId',
  '$.inventoryItem.containerId'
);

ALTER TABLE statblock_items
  ADD CONSTRAINT fk_statblock_items_container
    FOREIGN KEY (container_statblock_item_id) REFERENCES statblock_items(id) ON DELETE SET NULL;
