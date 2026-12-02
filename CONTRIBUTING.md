# Contributing

Thanks for helping. Bug reports, fixes and small features are all welcome.

## Workflow

1. Fork the repo and create a branch from `main`.
2. Make your change and add or update tests in `test/`.
3. Run `bun test`. All tests must pass.
4. Open a pull request and fill in the template. CI runs the tests on Linux, Windows and macOS; a PR can only be merged when CI is green.

Every change, including the maintainer's own, goes through a pull request.

## Ground rules

- **No real data.** Never commit real machine ids, machine or host names, domains, account names, repo names or tokens, not in code, tests, fixtures, screenshots or commit messages. Use placeholders such as `box-a` or `<owner>/<repo>`.
- **No hard-coded hosts, ids or repos.** Everything machine-specific comes from plugin options or the data dir.
- **Tokens stay out of options and logs.** Credentials are read from `credentials.json` or the environment, and redacted everywhere they could be printed.
- **The page stays script-free.** It is rendered on the server and works in a sandboxed frame; interaction is links only.
- **No new runtime dependencies** without discussing it in an issue first.
- Keep README.md and README.zh-CN.md in step when behaviour or options change.

## Commits

Short imperative subject (`Lock: take over a stale lock`), body explaining why if it is not obvious. One logical change per PR.

## Security issues

Do not open a public issue. See [SECURITY.md](SECURITY.md).
