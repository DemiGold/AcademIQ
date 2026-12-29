import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { mine, useSubmissions } from "../../hooks/queries";
import { markSubmissionsSeen } from "../../services/api";
import { classNames, formatDate } from "../../lib/utils";
import ErrorState from "../../components/ui/ErrorState";
import { EmptyState, List, Loading, PageHeader, Section } from "../../components/ui/Page";
import { REPORT_REASONS, REPORT_STATUS, REQUEST_STATUS } from "./labels";

const TONES = { neutral: "text-text-secondary", good: "text-brand-success", bad: "text-brand-danger" };

export default function SubmissionsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isFetching, refetch } = useSubmissions();
  const unread = !!data && [...data.reports, ...data.requests].some((x) => x.unread);

  // Opening the page counts as reading it. The dots clear on the next visit.
  useEffect(() => {
    if (!unread) return;
    markSubmissionsSeen().catch(() => {
      // Not worth an error message: they simply stay marked as new.
    });
    return () => void queryClient.invalidateQueries({ queryKey: mine("submissions") });
  }, [unread, queryClient]);

  if (isLoading) return <Loading />;
  if (!data) return <ErrorState what="your reports and requests" onRetry={() => void refetch()} retrying={isFetching} />;

  return (
    <div className="space-y-6">
      <PageHeader back={{ to: "/profile", label: "Profile" }} title="Reports and requests" />
      <Section title="Course requests">
        {data.requests.length === 0 ? (
          <EmptyState title="No requests yet" text="If a course is missing, ask for it from the Courses page." />
        ) : (
          <List>
            {data.requests.map((r) => {
              const [label, tone] = REQUEST_STATUS[r.status];
              return (
                <Item key={r.id} unread={r.unread} title={[r.code, r.title].filter(Boolean).join(" ")} date={r.created_at} status={label} tone={TONES[tone]}>
                  {r.message && <p className="text-sm text-text-secondary mt-1">{r.message}</p>}
                  {r.course_code && (
                    <Link to={`/courses/${r.course_code}`} className="inline-block text-sm font-semibold text-brand-primary hover:underline py-1">
                      Open {r.course_code}
                    </Link>
                  )}
                </Item>
              );
            })}
          </List>
        )}
      </Section>
      <Section title="Question reports">
        {data.reports.length === 0 ? (
          <EmptyState title="No reports yet" text="Spotted a mistake? Use Report on any question after a quiz." />
        ) : (
          <List>
            {data.reports.map((r) => {
              const [label, tone] = REPORT_STATUS[r.status];
              return (
                <Item key={r.id} unread={r.unread} title={`${r.course_code}: ${REPORT_REASONS[r.reason]}`} date={r.created_at} status={label} tone={TONES[tone]}>
                  <p className="text-sm text-text-secondary mt-1 line-clamp-2">{r.question_text}</p>
                </Item>
              );
            })}
          </List>
        )}
      </Section>
    </div>
  );
}

function Item({
  unread,
  title,
  date,
  status,
  tone,
  children,
}: {
  unread: boolean;
  title: string;
  date: string;
  status: string;
  tone: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-semibold text-text-primary">
          {unread && <span className="inline-block w-2 h-2 rounded-full bg-brand-primary mr-2" aria-label="New" />}
          {title}
        </span>
        <span className="text-xs text-text-muted shrink-0 mt-0.5">{formatDate(date)}</span>
      </div>
      <div className={classNames("text-sm mt-0.5", tone)}>{status}</div>
      {children}
    </div>
  );
}
