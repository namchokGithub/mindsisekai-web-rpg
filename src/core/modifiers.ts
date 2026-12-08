import {
  CONTENT,
  RULES,
  type ClassId,
  type ItemId,
  type ModifierDef,
  type ModifierStat,
  type OriginId,
  type SkillTrack,
  type SkillTreeNodeId,
} from './content';
import { legacyModifiers } from './legacy';
import type { EquipmentInstance, ExpTrack, GameState } from './types';

export interface CharacterStats {
  maxHp: number;
  attack: number;
  armor: number;
  miningSpeed: number;
  woodcuttingSpeed: number;
  fishingSpeed: number;
  productionSpeed: number;
}

export interface ModifierSourceContext {
  originId?: OriginId;
  classId?: ClassId;
  allocatedNodeIds?: readonly SkillTreeNodeId[];
  skills?: Partial<Record<SkillTrack, ExpTrack>>;
  equipmentInstances?: readonly EquipmentInstance[];
  forgeLevel?: number;
  rebirthCount?: number;
}

export function collectStateModifiers(
  equippedItemIds: readonly ItemId[],
  context?: ModifierSourceContext
): Map<string, readonly ModifierDef[]> {
  const sources = new Map<string, readonly ModifierDef[]>();

  // 1. Origin source (deduped by key 'origin')
  if (context?.originId && CONTENT.origins[context.originId]) {
    sources.set('origin', CONTENT.origins[context.originId].modifiers);
  }

  // 2. Active Class source (deduped by key 'class' — prevents old class stacking)
  if (context?.classId && CONTENT.classes[context.classId]) {
    sources.set('class', CONTENT.classes[context.classId].modifiers);
  }

  // 3. Skill Tree nodes (deduped by nodeId)
  if (context?.allocatedNodeIds) {
    for (const nodeId of context.allocatedNodeIds) {
      const def = CONTENT.skillTree[nodeId];
      if (def && def.modifiers.length > 0) {
        sources.set(`tree:${nodeId}`, def.modifiers);
      }
    }
  }

  // 4. Skill Mastery milestones (deduped by track)
  if (context?.skills) {
    for (const m of CONTENT.masteries) {
      const track = context.skills[m.track];
      if (track && track.level >= m.requiredLevel) {
        sources.set(`mastery:${m.track}`, m.modifiers);
      }
    }
  }

  // 5. Home Forge station level (deduped by 'station:forge')
  if (context?.forgeLevel && context.forgeLevel >= 2) {
    sources.set('station:forge', [
      { stat: 'productionSpeed', kind: 'additiveRate', value: 0.15 * (context.forgeLevel - 1) },
    ]);
  }

  // 5b. Rebirth Legacy (bounded gathering speed, deduped by 'legacy:rebirth')
  if (context?.rebirthCount && context.rebirthCount > 0) {
    const legMods = legacyModifiers(context.rebirthCount);
    if (legMods.length > 0) {
      sources.set('legacy:rebirth', legMods);
    }
  }

  // 6. Equipment (base + affix + enhancement)
  if (context?.equipmentInstances) {
    for (const inst of context.equipmentInstances) {
      const def = CONTENT.items[inst.itemId];
      if (!def) continue;
      const mods: ModifierDef[] = [...(def.modifiers ?? [])];
      if (inst.affixId && CONTENT.affixes[inst.affixId]) {
        mods.push(...CONTENT.affixes[inst.affixId].modifiers);
      }
      const enh = inst.enhancementLevel ?? 0;
      if (enh > 0) {
        if (def.equipSlot === 'weapon') {
          mods.push({ stat: 'attack', kind: 'flat', value: 2 * enh });
        } else if (def.equipSlot === 'pickaxe') {
          mods.push({ stat: 'miningSpeed', kind: 'additiveRate', value: 0.1 * enh });
        } else if (def.equipSlot === 'axe') {
          mods.push({ stat: 'woodcuttingSpeed', kind: 'additiveRate', value: 0.1 * enh });
        }
      }
      sources.set(`equip:${inst.instanceId}`, mods);
    }
  } else {
    for (let i = 0; i < equippedItemIds.length; i += 1) {
      const itemId = equippedItemIds[i]!;
      const def = CONTENT.items[itemId];
      if (def?.modifiers) {
        sources.set(`equip-id:${i}:${itemId}`, def.modifiers);
      }
    }
  }

  return sources;
}

export function computeCharacterStats(
  level: number,
  equippedItemIds: readonly ItemId[],
  context?: ModifierSourceContext
): CharacterStats {
  const safeLevel = Math.max(1, Math.floor(level));
  const base: Record<ModifierStat, number> = {
    maxHp: 50 + (safeLevel - 1) * 10,
    attack: 8 + (safeLevel - 1) * 2,
    armor: 2 + (safeLevel - 1) * 1,
    miningSpeed: 1,
    woodcuttingSpeed: 1,
    fishingSpeed: 1,
    productionSpeed: 1,
  };

  const sumFlat: Record<ModifierStat, number> = {
    maxHp: 0,
    attack: 0,
    armor: 0,
    miningSpeed: 0,
    woodcuttingSpeed: 0,
    fishingSpeed: 0,
    productionSpeed: 0,
  };

  const sumAdditiveRate: Record<ModifierStat, number> = {
    maxHp: 0,
    attack: 0,
    armor: 0,
    miningSpeed: 0,
    woodcuttingSpeed: 0,
    fishingSpeed: 0,
    productionSpeed: 0,
  };

  const sources = collectStateModifiers(equippedItemIds, context);
  for (const mods of sources.values()) {
    for (const mod of mods) {
      if (mod.kind === 'flat') {
        sumFlat[mod.stat] += mod.value;
      } else if (mod.kind === 'additiveRate') {
        sumAdditiveRate[mod.stat] += mod.value;
      }
    }
  }

  const calc = (stat: ModifierStat, min: number): number =>
    Math.max(min, (base[stat] + sumFlat[stat]) * (1 + sumAdditiveRate[stat]));

  return {
    maxHp: Math.round(calc('maxHp', 1)),
    attack: Math.round(calc('attack', 1)),
    armor: Math.round(calc('armor', 0)),
    miningSpeed: calc('miningSpeed', 0.1),
    woodcuttingSpeed: calc('woodcuttingSpeed', 0.1),
    fishingSpeed: calc('fishingSpeed', 0.1),
    productionSpeed: calc('productionSpeed', 0.1),
  };
}

export function computeStatsForState(state: GameState): CharacterStats {
  const instances: EquipmentInstance[] = [];
  if (state.equipment.weapon) instances.push(state.equipment.weapon);
  if (state.equipment.pickaxe) instances.push(state.equipment.pickaxe);
  if (state.equipment.axe) instances.push(state.equipment.axe);

  return computeCharacterStats(
    state.character.level,
    instances.map((i) => i.itemId),
    {
      originId: state.character.originId,
      classId: state.character.classId,
      allocatedNodeIds: state.skillTree.allocatedNodeIds,
      skills: state.skills,
      equipmentInstances: instances,
      forgeLevel: state.home.forgeLevel,
      rebirthCount: state.rebirth?.count ?? 0,
    }
  );
}

export function computeActionDurationMs(baseDurationMs: number, effectiveSpeed: number): number {
  if (!Number.isFinite(effectiveSpeed) || effectiveSpeed <= 0) {
    throw new Error(`effectiveSpeed must be positive, got ${effectiveSpeed}`);
  }
  return Math.max(RULES.minActionDurationMs, Math.round(baseDurationMs / effectiveSpeed));
}
