import { RULES } from './content';

export function armorReduction(armor: number): number {
  const effectiveArmor = Math.max(0, armor);
  const raw = effectiveArmor / (effectiveArmor + RULES.armorK);
  return Math.min(RULES.armorReductionCap, Math.max(0, raw));
}

export interface ComputeDamageInput {
  attack: number;
  coefficient: number;
  targetArmor: number;
  incomingMultiplier: number;
}

export function computeDamage(input: ComputeDamageInput): number {
  const raw = Math.max(0, input.attack) * Math.max(0, input.coefficient);
  const reduction = armorReduction(input.targetArmor);
  const mitigated = raw * (1 - reduction) * Math.max(0, input.incomingMultiplier);
  return Math.max(RULES.minDamage, Math.floor(mitigated + 1e-9));
}
