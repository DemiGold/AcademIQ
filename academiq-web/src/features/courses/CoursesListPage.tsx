import { useState } from "react";
import { Search } from "lucide-react";
import { useAcademicPosition, useCourses } from "../../hooks/queries";
import type { Semester } from "../../lib/types";
import { sessionName } from "../../lib/utils";
import ErrorState from "../../components/ui/ErrorState";
import { EmptyState, inputClass, List, Loading, PageHeader, Segmented } from "../../components/ui/Page";
import RequestCourseSheet from "../submissions/RequestCourseSheet";
import { coursesFor } from "./placement";
import CourseRow from "./CourseRow";

export default function CoursesListPage() {
  const { level, levelOpen, semester: active, session } = useAcademicPosition();
  const { data, isLoading, isFetching, refetch } = useCourses();
  const [picked, setPicked] = useState<Semester | null>(null);
  const [search, setSearch] = useState("");
  const [requesting, setRequesting] = useState(false);

  const semester = picked ?? active;
  const term = search.trim().toLowerCase();
  // Searching looks through both semesters, so a course is never "missing" by accident.
  const shown =
    data &&
    (term
      ? data.filter((c) => `${c.code} ${c.name}`.toLowerCase().includes(term))
      : coursesFor(data, levelOpen ? level : null, semester));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Courses"
        subtitle={[levelOpen ? `${level} Level` : null, session && sessionName(session)].filter(Boolean).join(", ")}
      />
      <Segmented
        label="Semester"
        value={semester}
        onChange={(s) => setPicked(s as Semester)}
        options={[
          { value: 1, label: "First Semester" },
          { value: 2, label: "Second Semester" },
        ]}
      />
      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
        <input
          type="search"
          aria-label="Search courses"
          placeholder="Search by code or title"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputClass} pl-10`}
        />
      </div>

      {isLoading ? (
        <Loading label="Loading courses" />
      ) : !shown ? (
        <ErrorState what="your courses" onRetry={() => void refetch()} retrying={isFetching} />
      ) : shown.length === 0 ? (
        <EmptyState
          title={term ? `Nothing matches "${search.trim()}"` : "No courses here yet"}
          text={term ? undefined : "Nothing has been published for this semester at your level."}
        />
      ) : (
        <List>
          {shown.map((c) => (
            <CourseRow key={c.id} course={c} />
          ))}
        </List>
      )}

      {data && (
        <p className="text-sm text-text-secondary text-center">
          Can't find your course?{" "}
          <button type="button" onClick={() => setRequesting(true)} className="font-semibold text-brand-primary hover:underline py-2">
            Request it
          </button>
        </p>
      )}
      {requesting && <RequestCourseSheet search={search.trim()} semester={semester} onClose={() => setRequesting(false)} />}
    </div>
  );
}
