# Database

`migrations/` builds the whole database from nothing. `tests/run.sh` does exactly that in a throwaway Docker container and then checks permissions and results. Run it before applying any migration. Never run the tests against production.

## Production

| Migration | Applied |
|---|---|
| `20261227000000_baseline.sql` | Describes production as it already was. **Never run it there** |
| `20261227220000_course_stats_match_visible_courses.sql` | 27 December 2026 |
| `20261229…` (AcademIQ 2.0, parts 1 to 6) | 29 December 2026, through Supabase migrations |

## AcademIQ 2.0

- Parts 1 to 5 only add tables, columns and functions, or tighten permissions no app uses. No record is deleted.
- Part 6 (`lock_study_notes`) comes last, after both apps are live, because the previous admin app reads notes straight from the table.
- `get_questions_for_course`, `submit_attempt` and `student_course_stats` remain only for installed copies of the previous student app. The first one still sends answer keys. Remove all three once those copies have updated (planned for mid January 2027).
- Existing courses were placed at 100 Level, First Semester: every code is 1xx and every question is tagged "1st". Admins can change this under Academics.
- The active semester starts as 2026/2027 First Semester. That is a starting value, not an official date.
- `is_admin()` requires a second factor from any admin who has set one up.

New functions are private by default. Each one needs its own `grant execute`.
