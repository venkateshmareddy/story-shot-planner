"use client";

import { Field } from "@/app/editor-field";
import { WhyShot } from "@/app/why-shot";
import type { ReviewIssue } from "@/lib/approval";
import { DialogueCompare } from "@/app/approval-panel";
import { sceneSeconds } from "@/lib/plan-ids";
import { sceneCode, shotCode } from "@/lib/plan-diff";
import type { StorySession } from "@/lib/session";
import type { ShotPlan } from "@/lib/story-planning";

type Scene = ShotPlan["scenes"][number];
type Shot = Scene["shots"][number];
type PlanEditor = (mutate: (plan: ShotPlan) => void) => void;

type Props = {
  session: StorySession;
  plan: ShotPlan;
  issues: ReviewIssue[];
  activeSceneId: string | undefined;
  selectedShotId: string | undefined;
  onSelectScene: (sceneId: string) => void;
  onSelectShot: (sceneId: string, shotId: string) => void;
  onEditPlan: PlanEditor;
  onUseStoryWording: (issue: ReviewIssue) => void;
};

function seconds(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} s`;
}

function clip(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

export function ShotWorkspace({ session, plan, issues, activeSceneId, selectedShotId, onSelectScene, onSelectShot, onEditPlan, onUseStoryWording }: Props) {
  const sceneIndex = Math.max(0, plan.scenes.findIndex((scene) => scene.id === activeSceneId));
  const scene = plan.scenes[sceneIndex];
  if (!scene) return null;
  const shotIndex = Math.max(0, scene.shots.findIndex((shot) => shot.id === selectedShotId));
  const shot: Shot | undefined = scene.shots[shotIndex];
  const total = plan.scenes.reduce((sum, item) => sum + sceneSeconds(item), 0);

  function editShot(change: (target: Shot) => void) {
    const id = shot?.id;
    if (!id) return;
    onEditPlan((draft) => {
      for (const candidate of draft.scenes) {
        const target = candidate.shots.find((item) => item.id === id);
        if (target) {
          change(target);
          return;
        }
      }
    });
  }

  return (
    <div className="shot-workspace">
      <nav className="scene-strip" aria-label="Scenes">
        {plan.scenes.map((item, index) => {
          const open = issues.filter((issue) => issue.sceneId === item.id).length;
          const current = index === sceneIndex;
          return (
            <button
              key={item.id ?? index}
              type="button"
              className="scene-chip"
              aria-pressed={current}
              disabled={!item.id}
              onClick={() => item.id && onSelectScene(item.id)}
            >
              <span className="chip-code">{sceneCode(index)}{current && <span className="chip-tag"> · Viewing</span>}</span>
              <span className="chip-title">{item.title || "Untitled scene"}</span>
              <span className="chip-meta">
                {seconds(sceneSeconds(item))} · {item.shots.length} shot{item.shots.length === 1 ? "" : "s"}
                {open > 0 && <span className="chip-issue"> · {open} to check</span>}
              </span>
            </button>
          );
        })}
      </nav>

      <section className="timeline" aria-label={`Timeline, ${seconds(total)} in total`}>
        {plan.scenes.map((item, index) => {
          const length = sceneSeconds(item);
          return (
            <div key={item.id ?? index} className="tl-scene" style={{ flexGrow: Math.max(length, 1) }} data-current={index === sceneIndex}>
              <span className="tl-label">{sceneCode(index)}</span>
              <div className="tl-shots">
                {item.shots.map((candidate, position) => (
                  <button
                    key={candidate.id ?? position}
                    type="button"
                    className="tl-shot"
                    style={{ flexGrow: Math.max(candidate.seconds, 0.5) }}
                    aria-pressed={candidate.id === shot?.id}
                    aria-label={`${shotCode(index, position)}, ${seconds(candidate.seconds)}`}
                    title={`${shotCode(index, position)} · ${seconds(candidate.seconds)}`}
                    disabled={!item.id || !candidate.id}
                    onClick={() => item.id && candidate.id && onSelectShot(item.id, candidate.id)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </section>

      <div className="shot-stage">
        <ul className="shot-picker" aria-label={`Shots in ${scene.title || "this scene"}`}>
          {scene.shots.length === 0 && <li className="muted">This scene has no shots yet.</li>}
          {scene.shots.map((item, position) => (
            <li key={item.id ?? position}>
              <button
                type="button"
                className="shot-pick"
                aria-pressed={item.id === shot?.id}
                disabled={!item.id}
                onClick={() => item.id && onSelectShot(scene.id ?? "", item.id)}
              >
                <span className="shot-pick-head">
                  <span className="shot-ref">{shotCode(sceneIndex, position)}</span>
                  <span className="muted">{seconds(item.seconds)}</span>
                  {item.id === shot?.id && <span className="chip-tag">Selected</span>}
                </span>
                <span className="shot-pick-action">{clip(item.action || "No action described", 150)}</span>
                <span className="muted shot-pick-meta">
                  {[item.framing, item.emotion].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>

        {shot && (
          <aside className="shot-inspector" aria-label={`Details for ${shotCode(sceneIndex, shotIndex)}`} key={shot.id}>
            <h3 className="inspector-title">
              {shotCode(sceneIndex, shotIndex)} <span className="inspector-sub">{scene.title}</span>
            </h3>
            <Field label="What happens" value={shot.action} multiline onChange={(value) => editShot((target) => { target.action = value; })} />
            <div className="editor-row">
              <Field
                label="Length (seconds)"
                value={String(shot.seconds)}
                onChange={(value) =>
                  editShot((target) => {
                    const parsed = Number.parseFloat(value);
                    if (Number.isFinite(parsed) && parsed > 0) target.seconds = parsed;
                  })
                }
              />
              <Field label="Shot size (how close the camera is)" value={shot.framing} onChange={(value) => editShot((target) => { target.framing = value; })} />
            </div>
            <Field label="Camera movement" value={shot.camera} onChange={(value) => editShot((target) => { target.camera = value; })} />
            <div className="editor-row">
              <Field label="Feeling" value={shot.emotion} onChange={(value) => editShot((target) => { target.emotion = value; })} />
              <Field label="Sound" value={shot.sound} onChange={(value) => editShot((target) => { target.sound = value; })} />
            </div>
            {shot.dialogue.length > 0 && (
              <ul className="bp-dialogue inspector-dialogue">
                {shot.dialogue.map((line, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: Dialogue lines render in shot order.
                  <li key={index}>
                    <strong>{line.speaker}</strong> “{line.line}”
                    {line.delivery && <span className="muted"> ({line.delivery})</span>}
                  </li>
                ))}
              </ul>
            )}
            {issues
              .filter((issue) => issue.shotId === shot.id && issue.dialogue)
              .map((issue) => (
                <div className="inspector-issue" key={issue.id}>
                  <strong>{issue.text}</strong>
                  <DialogueCompare issue={issue} onUseStory={() => onUseStoryWording(issue)} />
                </div>
              ))}
            <WhyShot shot={shot} session={session} open />
          </aside>
        )}
      </div>
    </div>
  );
}
