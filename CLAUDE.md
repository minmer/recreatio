# REcreatio — rules for every change

- **Publishing.** Never push, deploy or publish unless the owner explicitly asks for it in the current session.
  Never change `deploy.bat` or publish profiles.
- **No superior over an account.** No leader, administrator, operator or service can restore a key or enter somebody's account alone, and nobody
  can do it without the person being told. No master copy, no emergency key. Whoever forgets the password gets back in only through at least two
  helpers they chose themselves, together, after a waiting time in which the person can object.
- **Nothing private in the repository.** It is public. Test data, examples and comments never come from the owner's private libraries:
  no titles, sentences, file names, figure numbers or markings, also not in documentation, commit messages and pictures. Invent them, or use
  a text in the public domain.
- **Localization.** The app speaks English (default), German and Polish. No visible text in code: every text goes
  through `t('<file>.<key>')` / `useT()` from `frontend/src/app/core/i18n.tsx`, with the words in
  `frontend/src/locales/{en,de,pl}/<file>.json` — all three languages, same keys. Read
  [documentation/LOCALIZATION.md](documentation/LOCALIZATION.md) before adding or changing UI, and run
  `npm run app:i18n` (in `frontend/`) before finishing.
- **Parts of Cogita.** Read [documentation/COGITA-AIM.md](documentation/COGITA-AIM.md) before any change to a part.
- The map of the code is [documentation/ARCHITECTURE.md](documentation/ARCHITECTURE.md).
- **Motion.** New movements use a rule M1 to M9 or W1 to W12 ([documentation/COGITA.md](documentation/COGITA.md), "Motion and rewards"). If none fits, there is no movement, or the owner is asked first.
