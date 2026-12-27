# Database changes

Migrations in `migrations/` are applied to production by hand for now. `tests/` holds SQL tests for a local or staging database. They create temporary data and roll it back, so do not run them against production.

There is no baseline migration yet: these files change an existing database and cannot build one from nothing.

## Applied to production

| Date | Migration | What changed |
|---|---|---|
| 27 December 2026 | `20261227220000_course_stats_match_visible_courses.sql` | `student_course_stats()` now counts every course an admin can see. Before, courses limited to a faculty showed admins "0 questions". No data or permissions changed |

This migration was run directly as SQL, so Supabase's own migration history does not list it. Mark it as applied when a baseline is set up. Running it again is harmless.
