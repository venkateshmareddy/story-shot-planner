"use client";

import type { StorySession } from "@/lib/session";
import { viewShotWhy } from "@/lib/shot-why";
import type { ShotPlan } from "@/lib/story-planning";

type Shot = ShotPlan["scenes"][number]["shots"][number];

export function WhyShot({
  shot,
  session,
  open,
}: {
  shot: Shot;
  session: Pick<StorySession, "source" | "answered" | "context">;
  open?: boolean;
}) {
  const view = viewShotWhy(shot, session);
  return (
    <details className="why-shot" open={open}>
      <summary>Why this shot?</summary>
      {view.kind === "none" ? (
        <p className="why-gap">
          No story moment or direction is recorded for this shot yet, so there is nothing to verify. Review it, or ask the
          director to explain it in chat.
        </p>
      ) : (
        <dl className="why-body">
          <div className="why-row">
            <dt>Story moment</dt>
            <dd>
              {view.story.status === "none" && <span className="why-gap">No passage from your story was named for this shot.</span>}
              {view.story.status === "found" && (
                <>
                  <span className="why-badge why-ok">Found in your story</span>
                  <blockquote className="why-quote">
                    {view.story.before}
                    <mark>{view.story.match}</mark>
                    {view.story.after}
                  </blockquote>
                </>
              )}
              {view.story.status === "not-found" && (
                <>
                  <span className="why-badge why-warn">Not found in your story</span>
                  <blockquote className="why-quote">{view.story.quote}</blockquote>
                  <span className="why-gap">Check this moment before you rely on it.</span>
                </>
              )}
            </dd>
          </div>
          <div className="why-row">
            <dt>Your direction</dt>
            <dd>
              {view.direction.status === "none" && <span className="why-gap">None of your answers shaped this shot.</span>}
              {view.direction.status === "found" && (
                <>
                  <span className="why-badge why-ok">{view.direction.from ? `Your answer: ${view.direction.from}` : "Your answer"}</span>
                  <blockquote className="why-quote">“{view.direction.quote}”</blockquote>
                </>
              )}
              {view.direction.status === "not-found" && (
                <>
                  <span className="why-badge why-warn">Not found in your answers</span>
                  <blockquote className="why-quote">{view.direction.quote}</blockquote>
                </>
              )}
            </dd>
          </div>
          <div className="why-row">
            <dt>Shot choice</dt>
            <dd>
              <span className={`why-badge ${view.suggestion ? "why-warn" : "why-ok"}`}>
                {view.suggestion ? "Suggestion" : "Follows your direction"}
              </span>
              <p className="why-choice">{view.choice}</p>
            </dd>
          </div>
        </dl>
      )}
    </details>
  );
}
