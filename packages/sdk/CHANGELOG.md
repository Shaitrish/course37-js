# Changelog

## 0.1.0 (unreleased)

First version.

- Client for the Course37 public API `/v1`: organization, courses, pages, student auth (sign-up with a code, sign-in, password reset), the signed-in student (profile, devices, enrollments, modules, curriculum, lessons, video progress, payment summary).
- `Course37Error` for every failure, with the API's error codes.
- Student sessions: refresh ahead of expiry, one refresh at a time across tabs, sign-out detection.
- `@course37/sdk/proxy`: `createSessionProxy()` keeps the refresh token in an HttpOnly cookie on your own server.
