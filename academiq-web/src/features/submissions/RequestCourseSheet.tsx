import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Sheet from "../../components/ui/Sheet";
import Button from "../../components/ui/Button";
import { Field, inputClass, Segmented } from "../../components/ui/Page";
import { requestCourse } from "../../services/api";
import { mine, useAcademicPosition } from "../../hooks/queries";
import { useAuthStore } from "../../stores/authStore";
import type { Semester } from "../../lib/types";

export default function RequestCourseSheet({
  search,
  semester: initialSemester,
  onClose,
}: {
  search: string;
  semester: Semester;
  onClose: () => void;
}) {
  const profile = useAuthStore((s) => s.profile);
  const { setup, level: myLevel, levelOpen } = useAcademicPosition();
  const queryClient = useQueryClient();
  const looksLikeCode = /^[a-z]{2,4}\s*-?\d{3}$/i.test(search);
  const [form, setForm] = useState({
    title: looksLikeCode ? "" : search,
    code: looksLikeCode ? search.toUpperCase() : "",
    level: levelOpen ? myLevel! : setup?.levels[0] ?? 100,
    semester: initialSemester,
    department: profile?.department ?? "",
    details: "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const ready = form.title.trim().length >= 3 && form.department.trim().length >= 2;

  const send = useMutation({
    mutationFn: () => requestCourse(form),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: mine("submissions") }),
  });

  if (send.data) {
    const { result, code } = send.data;
    return (
      <Sheet
        title={result === "available" ? `${code} is already here` : result === "received" ? "Request received" : "You've already asked for this"}
        onClose={onClose}
      >
        {result === "available" ? (
          <Link to={`/courses/${code}`} className="block" onClick={onClose}>
            <Button fullWidth>Open {code}</Button>
          </Link>
        ) : (
          <>
            <p className="text-base text-text-secondary mb-5">
              We'll tell you in the app when something changes. You can follow it in Profile.
            </p>
            <Button fullWidth onClick={onClose}>
              Done
            </Button>
          </>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet title="Request a course" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) send.mutate();
        }}
      >
        <Field label="Course title">
          <input className={inputClass} value={form.title} maxLength={150} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Field label="Course code" hint="if you know it">
          <input
            className={inputClass}
            value={form.code}
            maxLength={12}
            placeholder="e.g. CHM101"
            onChange={(e) => set("code", e.target.value.toUpperCase())}
          />
        </Field>
        <Segmented
          label="Level"
          value={form.level}
          options={(setup?.levels ?? []).map((l) => ({ value: l, label: `${l} Level` }))}
          onChange={(v) => set("level", v)}
        />
        <Segmented
          label="Semester"
          value={form.semester}
          options={[
            { value: 1, label: "First Semester" },
            { value: 2, label: "Second Semester" },
          ]}
          onChange={(v) => set("semester", v as Semester)}
        />
        <Field label="Department or programme">
          <input className={inputClass} value={form.department} maxLength={100} onChange={(e) => set("department", e.target.value)} />
        </Field>
        <Field label="Anything else?" hint="optional">
          <textarea className={inputClass} rows={2} value={form.details} maxLength={500} onChange={(e) => set("details", e.target.value)} />
        </Field>
        {send.isError && (
          <p role="alert" className="text-sm text-brand-danger">
            {send.error.message}
          </p>
        )}
        <Button type="submit" fullWidth disabled={!ready || send.isPending} loading={send.isPending}>
          Send request
        </Button>
      </form>
    </Sheet>
  );
}
