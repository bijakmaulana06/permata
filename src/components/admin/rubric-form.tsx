"use client";

import { useEffect, useState, useTransition } from "react";
import { updateRubric } from "@/app/admin/rubrik/actions";
import type { ActionState } from "@/server/action";
import type { RubricView } from "@/server/admin/rubric";

const MAX_TEXT = 1500;

function valuesOf(view: RubricView): Record<string, string> {
  return Object.fromEntries(
    view.groups.flatMap((group) => group.items.flatMap((item) => item.fields.map((f) => [f.key, f.value]))),
  );
}

export function RubricForm({ view, readOnly }: { view: RubricView; readOnly: boolean }) {
  const original = valuesOf(view);
  const [values, setValues] = useState(original);
  const [state, setState] = useState<ActionState>({});
  const [pending, startTransition] = useTransition();
  const changed = Object.keys(original).filter((key) => values[key] !== original[key]).length;
  const isDirty = changed > 0;

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  function save(event: React.FormEvent) {
    event.preventDefault();
    setState({});
    startTransition(async () => {
      const result = await updateRubric({ section: view.section, version: view.version, values }).catch(() => ({
        error: "Koneksi terputus. Suntingan masih ada di layar. Simpan lagi saat jaringan kembali.",
      }));
      setState(result);
      // Server memangkas spasi tepi, jadi layar disamakan agar tidak dianggap berubah.
      if (!result.error) {
        setValues(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()])));
      }
    });
  }

  return (
    <form onSubmit={save}>
      {view.groups.map((group) => (
        <section key={group.title} className="mb-12">
          <h3 className="text-xl font-bold tracking-tight">{group.title}</h3>
          <p className="mt-1 max-w-[60ch] text-ink-soft">{group.hint}</p>
          <div className="mt-4 divide-y divide-line border-y border-line">
            {group.items.map((item) => (
              <fieldset key={item.title} className="grid gap-4 py-5 md:grid-cols-[9rem_minmax(0,1fr)]">
                <legend className="float-left font-semibold md:contents">
                  <span className="md:block">{item.title}</span>
                </legend>
                <div className="grid gap-4 md:col-start-2">
                  {item.fields.map((field) =>
                    readOnly ? (
                      <div key={field.key}>
                        <p className="text-sm text-ink-soft">{field.label}</p>
                        <p className={`max-w-[68ch] ${field.isLong ? "" : "font-semibold"}`}>{field.value}</p>
                      </div>
                    ) : (
                      <div key={field.key} className="grid gap-1.5">
                        <label htmlFor={field.key} className="text-sm text-ink-soft">
                          {field.label}
                        </label>
                        {field.isLong ? (
                          <textarea
                            id={field.key}
                            required
                            maxLength={MAX_TEXT}
                            value={values[field.key]}
                            onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}
                            className="field field-sizing-content py-3"
                          />
                        ) : (
                          <input
                            id={field.key}
                            required
                            maxLength={MAX_TEXT}
                            value={values[field.key]}
                            onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}
                            className="field font-semibold"
                          />
                        )}
                      </div>
                    ),
                  )}
                </div>
              </fieldset>
            ))}
          </div>
        </section>
      ))}
      {!readOnly && (
        <div className="sticky bottom-(--demo-bar,0px) -mx-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line bg-paper px-4 py-4 sm:-mx-1 sm:px-1">
          <button className="button-primary disabled:opacity-60" disabled={pending || !isDirty}>
            {pending ? "Menyimpan…" : `Simpan ${view.title}`}
          </button>
          <p role={state.error ? "alert" : "status"} className={`font-medium ${state.error ? "text-amber" : ""}`}>
            {state.error ?? (isDirty ? `${changed} isian belum disimpan` : (state.success ?? "Semua tersimpan"))}
          </p>
        </div>
      )}
    </form>
  );
}
