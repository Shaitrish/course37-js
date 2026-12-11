---
"@course37/sdk": minor
"create-course37-app": minor
---

Keep up with the Course37 student site (December 2026).

- **Course plans were removed.** `V1Course.syllabus` is now always `[]` and is marked deprecated, along with `V1SyllabusSubject`. The starter no longer has the `/dashboard/[course]/course-plan` page, the syllabus sidebar entry or the syllabus module card.
- **SDK:** video items may carry `rupokLessonUrl` / `rupokLessonTitle`, and live classes `rupokLesson` (interactive notes and slides).
- **Starter:** uses `@course37/sections` `^0.2.0`. Module tiles and status chips follow the theme's primary colour; recent videos show as a grid of up to eight, and this week's classes always show.
