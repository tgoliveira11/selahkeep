"use client";
import { useState } from "react";

const ideas = [
  "Collect the photos",
  "Write down Grandma’s recipes",
  "Print a copy for each cousin",
];
export function SampleNotebook() {
  const [panel, select] = useState(0);
  const [done, finish] = useState([true, false, false]);
  return (
    <div className="sample-book">
      <div className="sample-controls" role="group" aria-label="Sample views">
        {["Note", "Checklist", "Board"].map((name, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={panel === i}
            onClick={() => select(i)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="sample-paper">
        <div className="edition">Family archive · Example</div>
        <h3>Sunday at Grandma’s</h3>
        {panel === 0 ? (
          <>
            <p>
              She never measured the cinnamon. A pinch meant as much as she
              could hold between three fingers.
            </p>
            <p>
              For the family cookbook, I want to keep the stories beside the
              recipes.
            </p>
          </>
        ) : panel === 1 ? (
          <div className="grid gap-3">
            {ideas.map((idea, i) => (
              <label key={idea} className="flex items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5 accent-[var(--primary)]"
                  checked={done[i]}
                  onChange={() =>
                    finish(
                      done.map((value, index) =>
                        i === index ? !value : value,
                      ),
                    )
                  }
                />
                {idea}
              </label>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {["To do", "Done"].map((lane, i) => (
              <div className="rounded-lg bg-[var(--bg-2)] p-3" key={lane}>
                <strong>{lane}</strong>
                {ideas.map((idea, index) =>
                  Number(done[index]) === i ? (
                    <div
                      className="mt-2 rounded-md bg-[var(--card)] p-2 text-sm"
                      key={idea}
                    >
                      {idea}
                    </div>
                  ) : null,
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-sm text-[var(--fg-2)]">
        <span>Sample only · Nothing is saved</span>
        <button
          type="button"
          className="font-semibold text-[var(--primary)]"
          onClick={() => {
            finish([true, false, false]);
            select(0);
          }}
        >
          Reset demo ↺
        </button>
      </div>
    </div>
  );
}
