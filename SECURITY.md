# Security

If you find a security problem on this site, please email the maintainers instead of opening a public issue.

What the site does and doesn't do:
- It has no accounts, logins or database.
- Resumes are read inside the visitor's browser and never sent to any server.
- The only server code is `/api/news`, which reads a public news feed and accepts nothing but a city name.
- API keys live in GitHub Actions secrets and are used only by the daily refresh job, never in the website.
