import type { ShotPlan } from "@/lib/story-planning";

type Scene = ShotPlan["scenes"][number];
type Shot = Scene["shots"][number];
type IdSource = () => string;

const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** Short random id. Ids only need to be unique inside one plan, so 8 characters are plenty. */
function randomSuffix(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte) => ID_ALPHABET[byte % ID_ALPHABET.length]).join("");
}

export const newSceneId: IdSource = () => `sc_${randomSuffix()}`;
export const newShotId: IdSource = () => `sh_${randomSuffix()}`;

/** Ids and shot explanations are the app's own bookkeeping, never model input: models and signatures see the plan without them. */
export function stripAppFields(plan: ShotPlan): ShotPlan {
  return {
    ...plan,
    scenes: plan.scenes.map(({ id: _sceneId, shots, ...scene }) => ({
      ...scene,
      shots: shots.map(({ id: _shotId, why: _why, ...shot }) => shot),
    })),
  };
}

function shotContent(shot: Shot): string {
  const { id: _id, why: _why, ...rest } = shot;
  return JSON.stringify(rest);
}

function content(value: Scene | Shot): string {
  if ("shots" in value) {
    const { id: _id, shots, ...rest } = value;
    return JSON.stringify({ ...rest, shots: shots.map(shotContent) });
  }
  return shotContent(value);
}

function validId(id: string | undefined, used: Set<string>): id is string {
  return typeof id === "string" && id.length > 0 && !used.has(id);
}

function assignShots(shots: readonly Shot[], before: readonly Shot[], used: Set<string>, makeId: IdSource): Shot[] {
  const claimed = new Set<number>();
  const result: (Shot | undefined)[] = shots.map((shot) => {
    if (validId(shot.id, used)) {
      used.add(shot.id);
      return shot;
    }
    return undefined;
  });
  shots.forEach((shot, index) => {
    if (result[index]) return;
    const key = content(shot);
    const match = before.findIndex((old, position) => !claimed.has(position) && validId(old.id, used) && content(old) === key);
    if (match >= 0) {
      claimed.add(match);
      used.add(before[match].id as string);
      result[index] = { ...shot, id: before[match].id, ...(shot.why === undefined && before[match].why ? { why: before[match].why } : {}) };
    }
  });
  shots.forEach((shot, index) => {
    if (result[index]) return;
    const old = before[index];
    if (old && !claimed.has(index) && validId(old.id, used)) {
      claimed.add(index);
      used.add(old.id as string);
      result[index] = { ...shot, id: old.id };
      return;
    }
    let id = makeId();
    while (used.has(id)) id = makeId();
    used.add(id);
    result[index] = { ...shot, id };
  });
  return result as Shot[];
}

/**
 * Gives every scene and shot a stable id and returns a new plan. Existing ids are kept. For a plan that came back
 * from a model without ids, `previous` lends ids to scenes and shots that are unchanged, or rewritten in place
 * (same title, or same position for shots); anything else gets a fresh id. Pure and deterministic given `makeId`.
 */
export function ensurePlanIds(
  plan: ShotPlan,
  previous: ShotPlan | null = null,
  makeSceneId: IdSource = newSceneId,
  makeShotId: IdSource = newShotId,
): ShotPlan {
  const sceneIds = new Set<string>();
  const shotIds = new Set<string>();
  const before = previous?.scenes ?? [];
  const claimed = new Set<number>();
  const matched: (number | undefined)[] = plan.scenes.map(() => undefined);

  const keeps = plan.scenes.map((scene) => {
    if (!validId(scene.id, sceneIds)) return false;
    sceneIds.add(scene.id);
    return true;
  });
  const lend = (index: number, test: (old: Scene) => boolean) => {
    if (keeps[index]) return;
    if (matched[index] !== undefined) return;
    const found = before.findIndex((old, position) => !claimed.has(position) && validId(old.id, sceneIds) && test(old));
    if (found >= 0) {
      claimed.add(found);
      sceneIds.add(before[found].id as string);
      matched[index] = found;
    }
  };
  for (const [index, scene] of plan.scenes.entries()) lend(index, (old) => content(old) === content(scene));
  for (const [index, scene] of plan.scenes.entries()) lend(index, (old) => old.title === scene.title);

  const scenes = plan.scenes.map((scene, index): Scene => {
    let id = keeps[index] ? scene.id : undefined;
    const old = matched[index] === undefined ? undefined : before[matched[index] as number];
    if (!id && old) id = old.id;
    if (!id) {
      id = makeSceneId();
      while (sceneIds.has(id)) id = makeSceneId();
      sceneIds.add(id);
    }
    return { ...scene, id, shots: assignShots(scene.shots, old?.shots ?? [], shotIds, makeShotId) };
  });
  return { ...plan, scenes };
}

export function shotLabel(sceneIndex: number, shotIndex: number): string {
  return `${sceneIndex + 1}.${shotIndex + 1}`;
}

export type ShotLocation = { sceneIndex: number; shotIndex: number; scene: Scene; shot: Shot };

export function findShot(plan: ShotPlan, shotId: string): ShotLocation | null {
  for (let sceneIndex = 0; sceneIndex < plan.scenes.length; sceneIndex += 1) {
    const scene = plan.scenes[sceneIndex];
    const shotIndex = scene.shots.findIndex((shot) => shot.id === shotId);
    if (shotIndex >= 0) return { sceneIndex, shotIndex, scene, shot: scene.shots[shotIndex] };
  }
  return null;
}

export function sceneSeconds(scene: Scene): number {
  return scene.shots.reduce((sum, shot) => sum + (Number.isFinite(shot.seconds) ? Math.max(0, shot.seconds) : 0), 0);
}
